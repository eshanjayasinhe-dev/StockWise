# Backend

FastAPI application using Pydantic and MongoDB.

- `app/api/` - API router composition and shared dependencies.
- `app/core/` - Configuration, security and application-wide settings.
- `app/db/` - MongoDB connection and index setup.
- `app/modules/` - Feature modules. Each module owns its routes, schemas, business rules and data access as needed.
- `tests/` - Backend tests.

Run locally from this directory with `python -m uvicorn app.main:app --reload --port 8000`.
Copy the root `.env.example` to `.env` and configure MongoDB before using data endpoints.

