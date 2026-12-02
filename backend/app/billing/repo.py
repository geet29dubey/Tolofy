"""Billing persistence. Postgres in production; an in-memory version for tests."""

from dataclasses import dataclass, field
from datetime import datetime
from typing import Protocol

import psycopg


@dataclass(frozen=True)
class Plan:
    code: str
    name: str
    price_paise: int
    billing_interval: str  # 'one_time' | 'month'
    razorpay_plan_id: str | None


class BillingRepo(Protocol):
    def membership(self, user_id: str) -> tuple[str, str] | None: ...  # (org_id, role)
    def plan(self, code: str) -> Plan | None: ...
    def pilot_used(self, org_id: str) -> bool: ...
    def record_event(self, provider: str, event_id: str, event_type: str, payload: dict) -> bool: ...  # False if duplicate
    def mark_event(self, provider: str, event_id: str, error: str | None) -> None: ...
    def activate(self, org_id: str, plan_code: str, provider_ref: str, payment_id: str, amount_paise: int, paid_at: datetime) -> None: ...
    def set_status(self, provider_ref: str, status: str) -> None: ...


class PostgresBillingRepo:
    """Connects with a service-level role (bypasses RLS) — this service is the only writer of billing state."""

    def __init__(self, dsn: str) -> None:
        self._dsn = dsn

    def _conn(self) -> psycopg.Connection:
        return psycopg.connect(self._dsn)

    def membership(self, user_id: str) -> tuple[str, str] | None:
        with self._conn() as c:
            row = c.execute(
                "select org_id::text, role::text from public.memberships where user_id = %s and deleted_at is null "
                "order by (role = 'owner') desc, created_at limit 1", (user_id,)).fetchone()
        return (row[0], row[1]) if row else None

    def plan(self, code: str) -> Plan | None:
        with self._conn() as c:
            row = c.execute("select code, name, price_paise, billing_interval, razorpay_plan_id from public.plans where code = %s and active", (code,)).fetchone()
        return Plan(*row) if row else None

    def pilot_used(self, org_id: str) -> bool:
        with self._conn() as c:
            row = c.execute("select exists (select 1 from public.subscriptions where org_id = %s and plan_code = 'trader_pilot')", (org_id,)).fetchone()
        return bool(row and row[0])

    def record_event(self, provider: str, event_id: str, event_type: str, payload: dict) -> bool:
        with self._conn() as c:
            cur = c.execute(
                "insert into public.webhook_events (provider, event_id, event_type, payload) values (%s, %s, %s, %s) "
                "on conflict (provider, event_id) do nothing", (provider, event_id, event_type, psycopg.types.json.Jsonb(payload)))
            return cur.rowcount == 1

    def mark_event(self, provider: str, event_id: str, error: str | None) -> None:
        with self._conn() as c:
            c.execute("update public.webhook_events set processed_at = now(), error = %s where provider = %s and event_id = %s", (error, provider, event_id))

    def activate(self, org_id: str, plan_code: str, provider_ref: str, payment_id: str, amount_paise: int, paid_at: datetime) -> None:
        with self._conn() as c:
            c.execute("select private.activate_plan(%s, %s, %s, %s, %s, %s)", (org_id, plan_code, provider_ref, payment_id, amount_paise, paid_at))

    def set_status(self, provider_ref: str, status: str) -> None:
        with self._conn() as c:
            c.execute("update public.subscriptions set status = %s::public.subscription_status where provider_ref = %s", (status, provider_ref))


@dataclass
class MemoryBillingRepo:
    members: dict[str, tuple[str, str]] = field(default_factory=dict)
    plans: dict[str, Plan] = field(default_factory=dict)
    pilots: set[str] = field(default_factory=set)
    events: dict[tuple[str, str], dict] = field(default_factory=dict)
    activations: list[tuple] = field(default_factory=list)
    statuses: dict[str, str] = field(default_factory=dict)

    def membership(self, user_id): return self.members.get(user_id)
    def plan(self, code): return self.plans.get(code)
    def pilot_used(self, org_id): return org_id in self.pilots

    def record_event(self, provider, event_id, event_type, payload):
        if (provider, event_id) in self.events:
            return False
        self.events[(provider, event_id)] = {"type": event_type, "payload": payload, "error": None}
        return True

    def mark_event(self, provider, event_id, error): self.events[(provider, event_id)]["error"] = error

    def activate(self, org_id, plan_code, provider_ref, payment_id, amount_paise, paid_at):
        if any(a[3] == payment_id for a in self.activations):
            return
        self.activations.append((org_id, plan_code, provider_ref, payment_id, amount_paise, paid_at))
        if plan_code == "trader_pilot":
            self.pilots.add(org_id)

    def set_status(self, provider_ref, status): self.statuses[provider_ref] = status
