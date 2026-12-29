from datetime import datetime, timezone
from uuid import uuid4

from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException
from bson import ObjectId

from app.api.dependencies import require_roles
from app.db.mongo import get_client, get_database
from app.modules.audit.service import create_audit_event, submit_event
from app.modules.purchase_orders.schemas import PurchaseOrderCreate, PurchaseOrderOut, PurchaseOrderReceive

router = APIRouter(prefix="/api/purchase-orders", tags=["purchase orders"])


def as_purchase_order(doc: dict) -> PurchaseOrderOut:
    raw_status = str(doc.get("status", "ordered")).casefold()
    if raw_status in {"received", "complete", "completed"}:
        status = "received"
    elif "cancel" in raw_status:
        status = "cancelled"
    elif "partial" in raw_status:
        status = "partially_received"
    else:
        status = "ordered"
    items = [{
        "product_id": str(item.get("product_id", "")),
        "product_name": item.get("product_name", "Product"),
        "sku": item.get("sku", ""),
        "quantity": int(item.get("quantity", item.get("ordered_quantity", 0))),
        "received_quantity": int(item.get("received_quantity", 0)),
        "unit_cost_lkr": float(item.get("unit_cost_lkr", item.get("unit_cost", 0))),
    } for item in doc.get("items", [])]
    expected_date = doc.get("expected_date")
    if isinstance(expected_date, datetime):
        expected_date = expected_date.date()
    elif isinstance(expected_date, str) and "T" in expected_date:
        expected_date = datetime.fromisoformat(expected_date.replace("Z", "+00:00")).date()
    return PurchaseOrderOut(
        id=str(doc["_id"]), order_number=doc.get("order_number") or doc.get("po_number", ""),
        supplier_id=str(doc.get("supplier_id", "")), supplier_name=doc.get("supplier_name", ""),
        items=items, total_lkr=float(doc.get("total_lkr", doc.get("total_cost", 0))),
        status=status, expected_date=expected_date, notes=doc.get("notes", ""),
        created_at=doc["created_at"], updated_at=doc["updated_at"], received_at=doc.get("received_at", doc.get("received_date")),
    )


def business_scope(business_id: str) -> dict:
    if business_id == "default":
        return {"$or": [{"business_id": business_id}, {"business_id": {"$exists": False}}]}
    return {"business_id": business_id}


def id_values(value: str) -> list:
    values = [value]
    if ObjectId.is_valid(value):
        values.append(ObjectId(value))
    return values


def normalize_order(doc: dict) -> dict:
    normalized = dict(doc)
    normalized["order_number"] = doc.get("order_number") or doc.get("po_number", "")
    normalized["items"] = [{
        **item,
        "quantity": int(item.get("quantity", item.get("ordered_quantity", 0))),
        "received_quantity": int(item.get("received_quantity", 0)),
        "unit_cost_lkr": float(item.get("unit_cost_lkr", item.get("unit_cost", 0))),
    } for item in doc.get("items", [])]
    raw_status = str(doc.get("status", "ordered")).casefold()
    if raw_status in {"received", "complete", "completed"}:
        normalized["status"] = "received"
    elif "cancel" in raw_status:
        normalized["status"] = "cancelled"
    elif "partial" in raw_status:
        normalized["status"] = "partially_received"
    else:
        normalized["status"] = "ordered"
    return normalized


@router.get("", response_model=list[PurchaseOrderOut])
def list_purchase_orders(user: dict = Depends(require_roles("owner", "manager"))) -> list[PurchaseOrderOut]:
    rows = get_database().purchase_orders.find(business_scope(user["business_id"])).sort("created_at", -1).limit(500)
    return [as_purchase_order(row) for row in rows]


@router.post("", response_model=PurchaseOrderOut, status_code=201)
def create_purchase_order(
    body: PurchaseOrderCreate,
    background_tasks: BackgroundTasks,
    user: dict = Depends(require_roles("owner", "manager")),
) -> PurchaseOrderOut:
    db = get_database()
    supplier = db.suppliers.find_one({"_id": {"$in": id_values(body.supplier_id)}, **business_scope(user["business_id"])})
    if not supplier or not supplier.get("active", True):
        raise HTTPException(status_code=404, detail="Choose an active supplier in this workspace.")
    product_ids = [item.product_id for item in body.items]
    products = {
        product["_id"]: product
        for product in db.products.find({
            "_id": {"$in": product_ids}, "business_id": user["business_id"], "active": True,
        }, {"_id": 1, "name": 1, "sku": 1})
    }
    missing = [product_id for product_id in product_ids if product_id not in products]
    if missing:
        raise HTTPException(status_code=404, detail="One or more products are missing or inactive.")
    now = datetime.now(timezone.utc)
    order_id = str(uuid4())
    items = [{
        "product_id": item.product_id, "product_name": products[item.product_id]["name"],
        "sku": products[item.product_id]["sku"], "quantity": item.quantity,
        "received_quantity": 0, "unit_cost_lkr": item.unit_cost_lkr,
    } for item in body.items]
    order = {
        "_id": order_id, "business_id": user["business_id"],
        "order_number": f"PO-{now:%Y%m%d}-{order_id[:8].upper()}",
        "po_number": f"PO-{now:%Y%m%d}-{order_id[:8].upper()}",
        "supplier_id": str(supplier["_id"]), "supplier_name": supplier["name"],
        "items": items, "total_lkr": round(sum(item["quantity"] * item["unit_cost_lkr"] for item in items), 2),
        "status": "ordered", "expected_date": body.expected_date.isoformat() if body.expected_date else None,
        "notes": body.notes.strip(), "created_at": now, "updated_at": now, "received_at": None,
        "created_by": user["_id"],
    }
    client = get_client()
    if client is None:
        raise HTTPException(status_code=503, detail="MongoDB is not configured.")
    try:
        with client.start_session() as session:
            with session.start_transaction():
                db.purchase_orders.insert_one(order, session=session)
                event_id = create_audit_event(
                    db, user["business_id"], "purchase_order_created", order_id,
                    {"order_number": order["order_number"], "supplier_id": supplier["_id"], "item_count": len(items), "total_lkr": order["total_lkr"]},
                    user["_id"], session=session,
                )
    except Exception as exc:
        raise HTTPException(status_code=503, detail="Purchase order could not be saved. Check the database connection and retry.") from exc
    background_tasks.add_task(submit_event, event_id)
    return as_purchase_order(order)


