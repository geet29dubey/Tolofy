"""
State machines enforced on the server. Clients may suggest a transition; only
these tables decide whether it is allowed. Payment and dispute state for trades
is tracked separately from the trade's own state.
"""

from dataclasses import dataclass, field


class InvalidTransition(ValueError):
    pass


@dataclass(frozen=True)
class StateMachine:
    name: str
    initial: str
    transitions: dict[str, frozenset[str]]
    terminal: frozenset[str] = field(default_factory=frozenset)

    @property
    def states(self) -> frozenset[str]:
        out = set(self.transitions)
        for targets in self.transitions.values():
            out |= targets
        return frozenset(out)

    def can(self, src: str, dst: str) -> bool:
        return dst in self.transitions.get(src, frozenset())

    def transition(self, src: str, dst: str) -> str:
        if src not in self.states:
            raise InvalidTransition(f"{self.name}: unknown state {src!r}")
        if not self.can(src, dst):
            raise InvalidTransition(f"{self.name}: {src} -> {dst} is not allowed")
        return dst

    def describe(self) -> dict:
        return {
            "name": self.name,
            "initial": self.initial,
            "terminal": sorted(self.terminal),
            "transitions": {k: sorted(v) for k, v in sorted(self.transitions.items())},
        }


def _sm(name: str, initial: str, edges: dict[str, set[str]], terminal: set[str]) -> StateMachine:
    return StateMachine(name, initial, {k: frozenset(v) for k, v in edges.items()}, frozenset(terminal))


# requested → accepted → scheduled → weighed → customer_accepted → payment_confirmed → closed
# plus cancelled, missed, rejected and disputed branches.
PICKUP = _sm(
    "pickup",
    "requested",
    {
        "requested": {"accepted", "cancelled", "rejected"},
        "accepted": {"scheduled", "cancelled"},
        "scheduled": {"weighed", "missed", "cancelled"},
        "missed": {"scheduled", "cancelled"},
        "weighed": {"customer_accepted", "rejected", "disputed"},
        "customer_accepted": {"payment_confirmed", "disputed"},
        "payment_confirmed": {"closed", "disputed"},
        "disputed": {"customer_accepted", "payment_confirmed", "closed", "cancelled"},
    },
    {"closed", "cancelled", "rejected"},
)

# requirement → offer → reservation → dispatch → acceptance → settlement → closed
TRADE = _sm(
    "trade",
    "requirement",
    {
        "requirement": {"offer", "expired", "withdrawn"},
        "offer": {"reservation", "withdrawn", "declined"},
        "reservation": {"dispatch", "released"},
        "released": {"reservation", "withdrawn"},
        "dispatch": {"acceptance"},
        "acceptance": {"settlement"},
        "settlement": {"closed"},
    },
    {"closed", "expired", "withdrawn", "declined"},
)

# Tracked alongside a trade; never blocks the trade state machine itself.
SETTLEMENT = _sm(
    "settlement",
    "pending",
    {
        "pending": {"partially_paid", "paid", "overdue", "disputed"},
        "partially_paid": {"paid", "overdue", "disputed"},
        "overdue": {"partially_paid", "paid", "disputed"},
        "disputed": {"pending", "partially_paid", "paid", "overdue"},
    },
    {"paid"},
)

DISPUTE = _sm(
    "dispute",
    "raised",
    {
        # Mirrors private.dispute_can() in supabase/migrations/20261207000100_trust.sql.
        "raised": {"evidence_added", "responded", "withdrawn"},
        "evidence_added": {"evidence_added", "responded", "withdrawn"},
        "responded": {"evidence_added", "resolved", "withdrawn"},
    },
    {"resolved", "withdrawn"},
)

MACHINES: dict[str, StateMachine] = {m.name: m for m in (PICKUP, TRADE, SETTLEMENT, DISPUTE)}
