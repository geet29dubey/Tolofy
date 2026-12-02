# Tolofy API (FastAPI)

Transactional service for pool reservations, reconciliation and settlements (Phases 4–6).
The collector ledger (Phase 2) is written through Postgres RPCs in `supabase/migrations`.
This service never holds or moves trade money.

```bash
python3 -m venv .venv
```

```bash
.venv/bin/pip install -r requirements.txt
```

```bash
.venv/bin/pytest
```

```bash
.venv/bin/uvicorn app.main:app --reload --port 8000
```

Settings come from the environment: `SUPABASE_URL` (JWKS verification) or `SUPABASE_JWT_SECRET` (legacy HS256 projects), and `DATABASE_URL`.
