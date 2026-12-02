"""Integration: queue repository against the real migrations (run via npm run test:billing-pg style runner)."""

import os
import uuid
from datetime import datetime, timedelta, timezone

import psycopg
import pytest

from app.notify.dispatch import dispatch
from app.notify.repo import PostgresNotifyRepo

DSN = os.environ.get("TOLOFY_TEST_DATABASE_URL")
pytestmark = pytest.mark.skipif(not DSN, reason="TOLOFY_TEST_DATABASE_URL not set")


class Push:
    def __init__(self):
        self.sent = []

    def send(self, tokens, title, body, data):
        self.sent.append((tokens, title, body))
        return []


def test_queue_roundtrip_with_consent_and_prefs():
    user = str(uuid.uuid4())
    with psycopg.connect(DSN, autocommit=True) as c:
        c.execute("insert into auth.users (id, phone) values (%s, '+919880000001')", (user,))
        c.execute("select set_config('request.jwt.claim.sub', %s, false)", (user,))
        c.execute("select public.record_consents('v1', true, true, false)")  # WhatsApp consent given
        c.execute("select public.register_push_token('ExponentPushToken[pgTEST_1]', 'android')")
        c.execute("select public.set_notification_prefs('{\"quiet_enabled\": false}')")
        c.execute("insert into public.notifications (user_id, kind, params, dedupe_key) values (%s, 'dispute_raised', '{\"subject\":\"receipt\",\"counterparty\":\"Ramesh\"}', 'k1')", (user,))
    repo = PostgresNotifyRepo(DSN)
    due = [d for d in repo.due(datetime.now(timezone.utc) + timedelta(seconds=1), 50) if d.user_id == user]
    assert len(due) == 1 and due[0].whatsapp_consent is True and due[0].tokens == ["ExponentPushToken[pgTEST_1]"] and due[0].lang == "hi"
    push = Push()
    dispatch(repo, push, None, now=datetime.now(timezone.utc) + timedelta(seconds=1))
    with psycopg.connect(DSN) as c:
        status, channels = c.execute("select status, channels from public.notifications where user_id = %s", (user,)).fetchone()
    assert status == "sent" and channels == ["push"]
    assert any("Ramesh" in b for _, _, b in push.sent)
