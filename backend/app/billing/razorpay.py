"""Razorpay, behind an interface. Used for Tolofy's own SaaS fees only — never trade money."""

import hashlib
import hmac
from dataclasses import dataclass
from typing import Protocol

import httpx


@dataclass(frozen=True)
class CheckoutLink:
    provider_ref: str
    short_url: str


class RazorpayClient(Protocol):
    def create_payment_link(self, amount_paise: int, description: str, notes: dict[str, str], reference_id: str) -> CheckoutLink: ...
    def create_subscription(self, razorpay_plan_id: str, notes: dict[str, str]) -> CheckoutLink: ...


class HttpRazorpay:
    BASE = "https://api.razorpay.com/v1"

    def __init__(self, key_id: str, key_secret: str, timeout: float = 15.0) -> None:
        self._auth = (key_id, key_secret)
        self._timeout = timeout

    def _post(self, path: str, body: dict) -> dict:
        r = httpx.post(f"{self.BASE}{path}", json=body, auth=self._auth, timeout=self._timeout)
        r.raise_for_status()
        return r.json()

    def create_payment_link(self, amount_paise: int, description: str, notes: dict[str, str], reference_id: str) -> CheckoutLink:
        data = self._post("/payment_links", {
            "amount": amount_paise, "currency": "INR", "description": description, "reference_id": reference_id,
            "notes": notes, "reminder_enable": False,
        })
        return CheckoutLink(provider_ref=data["id"], short_url=data["short_url"])

    def create_subscription(self, razorpay_plan_id: str, notes: dict[str, str]) -> CheckoutLink:
        data = self._post("/subscriptions", {"plan_id": razorpay_plan_id, "total_count": 120, "customer_notify": 1, "notes": notes})
        return CheckoutLink(provider_ref=data["id"], short_url=data["short_url"])


def verify_webhook_signature(body: bytes, signature: str | None, secret: str) -> bool:
    """Razorpay signs the raw request body with HMAC-SHA256 using the webhook secret."""
    if not signature or not secret:
        return False
    expected = hmac.new(secret.encode(), body, hashlib.sha256).hexdigest()
    return hmac.compare_digest(expected, signature)
