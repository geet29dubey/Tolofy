from datetime import datetime, timezone

import pytest
from fastapi.testclient import TestClient

from app import main
from app.config import Settings, get_settings
from app.notify import routes
from app.notify.dispatch import dispatch
from app.notify.plan import Prefs, in_quiet_hours, plan_delivery
from app.notify.repo import Due, MemoryNotifyRepo
from app.notify.templates import TEMPLATES, WHATSAPP_PARAMS, render, whatsapp_params


def utc_at_ist(h, m=0):
    # IST = UTC+5:30
    total = (h * 60 + m - 330) % (24 * 60)
    return datetime(2026, 12, 2, total // 60, total % 60, tzinfo=timezone.utc)


@pytest.mark.parametrize("h,quiet", [(20, False), (21, True), (23, True), (2, True), (7, True), (8, False), (12, False)])
def test_quiet_hours_wrap_midnight(h, quiet):
    assert in_quiet_hours(utc_at_ist(h, 30), Prefs()) is quiet


def test_quiet_hours_off():
    assert in_quiet_hours(utc_at_ist(23), Prefs(quiet_enabled=False)) is False


def test_plan_defers_to_morning_and_respects_consent():
    night = utc_at_ist(22)
    p = plan_delivery(night, "pool_invitation", Prefs(), whatsapp_consent=False, has_push_token=True)
    assert p.channels == ("push",)
    assert p.send_at.astimezone(timezone.utc) == utc_at_ist(8).replace(day=3)  # next day 08:00 IST
    p2 = plan_delivery(utc_at_ist(10), "pool_invitation", Prefs(), whatsapp_consent=True, has_push_token=False)
    assert p2.channels == ("whatsapp",) and p2.send_at == utc_at_ist(10)


def test_urgent_pickup_updates_ignore_quiet_hours():
    night = utc_at_ist(22)
    assert plan_delivery(night, "pickup_update", Prefs(), False, True).send_at == night


def test_no_whatsapp_without_consent_and_no_push_when_disabled():
    assert plan_delivery(utc_at_ist(10), "dues_reminder", Prefs(push_enabled=False), False, True).channels == ()


def test_templates_both_languages_have_every_kind():
    for kind, langs in TEMPLATES.items():
        assert set(langs) == {"en", "hi"}, kind
        for lang in ("en", "hi"):
            title, body = render(kind, {"organiser": "Shakti", "kg": 500, "rate_paise": 1050, "count": 3, "due_paise": 1475000,
                                        "counterparty": "Ramesh", "subject": "receipt", "state": "weighed", "buyer": "Shakti",
                                        "collector": "Prakash", "date": "14/12", "window": "10:00-12:00"}, lang)
            assert title and body and "{" not in body
    assert "₹10.50" in render("pool_invitation", {"organiser": "S", "kg": 500, "rate_paise": 1050}, "en")[1]
    assert "₹14,750" in render("dues_reminder", {"count": 3, "due_paise": 1475000}, "en")[1]


class FakePush:
    def __init__(self, fail=False):
        self.sent, self.fail = [], fail

    def send(self, tokens, title, body, data):
        if self.fail:
            raise RuntimeError("expo down")
        self.sent.append((tokens, title))
        return ["ExponentPushToken[dead]"] if "ExponentPushToken[dead]" in tokens else []


class FakeWA:
    def __init__(self):
        self.sent = []

    def send(self, phone, kind, lang, params):
        self.sent.append((phone, kind, lang))
        self.params = params


def due(id, kind="pool_invitation", consent=False, tokens=("ExponentPushToken[a]",), prefs=Prefs(), attempts=0):
    return Due(id, "u", kind, {"organiser": "S", "kg": 1, "rate_paise": 100}, "hi", "+919800000001", prefs, consent, list(tokens), attempts)


def test_dispatch_sends_defers_skips_and_cleans_tokens():
    repo = MemoryNotifyRepo(items=[
        due("a", consent=True, tokens=("ExponentPushToken[a]", "ExponentPushToken[dead]")),
        due("b", tokens=()),                                 # nothing to send → inbox only
        due("c", kind="dispute_raised"),
    ])
    push, wa = FakePush(), FakeWA()
    stats = dispatch(repo, push, wa, now=utc_at_ist(10))
    assert stats == {"enqueued": 0, "sent": 2, "deferred": 0, "skipped": 1, "failed": 0}
    assert repo.marks["a"][1] == ["push", "whatsapp"] and repo.marks["b"][0] == "skipped"
    assert repo.revoked == ["ExponentPushToken[dead]"]
    assert wa.sent == [("+919800000001", "pool_invitation", "hi")]
    assert wa.params == ["S", "1", "₹1"]  # template order, rupees formatted

    night = MemoryNotifyRepo(items=[due("d"), due("e", kind="pickup_update")])
    s2 = dispatch(night, FakePush(), None, now=utc_at_ist(23))
    assert s2["deferred"] == 1 and s2["sent"] == 1 and "d" in night.deferred


def test_failed_channel_retries_then_gives_up():
    repo = MemoryNotifyRepo(items=[due("x"), due("y", attempts=4)])
    stats = dispatch(repo, FakePush(fail=True), None, now=utc_at_ist(10))
    assert stats["failed"] == 2
    assert repo.marks["x"][0] == "queued" and repo.marks["y"][0] == "failed"


def test_dispatch_endpoint_needs_cron_secret():
    repo = MemoryNotifyRepo()
    main.app.dependency_overrides[get_settings] = lambda: Settings(cron_secret="s3cret-cron-0123456789")
    main.app.dependency_overrides[routes.get_notify_repo] = lambda: repo
    main.app.dependency_overrides[routes.get_push] = lambda: FakePush()
    main.app.dependency_overrides[routes.get_whatsapp] = lambda: None
    try:
        c = TestClient(main.app)
        assert c.post("/v1/notifications/dispatch").status_code == 401
        assert c.post("/v1/notifications/dispatch", headers={"X-Cron-Secret": "wrong"}).status_code == 401
        assert c.post("/v1/notifications/dispatch", headers={"X-Cron-Secret": "s3cret-cron-0123456789"}).json()["sent"] == 0
    finally:
        main.app.dependency_overrides.clear()


def test_every_template_has_whatsapp_params_in_a_fixed_order():
    assert set(WHATSAPP_PARAMS) == set(TEMPLATES)
    p = {"pickup_id": "x", "collector": "Prakash", "date": "14/12", "window": "10:00-12:00"}
    assert whatsapp_params("pickup_assigned", p, "en") == ["Prakash", "14/12", "10:00-12:00"]
    assert whatsapp_params("pickup_reminder", p, "hi") == ["Prakash", "10:00-12:00"]
    assert whatsapp_params("waitlist_slot_open", p, "en") == ["14/12", "10:00-12:00"]
    assert whatsapp_params("pickup_no_show", p, "en") == []


def test_pickup_texts_name_the_collector_and_window():
    p = {"collector": "Prakash", "date": "14/12", "window": "10:00-12:00"}
    assert render("pickup_assigned", p, "en")[1] == "Prakash will collect your scrap on 14/12, between 10:00-12:00. Open Tolofy to see their verified profile."
    assert "10:00-12:00" in render("pickup_reminder", p, "hi")[1]
    assert "Your collector" in render("pickup_reassigned", {"collector": None, "date": "14/12", "window": "w"}, "en")[1]
    assert render("pickup_update", {"state": "en_route"}, "en")[1] == "Your pickup is now: collector on the way."


@pytest.mark.parametrize("kind", ["pickup_reminder", "pickup_reassigned", "pickup_no_show"])
def test_live_pickup_news_ignores_quiet_hours(kind):
    night = utc_at_ist(22)
    assert plan_delivery(night, kind, Prefs(), True, True).send_at == night


def test_assigned_and_slot_open_wait_for_morning():
    night = utc_at_ist(22)
    assert plan_delivery(night, "pickup_assigned", Prefs(), True, True).send_at > night
    assert plan_delivery(night, "waitlist_slot_open", Prefs(), True, True).channels == ("push", "whatsapp")
