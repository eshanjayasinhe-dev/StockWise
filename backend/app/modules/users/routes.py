from datetime import datetime, timezone
from uuid import uuid4

from fastapi import APIRouter, Depends, HTTPException
from pymongo.errors import DuplicateKeyError

from app.api.dependencies import require_roles
from app.core.security import hash_password
from app.db.mongo import get_database
from app.modules.users.schemas import ManagedUser, UserCreate, UserUpdate

router = APIRouter(prefix="/api/users", tags=["user management"])


def managed_user(doc: dict) -> ManagedUser:
    return ManagedUser(id=doc["_id"], name=doc["name"], email=doc["email"], role=doc["role"], active=doc["active"])


@router.get("", response_model=list[ManagedUser])
def list_users(actor: dict = Depends(require_roles("owner", "manager"))) -> list[ManagedUser]:
    rows = get_database().users.find({"business_id": actor["business_id"], "role": {"$ne": "owner"}}).sort("name", 1)
    return [managed_user(row) for row in rows]


@router.post("", response_model=ManagedUser, status_code=201)
def create_user(body: UserCreate, actor: dict = Depends(require_roles("owner", "manager"))) -> ManagedUser:
    role = body.role if actor["role"] == "owner" else "employee"
    email = str(body.email).strip().lower()
    db = get_database()
    existing = db.users.find_one({"email": email}, {"_id": 1})
    if existing:
        raise HTTPException(
            status_code=409,
            detail="That email is already used by a StockWise account. Inactive accounts, owners, and accounts in other workspaces also reserve the email.",
        )
    doc = {
        "_id": str(uuid4()),
        # Some deployed databases still carry the old unique username index.
        # This app authenticates by email, but keep that legacy index satisfied.
        "username": f"sw_{uuid4().hex}",
        "business_id": actor["business_id"], "name": body.name.strip(),
        "email": email, "password_hash": hash_password(body.password),
        "role": role, "active": True, "created_at": datetime.now(timezone.utc),
    }
    try:
        db.users.insert_one(doc)
    except DuplicateKeyError as exc:
        details = exc.details or {}
        key_pattern = details.get("keyPattern") or {}
        key_value = details.get("keyValue") or {}
        if "email" in key_pattern or "email" in key_value:
            raise HTTPException(
                status_code=409,
                detail="That email is already used by a StockWise account. Inactive accounts, owners, and accounts in other workspaces also reserve the email.",
            ) from exc
        raise HTTPException(status_code=409, detail="A record identifier conflict occurred. Please try creating the account again.") from exc
    return managed_user(doc)


@router.patch("/{user_id}", response_model=ManagedUser)
def update_user(
    user_id: str,
    body: UserUpdate,
    actor: dict = Depends(require_roles("owner", "manager")),
) -> ManagedUser:
    db = get_database()
    target = db.users.find_one({"_id": user_id, "business_id": actor["business_id"]})
    if not target or target["role"] == "owner":
        raise HTTPException(status_code=404, detail="Managed account not found.")
    if actor["role"] == "manager" and target["role"] != "employee":
        raise HTTPException(status_code=403, detail="Managers can manage employee accounts only.")
    changes = body.model_dump(exclude_unset=True, exclude_none=True)
    if actor["role"] == "manager" and changes.get("role") not in {None, "employee"}:
        raise HTTPException(status_code=403, detail="Managers cannot promote employees to manager.")
    if not changes:
        raise HTTPException(status_code=400, detail="Provide an account field to update.")
    changes["updated_at"] = datetime.now(timezone.utc)
    doc = db.users.find_one_and_update({"_id": user_id}, {"$set": changes}, return_document=True)
    return managed_user(doc)

