from datetime import datetime, timezone
from uuid import uuid4

from fastapi import APIRouter, Depends, HTTPException
from pymongo.errors import DuplicateKeyError

from app.api.dependencies import current_user, require_roles
from app.db.mongo import get_client, get_database
from app.modules.categories.schemas import CategoryCreate, CategoryOut, CategoryUpdate

router = APIRouter(prefix="/api/categories", tags=["categories"])


def as_category(doc: dict) -> CategoryOut:
    return CategoryOut(id=doc["_id"], name=doc["name"], description=doc.get("description", ""), created_at=doc["created_at"])


def ensure_category(db, business_id: str, name: str) -> None:
    normalized = name.strip()
    if normalized.casefold() == "uncategorised":
        return
    exists = db.categories.find_one({"business_id": business_id, "name_key": normalized.casefold()})
    if not exists:
        existing_names = db.products.distinct("category", {"business_id": business_id, "active": True})
        exists = any(item.casefold() == normalized.casefold() for item in existing_names)
    if not exists:
        raise HTTPException(status_code=422, detail="Choose an existing category or create it first.")


@router.get("", response_model=list[CategoryOut])
def list_categories(user: dict = Depends(current_user)) -> list[CategoryOut]:
    db = get_database()
    rows = {doc["name_key"]: doc for doc in db.categories.find({"business_id": user["business_id"]}).sort("name", 1)}
    now = datetime.now(timezone.utc)
    for name in db.products.distinct("category", {"business_id": user["business_id"], "active": True}):
        key = name.casefold()
        if key != "uncategorised" and key not in rows:
            rows[key] = {"_id": f"legacy-{key}", "name": name, "description": "", "created_at": now}
    return [as_category(row) for row in sorted(rows.values(), key=lambda item: item["name"].casefold())]


@router.post("", response_model=CategoryOut, status_code=201)
def create_category(body: CategoryCreate, user: dict = Depends(require_roles("owner", "manager"))) -> CategoryOut:
    name = body.name.strip()
    if name.casefold() == "uncategorised":
        raise HTTPException(status_code=409, detail="Uncategorised is a reserved default category.")
    doc = {
        "_id": str(uuid4()), "business_id": user["business_id"], "name": name,
        "name_key": name.casefold(), "description": body.description.strip(),
        "created_at": datetime.now(timezone.utc), "updated_at": datetime.now(timezone.utc),
    }
    try:
        get_database().categories.insert_one(doc)
    except DuplicateKeyError as exc:
        raise HTTPException(status_code=409, detail="A category with that name already exists.") from exc
    return as_category(doc)


@router.patch("/{category_id}", response_model=CategoryOut)
def update_category(
    category_id: str,
    body: CategoryUpdate,
    user: dict = Depends(require_roles("owner", "manager")),
) -> CategoryOut:
    changes = body.model_dump(exclude_unset=True, exclude_none=True)
    if not changes:
        raise HTTPException(status_code=400, detail="Provide a category field to update.")
    db = get_database()
    doc = db.categories.find_one({"_id": category_id, "business_id": user["business_id"]})
    if not doc:
        raise HTTPException(status_code=404, detail="Category not found.")
    old_name = doc["name"]
    if "name" in changes:
        changes["name"] = changes["name"].strip()
        if changes["name"].casefold() == "uncategorised":
            raise HTTPException(status_code=409, detail="Uncategorised is a reserved default category.")
        changes["name_key"] = changes["name"].casefold()
    changes["updated_at"] = datetime.now(timezone.utc)
    try:
        if "name" in changes and changes["name"] != old_name:
            client = get_client()
            if client is None:
                raise RuntimeError("MongoDB is not configured.")
            with client.start_session() as session:
                with session.start_transaction():
                    updated = db.categories.find_one_and_update({"_id": category_id, "business_id": user["business_id"]}, {"$set": changes}, return_document=True, session=session)
                    db.products.update_many({"business_id": user["business_id"], "category": old_name}, {"$set": {"category": changes["name"], "updated_at": changes["updated_at"]}}, session=session)
        else:
            updated = db.categories.find_one_and_update({"_id": category_id, "business_id": user["business_id"]}, {"$set": changes}, return_document=True)
    except DuplicateKeyError as exc:
        raise HTTPException(status_code=409, detail="A category with that name already exists.") from exc
    except Exception as exc:
        raise HTTPException(status_code=503, detail="Category update could not be saved.") from exc
    return as_category(updated)


@router.delete("/{category_id}", status_code=204)
def delete_category(category_id: str, user: dict = Depends(require_roles("owner", "manager"))) -> None:
    db = get_database()
    category = db.categories.find_one({"_id": category_id, "business_id": user["business_id"]})
    if not category:
        raise HTTPException(status_code=404, detail="Category not found.")
    if db.products.count_documents({"business_id": user["business_id"], "category": category["name"], "active": True}):
        raise HTTPException(status_code=409, detail="Move active products to another category before deleting this one.")
    db.categories.delete_one({"_id": category_id, "business_id": user["business_id"]})
