"""
Tolofy transactional API. Postgres RPCs handle the collector ledger (Phase 2);
this service will own pool reservations, reconciliation and settlements
(Phases 4–6). It never moves or holds trade money.
"""

import hashlib
import json

from fastapi import Body, Depends, FastAPI, HTTPException, status
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from pydantic import BaseModel

from .auth import Principal, current_user
from .config import get_settings
from .idempotency import IdempotencyStore, MemoryStore, StoredResponse, idempotency_key
from .billing.routes import router as billing_router
from .notify.routes import router as notify_router
from .state_machines import MACHINES, InvalidTransition

app = FastAPI(title="Tolofy API", version="0.8.0")
_settings = get_settings()
if _settings.cors_origins:
    app.add_middleware(CORSMiddleware, allow_origins=_settings.cors_origins, allow_methods=["*"], allow_headers=["*"])

app.include_router(billing_router)
app.include_router(notify_router)

_store: IdempotencyStore = MemoryStore()


def get_store() -> IdempotencyStore:
    return _store


@app.get("/health")
def health() -> dict:
    return {"status": "ok", "service": "tolofy-api", "version": app.version}


@app.get("/v1/me")
def me(user: Principal = Depends(current_user)) -> dict:
    return {"user_id": user.user_id, "phone": user.phone}


@app.get("/v1/state-machines")
def state_machines() -> dict:
    return {name: m.describe() for name, m in MACHINES.items()}


class TransitionCheck(BaseModel):
    machine: str
    from_state: str
    to_state: str


@app.post("/v1/transitions/check")
def check_transition(
    body: TransitionCheck = Body(...),
    user: Principal = Depends(current_user),
    key: str = Depends(idempotency_key),
    store: IdempotencyStore = Depends(get_store),
) -> JSONResponse:
    """Validates a proposed transition. Real state changes (Phase 4+) follow the same idempotent pattern."""
    request_hash = hashlib.sha256(json.dumps(body.model_dump(), sort_keys=True).encode()).hexdigest()
    prev = store.get(user.user_id, key)
    if prev is not None:
        if prev.request_hash != request_hash:
            raise HTTPException(status.HTTP_422_UNPROCESSABLE_ENTITY, "Idempotency-Key reused with a different request")
        return JSONResponse(prev.body, status_code=prev.status_code, headers={"Idempotent-Replay": "true"})

    machine = MACHINES.get(body.machine)
    if machine is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, f"unknown machine {body.machine!r}")
    try:
        result = {"allowed": True, "state": machine.transition(body.from_state, body.to_state)}
        code = status.HTTP_200_OK
    except InvalidTransition as e:
        result, code = {"allowed": False, "error": str(e)}, status.HTTP_409_CONFLICT
    store.put(user.user_id, key, StoredResponse(code, result, request_hash))
    return JSONResponse(result, status_code=code)
