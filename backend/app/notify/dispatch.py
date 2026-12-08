from datetime import datetime, timezone

from .plan import plan_delivery
from .repo import NotifyRepo
from .senders import PushSender, WhatsAppSender
from .templates import render, whatsapp_params

MAX_ATTEMPTS = 5


def dispatch(repo: NotifyRepo, push: PushSender | None, whatsapp: WhatsAppSender | None, now: datetime | None = None, limit: int = 200) -> dict:
    """Delivers due notifications. Each one is attempted per its plan; the in-app inbox always has it."""
    now = now or datetime.now(timezone.utc)
    stats = {"enqueued": repo.enqueue_scheduled(), "sent": 0, "deferred": 0, "skipped": 0, "failed": 0}
    for n in repo.due(now, limit):
        plan = plan_delivery(now, n.kind, n.prefs, n.whatsapp_consent, bool(n.tokens))
        if plan.send_at > now:
            repo.defer(n.id, plan.send_at)
            stats["deferred"] += 1
            continue
        if not plan.channels:
            repo.mark(n.id, "skipped", [], None)  # in-app inbox only
            stats["skipped"] += 1
            continue
        title, body = render(n.kind, n.params, n.lang)
        done, errors = [], []
        if "push" in plan.channels and push is not None:
            try:
                repo.revoke_tokens(push.send(n.tokens, title, body, {"kind": n.kind, "id": n.id}))
                done.append("push")
            except Exception as e:  # noqa: BLE001 — one channel failing must not block the other
                errors.append(f"push: {e}")
        if "whatsapp" in plan.channels and whatsapp is not None:
            try:
                whatsapp.send(n.phone, n.kind, n.lang, whatsapp_params(n.kind, n.params, n.lang))
                done.append("whatsapp")
            except Exception as e:  # noqa: BLE001
                errors.append(f"whatsapp: {e}")
        if done:
            repo.mark(n.id, "sent", done, "; ".join(errors) or None)
            stats["sent"] += 1
        elif n.attempts + 1 >= MAX_ATTEMPTS:
            repo.mark(n.id, "failed", [], "; ".join(errors) or "no channel available")
            stats["failed"] += 1
        else:
            repo.mark(n.id, "queued", [], "; ".join(errors) or None)  # retried on the next run
            stats["failed"] += 1
    return stats
