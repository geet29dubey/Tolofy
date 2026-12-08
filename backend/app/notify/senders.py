"""Delivery channels behind small interfaces so they can be swapped or faked in tests."""

from typing import Protocol

import httpx


class PushSender(Protocol):
    def send(self, tokens: list[str], title: str, body: str, data: dict) -> list[str]: ...  # returns invalid tokens


class WhatsAppSender(Protocol):
    def send(self, phone_e164: str, kind: str, lang: str, params: list[str]) -> None: ...  # params in template order


class ExpoPush:
    URL = "https://exp.host/--/api/v2/push/send"

    def __init__(self, access_token: str = "", timeout: float = 10.0) -> None:
        self._headers = {"Content-Type": "application/json", **({"Authorization": f"Bearer {access_token}"} if access_token else {})}
        self._timeout = timeout

    def send(self, tokens: list[str], title: str, body: str, data: dict) -> list[str]:
        msgs = [{"to": t, "title": title, "body": body, "data": data, "sound": "default", "channelId": "default"} for t in tokens]
        r = httpx.post(self.URL, json=msgs, headers=self._headers, timeout=self._timeout)
        r.raise_for_status()
        invalid = []
        for t, ticket in zip(tokens, r.json().get("data", [])):
            if ticket.get("status") == "error" and (ticket.get("details") or {}).get("error") == "DeviceNotRegistered":
                invalid.append(t)
        return invalid


class WhatsAppCloud:
    """Sends approved template messages only (business-initiated messages must use templates)."""

    def __init__(self, token: str, phone_number_id: str, timeout: float = 10.0) -> None:
        self._url = f"https://graph.facebook.com/v20.0/{phone_number_id}/messages"
        self._headers = {"Authorization": f"Bearer {token}"}
        self._timeout = timeout

    def send(self, phone_e164: str, kind: str, lang: str, params: list[str]) -> None:
        body = {
            "messaging_product": "whatsapp",
            "to": phone_e164.lstrip("+"),
            "type": "template",
            "template": {
                "name": f"tolofy_{kind}",
                "language": {"code": "en" if lang == "en" else "hi"},
                "components": [{"type": "body", "parameters": [{"type": "text", "text": v} for v in params]}] if params else [],
            },
        }
        r = httpx.post(self._url, json=body, headers=self._headers, timeout=self._timeout)
        r.raise_for_status()
