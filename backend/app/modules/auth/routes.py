from datetime import datetime, timezone
from uuid import uuid4

from fastapi import APIRouter, HTTPException, Request, Response, status
from pymongo import ReturnDocument
from pymongo.errors import DuplicateKeyError

from app.core.config import get_settings
from app.core.security import create_access_token, hash_password, verify_password
from app.db.mongo import get_database
from app.modules.auth.schemas import LoginRequest, ProfileUpdate, RegisterRequest, UserResponse
from app.api.dependencies import current_user
from fastapi import Depends

router = APIRouter(prefix="/api/auth", tags=["authentication"])


def public_user(document: dict) -> UserResponse:
    return UserResponse(
        id=document["_id"],
        name=document["name"],
        email=document["email"],
        role=document["role"],
    )


def set_session(response: Response, token: str) -> None:
    settings = get_settings()
    response.set_cookie(
        "stockwise_session",
        token,
        httponly=True,
        secure=settings.environment == "production",
        samesite="lax",
        max_age=settings.jwt_expire_minutes * 60,
        path="/",
    )


@router.post("/register", response_model=UserResponse, status_code=status.HTTP_201_CREATED)
def register(body: RegisterRequest, response: Response) -> UserResponse:
    db = get_database()
    now = datetime.now(timezone.utc)
    user_id = str(uuid4())
    document = {
        "_id": user_id,
        # Older deployments still have a unique username index; authentication
        # in this app uses email, so generate a private compatibility value.
        "username": f"sw_{uuid4().hex}",
        "name": body.name.strip(),
        "email": str(body.email).lower(),
        "password_hash": hash_password(body.password),
        "role": "employee",
        "business_id": "default",
        "active": True,
        "created_at": now,
        "updated_at": now,
    }
    try:
        db.users.insert_one(document)
    except DuplicateKeyError as exc:
        raise HTTPException(status_code=409, detail="An account with that email already exists.") from exc

    # The first account is the Owner. The single document update makes the
    # bootstrap claim safe when two people register at the same time.
    try:
        owner_claim = db.workspace.find_one_and_update(
            {"_id": "primary", "owner_user_id": {"$exists": False}},
            {"$set": {"owner_user_id": user_id, "business_id": "default"}},
            upsert=True,
            return_document=ReturnDocument.AFTER,
        )
    except DuplicateKeyError:
        owner_claim = db.workspace.find_one({"_id": "primary"})
    if owner_claim and owner_claim.get("owner_user_id") == user_id:
        document["role"] = "owner"
        db.users.update_one({"_id": user_id}, {"$set": {"role": "owner"}})

    set_session(response, create_access_token(user_id, document["role"], "default"))
    return public_user(document)


@router.post("/login", response_model=UserResponse)
def login(body: LoginRequest, response: Response) -> UserResponse:
    user = get_database().users.find_one({"email": str(body.email).lower(), "active": True})
    if not user or not verify_password(body.password, user["password_hash"]):
        raise HTTPException(status_code=401, detail="Email or password is incorrect.")
    token = create_access_token(user["_id"], user["role"], user["business_id"])
    set_session(response, token)
    return public_user(user)


@router.post("/logout", status_code=status.HTTP_204_NO_CONTENT)
def logout(response: Response) -> Response:
    response.delete_cookie("stockwise_session", path="/")
    response.status_code = status.HTTP_204_NO_CONTENT
    return response


@router.get("/me", response_model=UserResponse)
def me(user: dict = Depends(current_user)) -> UserResponse:
    return public_user(user)


@router.patch("/me", response_model=UserResponse)
def update_me(body: ProfileUpdate, user: dict = Depends(current_user)) -> UserResponse:
    changes = {}
    if body.name is not None:
        changes["name"] = body.name.strip()
    if body.new_password is not None:
        if not verify_password(body.current_password or "", user["password_hash"]):
            raise HTTPException(status_code=400, detail="Current password is incorrect.")
        changes["password_hash"] = hash_password(body.new_password)
    changes["updated_at"] = datetime.now(timezone.utc)
    document = get_database().users.find_one_and_update({"_id": user["_id"]}, {"$set": changes}, return_document=True)
    if not document:
        raise HTTPException(status_code=404, detail="Account not found.")
    return public_user(document)

