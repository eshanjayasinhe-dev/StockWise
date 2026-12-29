from contextlib import asynccontextmanager
from datetime import datetime, timezone
import os
from uuid import uuid4

from fastapi import FastAPI
from fastapi import HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import RedirectResponse

from app.core.config import get_settings
from app.core.security import hash_password
from app.modules.auth.routes import router as auth_router
from app.modules.inventory.routes import router as inventory_router
from app.modules.notifications.routes import router as notifications_router
from app.modules.products.routes import router as products_router
from app.modules.reports.routes import reports_router, router as dashboard_router
from app.modules.sales.routes import router as sales_router
from app.modules.users.routes import router as users_router
from app.modules.assistant.routes import router as assistant_router
from app.modules.reports.powerbi_routes import router as powerbi_router
from app.modules.reports.bi_routes import router as bi_router
from app.modules.audit.routes import router as audit_router
from app.modules.forecasting.routes import router as forecasting_router
from app.modules.recommendations.routes import router as recommendations_router
from app.modules.categories.routes import router as categories_router
from app.modules.purchase_orders.routes import router as purchase_orders_router
from app.modules.suppliers.routes import router as suppliers_router
from app.modules.workspace.routes import router as workspace_router
from app.db.mongo import ensure_indexes, get_client, get_database

settings = get_settings()


def reset_accounts_and_create_owner() -> None:
    """One-time production bootstrap, enabled only by temporary Render env vars."""
    if os.getenv("STOCKWISE_RESET_ACCOUNTS_AND_CREATE_OWNER", "").lower() != "true":
        return

    name = os.getenv("STOCKWISE_BOOTSTRAP_OWNER_NAME", "").strip()
    email = os.getenv("STOCKWISE_BOOTSTRAP_OWNER_EMAIL", "").strip().lower()
    password = os.getenv("STOCKWISE_BOOTSTRAP_OWNER_PASSWORD", "")
    if not name or not email or not password:
        raise RuntimeError("Owner bootstrap is enabled but owner details are incomplete.")

    db = get_database()
    workspace = db.workspace.find_one({"_id": "primary"}, {"owner_user_id": 1}) or {}
    existing = db.users.find_one(
        {"email": email, "role": "owner", "active": True}, {"_id": 1}
    )
    if existing and workspace.get("owner_user_id") == existing["_id"]:
        return

    user_id = str(uuid4())
    now = datetime.now(timezone.utc)
    db.users.delete_many({})
    db.users.insert_one({
        "_id": user_id,
        "username": f"sw_{uuid4().hex}",
        "name": name,
        "email": email,
        "password_hash": hash_password(password),
        "role": "owner",
        "business_id": "default",
        "active": True,
        "created_at": now,
        "updated_at": now,
    })
    db.workspace.update_one(
        {"_id": "primary"},
        {"$set": {"owner_user_id": user_id, "business_id": "default"}},
        upsert=True,
    )


@asynccontextmanager
async def lifespan(_: FastAPI):
    if settings.mongodb_uri:
        try:
            ensure_indexes()
        except Exception:
            # The API remains available for health checks while Atlas access is fixed.
            pass
    reset_accounts_and_create_owner()
    yield


app = FastAPI(title=settings.app_name, version="0.1.0", lifespan=lifespan)
app.add_middleware(
    CORSMiddleware,
    allow_origins=[settings.frontend_origin],
    allow_credentials=True,
    allow_methods=["GET", "POST", "PATCH", "DELETE"],
    allow_headers=["Content-Type", "Authorization"],
)
app.include_router(auth_router)
app.include_router(products_router)
app.include_router(inventory_router)
app.include_router(sales_router)
app.include_router(notifications_router)
app.include_router(dashboard_router)
app.include_router(reports_router)
app.include_router(users_router)
app.include_router(assistant_router)
app.include_router(powerbi_router)
app.include_router(bi_router)
app.include_router(audit_router)
app.include_router(forecasting_router)
app.include_router(recommendations_router)
app.include_router(categories_router)
app.include_router(suppliers_router)
app.include_router(workspace_router)
app.include_router(purchase_orders_router)


@app.get("/", include_in_schema=False)
def root() -> RedirectResponse:
    return RedirectResponse(url=settings.frontend_origin, status_code=307)


@app.get("/api/health", tags=["system"])
def health() -> dict[str, str]:
    if not settings.mongodb_uri:
        return {"status": "degraded", "service": "stockwise-api", "mongodb": "not_configured"}
    try:
        client = get_client()
        if client is None:
            raise RuntimeError("MongoDB not configured")
        client.admin.command("ping")
        return {"status": "ok", "service": "stockwise-api", "mongodb": "connected"}
    except Exception as exc:
        raise HTTPException(status_code=503, detail="MongoDB is not reachable.") from exc



