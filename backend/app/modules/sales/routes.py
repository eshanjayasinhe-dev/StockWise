from datetime import datetime, timezone
from uuid import uuid4

from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException, Query

from app.api.dependencies import current_user, require_roles
from app.db.mongo import get_client, get_database
from app.modules.sales.schemas import SaleCreate, SaleOut, SaleUpdate
from app.modules.audit.service import create_audit_event, submit_event

router = APIRouter(prefix="/api/sales", tags=["sales"])


def as_sale(document: dict) -> SaleOut:
    return SaleOut(
        id=document["_id"], product_id=document["product_id"], product_name=document["product_name"],
        quantity=document["quantity"], unit_price_lkr=document["unit_price_lkr"],
        total_lkr=document["total_lkr"], sold_at=document["sold_at"],
    )


@router.post("", response_model=SaleOut, status_code=201)
def record_sale(body: SaleCreate, background_tasks: BackgroundTasks, user: dict = Depends(require_roles("owner", "manager", "employee"))) -> SaleOut:
    db = get_database()
    now = body.sold_at or datetime.now(timezone.utc)
    sale_id = str(uuid4())
    try:
        client = get_client()
        if client is None:
            raise RuntimeError("MongoDB is not configured.")
        with client.start_session() as session:
            with session.start_transaction():
                product = db.products.find_one_and_update(
                    {
                        "_id": body.product_id,
                        "business_id": user["business_id"],
                        "active": True,
                        "quantity": {"$gte": body.quantity},
                    },
                    {"$inc": {"quantity": -body.quantity}, "$set": {"updated_at": datetime.now(timezone.utc)}},
                    return_document=True,
                    session=session,
                )
                if not product:
                    raise HTTPException(status_code=400, detail="Product not found or there is not enough stock.")
                sale = {
                    "_id": sale_id,
                    "business_id": user["business_id"],
                    "product_id": body.product_id,
                    "product_name": product["name"],
                    "quantity": body.quantity,
                    "unit_price_lkr": product["price_lkr"],
                    "total_lkr": round(product["price_lkr"] * body.quantity, 2),
                    "sold_at": now,
                    "actor_id": user["_id"],
                }
                db.sales.insert_one(sale, session=session)
                db.stock_movements.insert_one({
                    "_id": str(uuid4()), "business_id": user["business_id"], "product_id": body.product_id,
                    "type": "sale", "delta": -body.quantity, "reason": f"Sale {sale_id}",
                    "sale_id": sale_id, "actor_id": user["_id"], "created_at": now,
                }, session=session)
                event_id = create_audit_event(db, user["business_id"], "sale", sale_id, {"product_id": body.product_id, "quantity": body.quantity, "unit_price_lkr": product["price_lkr"], "total_lkr": sale["total_lkr"]}, user["_id"], session=session)
                if product["quantity"] <= product["minimum_quantity"]:
                    db.notifications.update_one(
                        {"business_id": user["business_id"], "product_id": body.product_id, "read": False},
                        {"$setOnInsert": {
                            "_id": str(uuid4()), "business_id": user["business_id"], "product_id": body.product_id,
                            "type": "low_stock", "read": False, "created_at": now,
                        }, "$set": {"quantity": product["quantity"], "minimum_quantity": product["minimum_quantity"]}},
                        upsert=True,
                        session=session,
                    )
                else:
                    db.notifications.update_many(
                        {"business_id": user["business_id"], "product_id": body.product_id, "type": "low_stock", "read": False},
                        {"$set": {"read": True, "resolved_at": now}}, session=session,
                    )
    except HTTPException:
        raise
    except Exception as exc:
        raise HTTPException(status_code=503, detail="Sale could not be saved. Check the database connection and retry.") from exc
    background_tasks.add_task(submit_event, event_id)
    return as_sale(sale)


@router.get("", response_model=list[SaleOut])
def list_sales(
    limit: int = Query(default=100, ge=1, le=500),
    user: dict = Depends(current_user),
) -> list[SaleOut]:
    docs = get_database().sales.find({"business_id": user["business_id"]}).sort("sold_at", -1).limit(limit)
    return [as_sale(doc) for doc in docs]


