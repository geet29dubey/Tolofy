"""
Delivery planning: which channels, and when. Pure functions so the rules are easy to test.
- Push only if the user allows it and has a device token.
- WhatsApp only if the user consented to WhatsApp updates (consents table), never otherwise.
- Quiet hours (IST) defer everything except live pickup updates, which matter while someone is at the door.
"""

from dataclasses import dataclass
from datetime import datetime, timedelta, timezone

IST = timezone(timedelta(hours=5, minutes=30))
# Live pickup news matters while someone is waiting at home: sent even in quiet hours.
URGENT = {"pickup_update", "pickup_reminder", "pickup_reassigned", "pickup_no_show"}
WHATSAPP_KINDS = {"pool_invitation", "requirement_expiring", "dispute_raised", "dues_reminder", "pickup_update", "subscription_renewal",
                  "offer_accepted", "pickup_assigned", "pickup_reminder", "pickup_reassigned", "pickup_no_show", "waitlist_slot_open"}


@dataclass(frozen=True)
class Prefs:
    push_enabled: bool = True
    quiet_enabled: bool = True
    quiet_start: int = 21
    quiet_end: int = 8


@dataclass(frozen=True)
class Plan:
    channels: tuple[str, ...]
    send_at: datetime  # UTC; later than now means "defer"


def in_quiet_hours(now_utc: datetime, p: Prefs) -> bool:
    if not p.quiet_enabled or p.quiet_start == p.quiet_end:
        return False
    h = now_utc.astimezone(IST).hour
    if p.quiet_start < p.quiet_end:
        return p.quiet_start <= h < p.quiet_end
    return h >= p.quiet_start or h < p.quiet_end  # wraps midnight, e.g. 21 → 8


def quiet_ends_at(now_utc: datetime, p: Prefs) -> datetime:
    local = now_utc.astimezone(IST)
    end = local.replace(hour=p.quiet_end, minute=0, second=0, microsecond=0)
    if end <= local:
        end += timedelta(days=1)
    return end.astimezone(timezone.utc)


def plan_delivery(now_utc: datetime, kind: str, prefs: Prefs, whatsapp_consent: bool, has_push_token: bool) -> Plan:
    channels: list[str] = []
    if prefs.push_enabled and has_push_token:
        channels.append("push")
    if whatsapp_consent and kind in WHATSAPP_KINDS:
        channels.append("whatsapp")
    if kind not in URGENT and in_quiet_hours(now_utc, prefs):
        return Plan(tuple(channels), quiet_ends_at(now_utc, prefs))
    return Plan(tuple(channels), now_utc)
