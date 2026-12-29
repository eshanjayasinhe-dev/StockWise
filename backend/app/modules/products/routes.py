from datetime import datetime, timezone
import re
from uuid import uuid4

from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException, Query
from pymongo.errors import DuplicateKeyError

from app.api.dependencies import current_user, require_roles
from app.db.mongo import get_client, get_database
from app.modules.products.schemas import ProductCreate, ProductOut, ProductUpdate
from app.modules.audit.service import create_audit_event, submit_event
from app.modules.categories.routes import ensure_category

router = APIRouter(prefix="/api/products", tags=["products"])


def as_product(document: dict) -> ProductOut:
    return ProductOut(
        id=document["_id"], name=document["name"], sku=document["sku"],
        category=document.get("category", "Uncategorised"), price_lkr=document["price_lkr"],
        quantity=document["quantity"], minimum_quantity=document["minimum_quantity"],
        created_at=document["created_at"],
    )


@router.get("", response_model=list[ProductOut])
def list_products(
    search: str = Query(default="", max_length=100),
    user: dict = Depends(current_user),
) -> list[ProductOut]:
    query: dict = {"business_id": user["business_id"], "active": True}
    if search.strip():
        query["$or"] = [
            {"name": {"$regex": re.escape(search.strip()), "$options": "i"}},
            {"sku": {"$regex": re.escape(search.strip()), "$options": "i"}},
            {"category": {"$regex": re.escape(search.strip()), "$options": "i"}},
        ]
    return [as_product(doc) for doc in get_database().products.find(query).sort("name", 1).limit(500)]


@router.post("", response_model=ProductOut, status_code=201)
def create_product(body: ProductCreate, background_tasks: BackgroundTasks, user: dict = Depends(require_roles("owner", "manager"))) -> ProductOut:
    db = get_database()
    ensure_category(db, user["business_id"], body.category)
    now = datetime.now(timezone.utc)
    document = {
        "_id": str(uuid4()), "business_id": user["business_id"], "name": body.name.strip(),
        "sku": body.sku.strip().upper(), "category": body.category.strip(),
        "price_lkr": body.price_lkr, "quantity": body.quantity,
        "minimum_quantity": body.minimum_quantity, "active": True,
        "created_at": now, "updated_at": now,
    }
    try:
        client = get_client()
        if client is None:
            raise RuntimeError("MongoDB is not configured.")
        with client.start_session() as session:
            with session.start_transaction():
                db.products.insert_one(document, session=session)
                if body.quantity:
                    db.stock_movements.insert_one({
                        "_id": str(uuid4()), "business_id": user["business_id"], "product_id": document["_id"],
                        "type": "opening_balance", "delta": body.quantity, "reason": "Initial product stock",
                        "actor_id": user["_id"], "created_at": now,
                    }, session=session)
                if body.quantity <= body.minimum_quantity:
                    db.notifications.insert_one({
                        "_id": str(uuid4()), "business_id": user["business_id"], "product_id": document["_id"],
                        "type": "low_stock", "quantity": body.quantity, "minimum_quantity": body.minimum_quantity,
                        "read": False, "created_at": now,
                    }, session=session)
                event_id = create_audit_event(db, user["business_id"], "stock_addition", document["_id"], {"sku": document["sku"], "quantity": body.quantity}, user["_id"], session=session)
    except DuplicateKeyError as exc:
        raise HTTPException(status_code=409, detail="A product with that SKU already exists.") from exc
    except Exception as exc:
        raise HTTPException(status_code=503, detail="Product could not be saved. Check the database connection and retry.") from exc
    background_tasks.add_task(submit_event, event_id)
    return as_product(document)


@router.patch("/{product_id}", response_model=ProductOut)
def update_product(
    product_id: str,
    body: ProductUpdate,
    user: dict = Depends(require_roles("owner", "manager")),
) -> ProductOut:
    changes = body.model_dump(exclude_unset=True, exclude_none=True)
    if not changes:
        raise HTTPException(status_code=400, detail="Provide at least one field to update.")
    if "sku" in changes:
        changes["sku"] = changes["sku"].strip().upper()
    changes["updated_at"] = datetime.now(timezone.utc)
    if "category" in changes:
        ensure_category(get_database(), user["business_id"], changes["category"])
    try:
        doc = get_database().products.find_one_and_update(
            {"_id": product_id, "business_id": user["business_id"], "active": True},
            {"$set": changes}, return_document=True,
        )
    except DuplicateKeyError as exc:
        raise HTTPException(status_code=409, detail="A product with that SKU already exists.") from exc
    if not doc:
        raise HTTPException(status_code=404, detail="Product not found.")
    db = get_database()
    now = datetime.now(timezone.utc)
    if doc["quantity"] <= doc["minimum_quantity"]:
        db.notifications.update_one(
            {"business_id": user["business_id"], "product_id": product_id, "read": False},
            {"$setOnInsert": {"_id": str(uuid4()), "business_id": user["business_id"], "product_id": product_id, "type": "low_stock", "read": False, "created_at": now}, "$set": {"quantity": doc["quantity"], "minimum_quantity": doc["minimum_quantity"]}},
            upsert=True,
        )
    else:
        db.notifications.update_many({"business_id": user["business_id"], "product_id": product_id, "type": "low_stock", "read": False}, {"$set": {"read": True, "resolved_at": now}})
    return as_product(doc)


@router.delete("/{product_id}", status_code=204)
def delete_product(product_id: str, user: dict = Depends(require_roles("owner", "manager"))) -> None:
    result = get_database().products.update_one(
        {"_id": product_id, "business_id": user["business_id"], "active": True},
        {"$set": {"active": False, "updated_at": datetime.now(timezone.utc)}},
    )
    if not result.modified_count:
        raise HTTPException(status_code=404, detail="Product not found.")

