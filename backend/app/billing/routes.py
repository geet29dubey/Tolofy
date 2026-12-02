"""
Tolofy Trader billing. The app asks for a checkout link; Razorpay's signed webhook is
the only thing that activates a plan. Trade payments between businesses never come here.
"""

import hashlib
import json
from datetime import datetime, timezone
from functools import lru_cache

from fastapi import APIRouter, Depends, HTTPException, Request, status
from pydantic import BaseModel

from ..auth import Principal, current_user
from ..config import Settings, get_settings
from .razorpay import HttpRazorpay, RazorpayClient, verify_webhook_signature
from .repo import BillingRepo, PostgresBillingRepo

router = APIRouter(prefix="/v1/billing", tags=["billing"])


@lru_cache
def _pg_repo(dsn: str) -> PostgresBillingRepo:
    return PostgresBillingRepo(dsn)


def get_repo(settings: Settings = Depends(get_settings)) -> BillingRepo:
    if not settings.database_url:
        raise HTTPException(status.HTTP_503_SERVICE_UNAVAILABLE, "billing database not configured")
    return _pg_repo(settings.database_url)


def get_razorpay(settings: Settings = Depends(get_settings)) -> RazorpayClient:
    if not (settings.razorpay_key_id and settings.razorpay_key_secret):
        raise HTTPException(status.HTTP_503_SERVICE_UNAVAILABLE, "Razorpay is not configured")
    return HttpRazorpay(settings.razorpay_key_id, settings.razorpay_key_secret)


class CheckoutIn(BaseModel):
    plan_code: str


@router.post("/checkout")
def checkout(body: CheckoutIn, user: Principal = Depends(current_user), repo: BillingRepo = Depends(get_repo),
             rzp: RazorpayClient = Depends(get_razorpay)) -> dict:
    m = repo.membership(user.user_id)
    if m is None:
        raise HTTPException(status.HTTP_403_FORBIDDEN, "no business for this user")
    org_id, role = m
    if role != "owner":
        raise HTTPException(status.HTTP_403_FORBIDDEN, "only the owner can change the plan")
    plan = repo.plan(body.plan_code)
    if plan is None or plan.price_paise <= 0:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "unknown plan")
    if plan.code == "trader_pilot" and repo.pilot_used(org_id):
        raise HTTPException(status.HTTP_409_CONFLICT, "the pilot can be used once per business")
    notes = {"org_id": org_id, "plan_code": plan.code}
    if plan.billing_interval == "month" and plan.razorpay_plan_id:
        link = rzp.create_subscription(plan.razorpay_plan_id, notes)
    else:
        ref = f"{org_id[:8]}-{plan.code}-{int(datetime.now(timezone.utc).timestamp())}"
        link = rzp.create_payment_link(plan.price_paise, f"Tolofy {plan.name}", notes, ref)
    return {"short_url": link.short_url, "provider_ref": link.provider_ref}


def _ts(v: int | None) -> datetime:
    return datetime.fromtimestamp(v, tz=timezone.utc) if v else datetime.now(timezone.utc)


@router.post("/webhook")
async def webhook(request: Request, settings: Settings = Depends(get_settings), repo: BillingRepo = Depends(get_repo)) -> dict:
    raw = await request.body()
    if not verify_webhook_signature(raw, request.headers.get("X-Razorpay-Signature"), settings.razorpay_webhook_secret):
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "invalid signature")
    event = json.loads(raw)
    event_type = event.get("event", "")
    event_id = request.headers.get("X-Razorpay-Event-Id") or hashlib.sha256(raw).hexdigest()
    if not repo.record_event("razorpay", event_id, event_type, event):
        return {"ok": True, "duplicate": True}

    error: str | None = None
    try:
        payload = event.get("payload", {})
        payment = (payload.get("payment") or {}).get("entity") or {}
        if event_type == "payment_link.paid":
            link = payload["payment_link"]["entity"]
            error = _activate(repo, link.get("notes") or {}, link["id"], payment, settings)
        elif event_type == "subscription.charged":
            sub = payload["subscription"]["entity"]
            error = _activate(repo, sub.get("notes") or {}, sub["id"], payment, settings)
        elif event_type in ("subscription.halted", "subscription.pending"):
            repo.set_status(payload["subscription"]["entity"]["id"], "past_due")
        elif event_type in ("subscription.cancelled", "subscription.completed"):
            repo.set_status(payload["subscription"]["entity"]["id"], "cancelled")
    except (KeyError, TypeError) as e:
        error = f"malformed event: {e}"
    repo.mark_event("razorpay", event_id, error)
    return {"ok": error is None}


def _activate(repo: BillingRepo, notes: dict, provider_ref: str, payment: dict, settings: Settings) -> str | None:
    org_id, plan_code = notes.get("org_id"), notes.get("plan_code")
    if not org_id or not plan_code:
        return "missing org_id/plan_code notes"
    plan = repo.plan(plan_code)
    if plan is None:
        return f"unknown plan {plan_code}"
    amount = int(payment.get("amount") or 0)
    if amount != plan.price_paise:
        return f"amount {amount} does not match plan price {plan.price_paise}"  # never activate on a short payment
    repo.activate(org_id, plan_code, provider_ref, payment["id"], amount, _ts(payment.get("created_at")))
    return None
