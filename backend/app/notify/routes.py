import hmac
from functools import lru_cache

from fastapi import APIRouter, Depends, Header, HTTPException, status

from ..config import Settings, get_settings
from .dispatch import dispatch
from .repo import NotifyRepo, PostgresNotifyRepo
from .senders import ExpoPush, PushSender, WhatsAppCloud, WhatsAppSender

router = APIRouter(prefix="/v1/notifications", tags=["notifications"])


@lru_cache
def _repo(dsn: str) -> PostgresNotifyRepo:
    return PostgresNotifyRepo(dsn)


def get_notify_repo(settings: Settings = Depends(get_settings)) -> NotifyRepo:
    if not settings.database_url:
        raise HTTPException(status.HTTP_503_SERVICE_UNAVAILABLE, "database not configured")
    return _repo(settings.database_url)


def get_push(settings: Settings = Depends(get_settings)) -> PushSender | None:
    return ExpoPush(settings.expo_access_token)


def get_whatsapp(settings: Settings = Depends(get_settings)) -> WhatsAppSender | None:
    if settings.whatsapp_cloud_api_token and settings.whatsapp_phone_number_id:
        return WhatsAppCloud(settings.whatsapp_cloud_api_token, settings.whatsapp_phone_number_id)
    return None


@router.post("/dispatch")
def run_dispatch(
    x_cron_secret: str | None = Header(default=None),
    settings: Settings = Depends(get_settings),
    repo: NotifyRepo = Depends(get_notify_repo),
    push: PushSender | None = Depends(get_push),
    whatsapp: WhatsAppSender | None = Depends(get_whatsapp),
) -> dict:
    """Called by a scheduler (e.g. every 5 minutes) with the shared CRON_SECRET."""
    if not settings.cron_secret or not x_cron_secret or not hmac.compare_digest(x_cron_secret, settings.cron_secret):
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "bad cron secret")
    return dispatch(repo, push, whatsapp)
