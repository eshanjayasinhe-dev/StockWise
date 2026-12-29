from datetime import datetime, timezone
from uuid import uuid4

from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException

from app.api.dependencies import current_user, require_roles
from app.db.mongo import get_client, get_database
from app.modules.inventory.schemas import StockAdjustment
from app.modules.products.routes import as_product
from app.modules.products.schemas import ProductOut
from app.modules.audit.service import create_audit_event, submit_event

router = APIRouter(prefix="/api/inventory", tags=["inventory"])


@router.post("/{product_id}/adjust", response_model=ProductOut)
def adjust_stock(
    product_id: str,
    body: StockAdjustment,
    background_tasks: BackgroundTasks,
    user: dict = Depends(require_roles("owner", "manager", "employee")),
) -> ProductOut:
    if body.delta == 0:
        raise HTTPException(status_code=400, detail="Stock adjustment cannot be zero.")
    db = get_database()
    client = get_client()
    if client is None:
        raise HTTPException(status_code=503, detail="MongoDB is not configured.")
    now = datetime.now(timezone.utc)
    try:
        with client.start_session() as session:
            with session.start_transaction():
                query = {"_id": product_id, "business_id": user["business_id"], "active": True}
                if body.delta < 0:
                    query["quantity"] = {"$gte": -body.delta}
                product = db.products.find_one_and_update(
                    query, {"$inc": {"quantity": body.delta}, "$set": {"updated_at": now}}, return_document=True, session=session,
                )
                if not product:
                    raise HTTPException(status_code=400, detail="Product not found or adjustment would make stock negative.")
                db.stock_movements.insert_one({
                    "_id": str(uuid4()), "business_id": user["business_id"], "product_id": product_id,
                    "type": "adjustment", "delta": body.delta, "reason": body.reason.strip(),
                    "actor_id": user["_id"], "created_at": now,
                }, session=session)
                if product["quantity"] <= product["minimum_quantity"]:
                    db.notifications.update_one(
                        {"business_id": user["business_id"], "product_id": product_id, "read": False},
                        {"$setOnInsert": {
                            "_id": str(uuid4()), "business_id": user["business_id"], "product_id": product_id,
                            "type": "low_stock", "read": False, "created_at": now,
                        }, "$set": {"quantity": product["quantity"], "minimum_quantity": product["minimum_quantity"]}},
                        upsert=True, session=session,
                    )
                else:
                    db.notifications.update_many(
                        {"business_id": user["business_id"], "product_id": product_id, "type": "low_stock", "read": False},
                        {"$set": {"read": True, "resolved_at": now}}, session=session,
                    )
                event_id = create_audit_event(db, user["business_id"], "stock_adjustment", product_id, {"delta": body.delta, "reason": body.reason.strip(), "quantity_after": product["quantity"]}, user["_id"], session=session)
    except HTTPException:
        raise
    except Exception as exc:
        raise HTTPException(status_code=503, detail="Stock adjustment could not be saved. Check the database connection and retry.") from exc
    background_tasks.add_task(submit_event, event_id)
    return as_product(product)


@router.get("/{product_id}/movements")
def stock_movements(product_id: str, user: dict = Depends(current_user)) -> list[dict]:
    rows = get_database().stock_movements.find(
        {"business_id": user["business_id"], "product_id": product_id}, {"_id": 0}
    ).sort("created_at", -1).limit(200)
    return list(rows)

