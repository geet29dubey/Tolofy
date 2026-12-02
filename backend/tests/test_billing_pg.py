"""
Integration: the real Postgres repository against the real migrations.
Run with:  bash supabase/tests/run-local.sh --with-db -- backend/.venv/bin/pytest backend/tests/test_billing_pg.py
"""

import os
import uuid
from datetime import datetime, timezone

import psycopg
import pytest

from app.billing.repo import PostgresBillingRepo

DSN = os.environ.get("TOLOFY_TEST_DATABASE_URL")
pytestmark = pytest.mark.skipif(not DSN, reason="TOLOFY_TEST_DATABASE_URL not set")


@pytest.fixture
def org():
    user = str(uuid.uuid4())
    with psycopg.connect(DSN, autocommit=True) as c:
        c.execute("insert into auth.users (id, phone) values (%s, '+919830000001')", (user,))
        c.execute("select set_config('request.jwt.claim.sub', %s, false)", (user,))
        org_id = c.execute("select public.complete_onboarding(gen_random_uuid(), 'PG Billing (sample)', '110001', 'CP', "
                           "array['aggregator']::public.business_role[], array['gatta'])").fetchone()[0]
    return user, str(org_id)


def test_activation_is_idempotent_and_grants_modules(org):
    user, org_id = org
    repo = PostgresBillingRepo(DSN)
    assert repo.membership(user) == (org_id, "owner")
    plan = repo.plan("trader_plus")
    assert plan is not None and plan.price_paise == 299900
    assert repo.record_event("razorpay", "evt-pg-1", "payment_link.paid", {"x": 1}) is True
    assert repo.record_event("razorpay", "evt-pg-1", "payment_link.paid", {"x": 1}) is False
    now = datetime.now(timezone.utc)
    repo.activate(org_id, "trader_plus", "plink_pg", "pay_pg_1", 299900, now)
    repo.activate(org_id, "trader_plus", "plink_pg", "pay_pg_1", 299900, now)  # duplicate delivery
    with psycopg.connect(DSN) as c:
        mods = {r[0] for r in c.execute("select module::text from public.module_entitlements where org_id = %s and valid_until > now()", (org_id,))}
        pays = c.execute("select count(*) from public.billing_payments where org_id = %s", (org_id,)).fetchone()[0]
        subs = c.execute("select count(*) from public.subscriptions where org_id = %s and status = 'active'", (org_id,)).fetchone()[0]
    assert {"trader", "trader_plus"} <= mods and pays == 1 and subs == 1
    assert repo.pilot_used(org_id) is False
    repo.set_status("plink_pg", "past_due")
    with psycopg.connect(DSN) as c:
        assert c.execute("select status::text from public.subscriptions where org_id = %s", (org_id,)).fetchone()[0] == "past_due"
