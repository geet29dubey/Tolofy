"""
Idempotency for every write. The app sends `Idempotency-Key: <uuid>`; a replay
of the same key by the same user returns the stored response without running
the handler again. Production uses the idempotency_keys table; the in-memory
store is for tests and local runs.
"""

import uuid
from dataclasses import dataclass
from typing import Protocol

from fastapi import Header, HTTPException, status


@dataclass(frozen=True)
class StoredResponse:
    status_code: int
    body: dict
    request_hash: str


class IdempotencyStore(Protocol):
    def get(self, user_id: str, key: str) -> StoredResponse | None: ...
    def put(self, user_id: str, key: str, value: StoredResponse) -> None: ...


class MemoryStore:
    def __init__(self) -> None:
        self._data: dict[tuple[str, str], StoredResponse] = {}

    def get(self, user_id: str, key: str) -> StoredResponse | None:
        return self._data.get((user_id, key))

    def put(self, user_id: str, key: str, value: StoredResponse) -> None:
        self._data.setdefault((user_id, key), value)


def idempotency_key(idempotency_key: str = Header(..., alias="Idempotency-Key")) -> str:
    try:
        return str(uuid.UUID(idempotency_key))
    except ValueError as e:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Idempotency-Key must be a UUID") from e
