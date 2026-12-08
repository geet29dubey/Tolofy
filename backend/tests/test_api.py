import time
import uuid

import jwt
import pytest
from fastapi.testclient import TestClient

from app import main
from app.config import Settings, get_settings
from app.idempotency import MemoryStore
from app.state_machines import DISPUTE, PICKUP, SETTLEMENT, TRADE, InvalidTransition

SECRET = "test-secret-not-real-0123456789abcdef-padding"


@pytest.fixture
def client():
    main.app.dependency_overrides[get_settings] = lambda: Settings(supabase_jwt_secret=SECRET)
    store = MemoryStore()
    main.app.dependency_overrides[main.get_store] = lambda: store
    yield TestClient(main.app)
    main.app.dependency_overrides.clear()


def token(sub="user-a", role="authenticated", aud="authenticated", exp_in=3600, secret=SECRET):
    return jwt.encode({"sub": sub, "role": role, "aud": aud, "exp": int(time.time()) + exp_in, "phone": "919800000001"}, secret, algorithm="HS256")


def auth(**kw):
    return {"Authorization": f"Bearer {token(**kw)}"}


# ── State machines ────────────────────────────────────────────────────────────
def test_pickup_happy_path():
    path = ["requested", "assigned", "confirmed", "en_route", "weighed", "completed"]
    state = PICKUP.initial
    for nxt in path[1:]:
        state = PICKUP.transition(state, nxt)
    assert state == "completed"


@pytest.mark.parametrize("src,dst", [("requested", "confirmed"), ("assigned", "weighed"), ("completed", "requested"),
                                     ("weighed", "no_show"), ("cancelled", "assigned"), ("en_route", "requested")])
def test_pickup_rejects_skips_and_reopening(src, dst):
    with pytest.raises(InvalidTransition):
        PICKUP.transition(src, dst)


def test_pickup_reassignment_branches():
    # decline / different collector send it back for a new collector; a no-show too
    assert PICKUP.can("assigned", "requested") and PICKUP.can("confirmed", "requested")
    assert PICKUP.can("confirmed", "no_show") and PICKUP.can("no_show", "requested")
    assert PICKUP.can("weighed", "disputed") and PICKUP.can("disputed", "completed")
    assert PICKUP.terminal == frozenset({"completed", "cancelled"})


def test_trade_path_and_no_skipping_acceptance():
    s = TRADE.initial
    for nxt in ["offer", "reservation", "dispatch", "acceptance", "settlement", "closed"]:
        s = TRADE.transition(s, nxt)
    with pytest.raises(InvalidTransition):
        TRADE.transition("dispatch", "settlement")


def test_terminal_states_have_no_exits():
    for m in (PICKUP, TRADE, SETTLEMENT, DISPUTE):
        for t in m.terminal:
            assert not m.transitions.get(t), f"{m.name}.{t} must be terminal"


# ── API ───────────────────────────────────────────────────────────────────────
def test_health(client):
    assert client.get("/health").json()["status"] == "ok"


@pytest.mark.parametrize(
    "headers,code",
    [
        ({}, 401),
        ({"Authorization": "Bearer nonsense"}, 401),
        ("expired", 401),
        ("wrong-secret", 401),
        ("wrong-aud", 401),
        ("anon-role", 403),
    ],
)
def test_auth_rejections(client, headers, code):
    variants = {
        "expired": auth(exp_in=-10),
        "wrong-secret": auth(secret="another-secret-0123456789abcdef-padding"),
        "wrong-aud": auth(aud="someone-else"),
        "anon-role": auth(role="anon"),
    }
    h = variants.get(headers, headers) if isinstance(headers, str) else headers
    assert client.get("/v1/me", headers=h).status_code == code


def test_me(client):
    assert client.get("/v1/me", headers=auth(sub="abc")).json()["user_id"] == "abc"


def test_transition_requires_uuid_idempotency_key(client):
    body = {"machine": "pickup", "from_state": "requested", "to_state": "accepted"}
    assert client.post("/v1/transitions/check", json=body, headers=auth()).status_code == 422  # header missing
    assert client.post("/v1/transitions/check", json=body, headers={**auth(), "Idempotency-Key": "x"}).status_code == 400


def test_transition_idempotent_replay_and_mismatch(client):
    key = str(uuid.uuid4())
    h = {**auth(), "Idempotency-Key": key}
    ok = {"machine": "trade", "from_state": "dispatch", "to_state": "acceptance"}
    r1 = client.post("/v1/transitions/check", json=ok, headers=h)
    r2 = client.post("/v1/transitions/check", json=ok, headers=h)
    assert r1.status_code == r2.status_code == 200
    assert r2.headers.get("Idempotent-Replay") == "true"
    bad = {"machine": "trade", "from_state": "dispatch", "to_state": "settlement"}
    assert client.post("/v1/transitions/check", json=bad, headers=h).status_code == 422
    # another user's identical key is independent
    other = client.post("/v1/transitions/check", json=bad, headers={**auth(sub="user-b"), "Idempotency-Key": key})
    assert other.status_code == 409 and other.json()["allowed"] is False
