"""Notification queue access. Postgres in production (service connection), in-memory in tests."""

from dataclasses import dataclass, field
from datetime import datetime
from typing import Protocol

import psycopg

from .plan import Prefs


@dataclass
class Due:
    id: str
    user_id: str
    kind: str
    params: dict
    lang: str
    phone: str
    prefs: Prefs
    whatsapp_consent: bool
    tokens: list[str]
    attempts: int


class NotifyRepo(Protocol):
    def enqueue_scheduled(self) -> int: ...
    def due(self, now: datetime, limit: int) -> list[Due]: ...
    def mark(self, id: str, status: str, channels: list[str], error: str | None) -> None: ...
    def defer(self, id: str, until: datetime) -> None: ...
    def revoke_tokens(self, tokens: list[str]) -> None: ...


DUE_SQL = """
select n.id::text, n.user_id::text, n.kind, n.params, u.preferred_language, u.phone,
       coalesce(p.push_enabled, true), coalesce(p.quiet_enabled, true), coalesce(p.quiet_start, 21), coalesce(p.quiet_end, 8),
       coalesce((select c.granted from public.current_consents c where c.user_id = n.user_id and c.purpose = 'whatsapp_updates'), false),
       coalesce((select array_agg(t.token) from public.push_tokens t where t.user_id = n.user_id and t.revoked_at is null), '{}'),
       n.attempts
from public.notifications n join public.users u on u.id = n.user_id
left join public.notification_prefs p on p.user_id = n.user_id
where n.status = 'queued' and n.not_before <= %s
order by n.not_before limit %s
for update of n skip locked
"""


class PostgresNotifyRepo:
    def __init__(self, dsn: str) -> None:
        self._dsn = dsn

    def enqueue_scheduled(self) -> int:
        with psycopg.connect(self._dsn) as c:
            return int(c.execute("select private.enqueue_scheduled_notifications()").fetchone()[0])

    def due(self, now: datetime, limit: int) -> list[Due]:
        with psycopg.connect(self._dsn) as c:
            rows = c.execute(DUE_SQL, (now, limit)).fetchall()
        return [Due(r[0], r[1], r[2], r[3] or {}, r[4], r[5], Prefs(r[6], r[7], r[8], r[9]), r[10], list(r[11] or []), r[12]) for r in rows]

    def mark(self, id: str, status: str, channels: list[str], error: str | None) -> None:
        with psycopg.connect(self._dsn) as c:
            c.execute("update public.notifications set status = %s, channels = %s, error = %s, attempts = attempts + 1, "
                      "sent_at = case when %s = 'sent' then now() else sent_at end where id = %s", (status, channels, error, status, id))

    def defer(self, id: str, until: datetime) -> None:
        with psycopg.connect(self._dsn) as c:
            c.execute("update public.notifications set not_before = %s where id = %s", (until, id))

    def revoke_tokens(self, tokens: list[str]) -> None:
        if tokens:
            with psycopg.connect(self._dsn) as c:
                c.execute("update public.push_tokens set revoked_at = now() where token = any(%s)", (tokens,))


@dataclass
class MemoryNotifyRepo:
    items: list[Due] = field(default_factory=list)
    marks: dict[str, tuple[str, list[str], str | None]] = field(default_factory=dict)
    deferred: dict[str, datetime] = field(default_factory=dict)
    revoked: list[str] = field(default_factory=list)

    def enqueue_scheduled(self) -> int: return 0
    def due(self, now, limit): return [d for d in self.items if d.id not in self.marks and (d.id not in self.deferred or self.deferred[d.id] <= now)][:limit]
    def mark(self, id, status, channels, error): self.marks[id] = (status, channels, error)
    def defer(self, id, until): self.deferred[id] = until
    def revoke_tokens(self, tokens): self.revoked.extend(tokens)
