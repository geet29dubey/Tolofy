import hashlib
import hmac
import json
import time

import jwt
import pytest
from fastapi.testclient import TestClient

from app import main
from app.billing import routes
from app.billing.razorpay import CheckoutLink, verify_webhook_signature
from app.billing.repo import MemoryBillingRepo, Plan
from app.config import Settings, get_settings

SECRET = "test-secret-not-real-0123456789abcdef-padding"
WEBHOOK_SECRET = "whsec_test_not_real"
PLANS = {
    "trader_pilot": Plan("trader_pilot", "Trader pilot (30 days)", 29900, "one_time", None),
    "trader": Plan("trader", "Trader", 149900, "month", "plan_RZP1"),
    "trader_plus": Plan("trader_plus", "Trader Plus", 299900, "month", None),
}


class FakeRazorpay:
    def __init__(self):
        self.calls = []

    def create_payment_link(self, amount_paise, description, notes, reference_id):
        self.calls.append(("link", amount_paise, notes))
        return CheckoutLink("plink_1", "https://rzp.io/l/test")

    def create_subscription(self, razorpay_plan_id, notes):
        self.calls.append(("sub", razorpay_plan_id, notes))
        return CheckoutLink("sub_1", "https://rzp.io/s/test")


@pytest.fixture
def ctx():
    repo = MemoryBillingRepo(members={"owner": ("org-1", "owner"), "worker": ("org-1", "worker")}, plans=dict(PLANS))
    rzp = FakeRazorpay()
    main.app.dependency_overrides[get_settings] = lambda: Settings(supabase_jwt_secret=SECRET, razorpay_webhook_secret=WEBHOOK_SECRET)
    main.app.dependency_overrides[routes.get_repo] = lambda: repo
    main.app.dependency_overrides[routes.get_razorpay] = lambda: rzp
    yield TestClient(main.app), repo, rzp
    main.app.dependency_overrides.clear()


def bearer(sub):
    tok = jwt.encode({"sub": sub, "role": "authenticated", "aud": "authenticated", "exp": int(time.time()) + 600}, SECRET, algorithm="HS256")
    return {"Authorization": f"Bearer {tok}"}


def signed(body: dict, event_id="evt_1"):
    raw = json.dumps(body).encode()
    sig = hmac.new(WEBHOOK_SECRET.encode(), raw, hashlib.sha256).hexdigest()
    return raw, {"X-Razorpay-Signature": sig, "X-Razorpay-Event-Id": event_id, "Content-Type": "application/json"}


def link_paid(amount=29900, plan="trader_pilot", payment_id="pay_1"):
    return {"event": "payment_link.paid", "payload": {
        "payment_link": {"entity": {"id": "plink_1", "notes": {"org_id": "org-1", "plan_code": plan}}},
        "payment": {"entity": {"id": payment_id, "amount": amount, "created_at": 1_800_000_000}}}}


# ── Checkout ──────────────────────────────────────────────────────────────────
def test_pilot_checkout_creates_a_payment_link(ctx):
    client, _, rzp = ctx
    r = client.post("/v1/billing/checkout", json={"plan_code": "trader_pilot"}, headers=bearer("owner"))
    assert r.status_code == 200 and r.json()["short_url"].startswith("https://rzp.io/")
    assert rzp.calls == [("link", 29900, {"org_id": "org-1", "plan_code": "trader_pilot"})]


def test_monthly_plan_with_razorpay_plan_uses_subscription(ctx):
    client, _, rzp = ctx
    assert client.post("/v1/billing/checkout", json={"plan_code": "trader"}, headers=bearer("owner")).status_code == 200
    assert rzp.calls[0][0] == "sub" and rzp.calls[0][1] == "plan_RZP1"


@pytest.mark.parametrize("who,plan,code", [("worker", "trader", 403), ("stranger", "trader", 403), ("owner", "free_lunch", 404)])
def test_checkout_rejections(ctx, who, plan, code):
    client, _, _ = ctx
    assert client.post("/v1/billing/checkout", json={"plan_code": plan}, headers=bearer(who)).status_code == code


def test_pilot_only_once(ctx):
    client, repo, _ = ctx
    repo.pilots.add("org-1")
    assert client.post("/v1/billing/checkout", json={"plan_code": "trader_pilot"}, headers=bearer("owner")).status_code == 409


def test_checkout_requires_login(ctx):
    client, _, _ = ctx
    assert client.post("/v1/billing/checkout", json={"plan_code": "trader"}).status_code == 401


# ── Webhook ───────────────────────────────────────────────────────────────────
def test_signature_is_required(ctx):
    client, repo, _ = ctx
    raw, headers = signed(link_paid())
    headers["X-Razorpay-Signature"] = "0" * 64
    assert client.post("/v1/billing/webhook", content=raw, headers=headers).status_code == 400
    assert repo.activations == []


def test_paid_link_activates_once_even_if_delivered_twice(ctx):
    client, repo, _ = ctx
    raw, headers = signed(link_paid())
    assert client.post("/v1/billing/webhook", content=raw, headers=headers).json() == {"ok": True}
    assert client.post("/v1/billing/webhook", content=raw, headers=headers).json() == {"ok": True, "duplicate": True}
    assert [a[:5] for a in repo.activations] == [("org-1", "trader_pilot", "plink_1", "pay_1", 29900)]


def test_short_payment_never_activates(ctx):
    client, repo, _ = ctx
    raw, headers = signed(link_paid(amount=100), event_id="evt_short")
    assert client.post("/v1/billing/webhook", content=raw, headers=headers).json() == {"ok": False}
    assert repo.activations == []
    assert "does not match" in repo.events[("razorpay", "evt_short")]["error"]


def test_subscription_charged_and_halted(ctx):
    client, repo, _ = ctx
    charged = {"event": "subscription.charged", "payload": {
        "subscription": {"entity": {"id": "sub_1", "notes": {"org_id": "org-1", "plan_code": "trader"}}},
        "payment": {"entity": {"id": "pay_9", "amount": 149900, "created_at": 1_800_000_000}}}}
    raw, h = signed(charged, "evt_c")
    assert client.post("/v1/billing/webhook", content=raw, headers=h).json() == {"ok": True}
    raw, h = signed({"event": "subscription.halted", "payload": {"subscription": {"entity": {"id": "sub_1"}}}}, "evt_h")
    client.post("/v1/billing/webhook", content=raw, headers=h)
    assert repo.activations[0][1] == "trader" and repo.statuses == {"sub_1": "past_due"}


def test_verify_signature_helper():
    body = b'{"a":1}'
    good = hmac.new(b"s", body, hashlib.sha256).hexdigest()
    assert verify_webhook_signature(body, good, "s")
    assert not verify_webhook_signature(body, good, "other")
    assert not verify_webhook_signature(body, None, "s")