@router.patch("/{sale_id}", response_model=SaleOut)
def update_sale(
    sale_id: str,
    body: SaleUpdate,
    background_tasks: BackgroundTasks,
    user: dict = Depends(require_roles("owner", "manager")),
) -> SaleOut:
    changes = body.model_dump(exclude_unset=True, exclude_none=True)
    if not changes:
        raise HTTPException(status_code=400, detail="Provide a quantity or sale date to update.")
    db = get_database()
    client = get_client()
    if client is None:
        raise HTTPException(status_code=503, detail="MongoDB is not configured.")
    try:
        with client.start_session() as session:
            with session.start_transaction():
                previous = db.sales.find_one({"_id": sale_id, "business_id": user["business_id"]}, session=session)
                if not previous:
                    raise HTTPException(status_code=404, detail="Sale record not found.")
                new_quantity = changes.get("quantity", previous["quantity"])
                difference = new_quantity - previous["quantity"]
                product = db.products.find_one({"_id": previous["product_id"], "business_id": user["business_id"], "active": True}, session=session)
                if not product:
                    raise HTTPException(status_code=409, detail="The product for this sale is no longer active.")
                if difference > 0:
                    product_after = db.products.find_one_and_update(
                        {"_id": product["_id"], "quantity": {"$gte": difference}},
                        {"$inc": {"quantity": -difference}}, return_document=True, session=session,
                    )
                    if not product_after:
                        raise HTTPException(status_code=400, detail="There is not enough stock for this sale correction.")
                elif difference < 0:
                    product_after = db.products.find_one_and_update(
                        {"_id": product["_id"]}, {"$inc": {"quantity": -difference}}, return_document=True, session=session,
                    )
                else:
                    product_after = product
                new_total = round(previous["unit_price_lkr"] * new_quantity, 2)
                sale = db.sales.find_one_and_update(
                    {"_id": sale_id, "business_id": user["business_id"]},
                    {"$set": {"quantity": new_quantity, "total_lkr": new_total, "sold_at": changes.get("sold_at", previous["sold_at"]), "updated_at": datetime.now(timezone.utc)}},
                    return_document=True, session=session,
                )
                if difference:
                    db.stock_movements.insert_one({
                        "_id": str(uuid4()), "business_id": user["business_id"], "product_id": product["_id"],
                        "type": "sale_correction", "delta": -difference, "reason": f"Correction to sale {sale_id}",
                        "sale_id": sale_id, "actor_id": user["_id"], "created_at": datetime.now(timezone.utc),
                    }, session=session)
                if product_after["quantity"] <= product_after["minimum_quantity"]:
                    db.notifications.update_one(
                        {"business_id": user["business_id"], "product_id": product["_id"], "read": False},
                        {"$setOnInsert": {"_id": str(uuid4()), "business_id": user["business_id"], "product_id": product["_id"], "type": "low_stock", "read": False, "created_at": datetime.now(timezone.utc)}, "$set": {"quantity": product_after["quantity"], "minimum_quantity": product_after["minimum_quantity"]}},
                        upsert=True, session=session,
                    )
                else:
                    db.notifications.update_many(
                        {"business_id": user["business_id"], "product_id": product["_id"], "type": "low_stock", "read": False},
                        {"$set": {"read": True, "resolved_at": datetime.now(timezone.utc)}}, session=session,
                    )
                event_id = create_audit_event(db, user["business_id"], "sale_correction", sale_id, {"previous_quantity": previous["quantity"], "quantity": new_quantity, "previous_date": previous["sold_at"].isoformat(), "sale_date": sale["sold_at"].isoformat()}, user["_id"], session=session)
    except HTTPException:
        raise
    except Exception as exc:
        raise HTTPException(status_code=503, detail="Sale correction could not be saved. Check the database connection and retry.") from exc
    background_tasks.add_task(submit_event, event_id)
    return as_sale(sale)