@router.post("/{order_id}/receive", response_model=PurchaseOrderOut)
def receive_purchase_order(
    order_id: str,
    body: PurchaseOrderReceive,
    background_tasks: BackgroundTasks,
    user: dict = Depends(require_roles("owner", "manager")),
) -> PurchaseOrderOut:
    db = get_database()
    client = get_client()
    if client is None:
        raise HTTPException(status_code=503, detail="MongoDB is not configured.")
    now = datetime.now(timezone.utc)
    try:
        with client.start_session() as session:
            with session.start_transaction():
                order = db.purchase_orders.find_one(
                    {"_id": {"$in": id_values(order_id)}, **business_scope(user["business_id"])}, session=session,
                )
                if not order:
                    raise HTTPException(status_code=404, detail="Purchase order not found.")
                order = normalize_order(order)
                if order["status"] == "received":
                    raise HTTPException(status_code=409, detail="This purchase order has already been fully received.")
                received = {item.product_id: item.quantity_received for item in body.items}
                order_items = order["items"]
                by_id = {item["product_id"]: item for item in order_items}
                if any(product_id not in by_id for product_id in received):
                    raise HTTPException(status_code=422, detail="Receipt contains a product that is not on this order.")
                for product_id, quantity in received.items():
                    ordered_item = by_id[product_id]
                    remaining = ordered_item["quantity"] - ordered_item.get("received_quantity", 0)
                    if quantity > remaining:
                        raise HTTPException(status_code=422, detail=f"Received quantity exceeds the remaining order quantity for {ordered_item['product_name']}.")

                receipt_details = []
                for product_id, quantity in received.items():
                    product = db.products.find_one_and_update(
                        {"_id": product_id, "business_id": user["business_id"], "active": True},
                        {"$inc": {"quantity": quantity}, "$set": {"updated_at": now}},
                        return_document=True, session=session,
                    )
                    if not product:
                        raise HTTPException(status_code=409, detail="A product on this order is no longer active. Restore it before receiving stock.")
                    ordered_item = by_id[product_id]
                    ordered_item["received_quantity"] = ordered_item.get("received_quantity", 0) + quantity
                    db.stock_movements.insert_one({
                        "_id": str(uuid4()), "business_id": user["business_id"], "product_id": product_id,
                        "type": "purchase_receipt", "delta": quantity,
                        "reason": f"Received on {order['order_number']}", "purchase_order_id": order_id,
                        "actor_id": user["_id"], "created_at": now,
                    }, session=session)
                    receipt_details.append({"product_id": product_id, "quantity": quantity, "quantity_after": product["quantity"]})
                    if product["quantity"] <= product["minimum_quantity"]:
                        db.notifications.update_one(
                            {"business_id": user["business_id"], "product_id": product_id, "type": "low_stock", "read": False},
                            {"$setOnInsert": {"_id": str(uuid4()), "business_id": user["business_id"], "product_id": product_id, "type": "low_stock", "read": False, "created_at": now}, "$set": {"quantity": product["quantity"], "minimum_quantity": product["minimum_quantity"]}},
                            upsert=True, session=session,
                        )
                    else:
                        db.notifications.update_many(
                            {"business_id": user["business_id"], "product_id": product_id, "type": "low_stock", "read": False},
                            {"$set": {"read": True, "resolved_at": now}}, session=session,
                        )
                complete = all(item.get("received_quantity", 0) >= item["quantity"] for item in order_items)
                updated = db.purchase_orders.find_one_and_update(
                    {"_id": {"$in": id_values(order_id)}, **business_scope(user["business_id"]), "updated_at": order["updated_at"]},
                    {"$set": {
                        "items": order_items,
                        "status": "received" if complete else "partially_received",
                        "updated_at": now,
                        "received_at": now if complete else None,
                    }},
                    return_document=True, session=session,
                )
                if not updated:
                    raise HTTPException(status_code=409, detail="This order changed during receipt. Refresh and try again.")
                event_id = create_audit_event(
                    db, user["business_id"], "purchase_order_received", order_id,
                    {"order_number": order["order_number"], "items": receipt_details, "complete": complete},
                    user["_id"], session=session,
                )
    except HTTPException:
        raise
    except Exception as exc:
        raise HTTPException(status_code=503, detail="Purchase order receipt could not be saved. Check the database connection and retry.") from exc
    background_tasks.add_task(submit_event, event_id)
    return as_purchase_order(updated)

