"""The pickup status rules exist once in the database (public.pickup_transitions). The backend machine and the
app's copy (src/features/home/pickupTransitions.json) must say exactly the same; this test keeps them in step."""

import json
import os
from pathlib import Path

import psycopg
import pytest

from app.state_machines import PICKUP

DSN = os.environ.get("TOLOFY_TEST_DATABASE_URL")
APP_COPY = Path(__file__).resolve().parents[2] / "src" / "features" / "home" / "pickupTransitions.json"


def _pairs(edges: dict) -> set[tuple[str, str]]:
    return {(a, b) for a, targets in edges.items() for b in targets}


def test_app_copy_matches_backend():
    app = json.loads(APP_COPY.read_text())
    assert _pairs(app["transitions"]) == _pairs(PICKUP.transitions)
    assert set(app["terminal"]) == set(PICKUP.terminal)


@pytest.mark.skipif(not DSN, reason="TOLOFY_TEST_DATABASE_URL not set")
def test_database_matches_backend():
    with psycopg.connect(DSN) as c:
        db = set(c.execute("select from_state::text, to_state::text from public.pickup_transitions").fetchall())
        states = {r[0] for r in c.execute("select unnest(enum_range(null::public.pickup_state))::text").fetchall()}
    assert db == _pairs(PICKUP.transitions)
    assert states == set(PICKUP.states)
