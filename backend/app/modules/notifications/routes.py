from fastapi import APIRouter, Depends

from app.api.dependencies import current_user
from app.db.mongo import get_database

router = APIRouter(prefix="/api/notifications", tags=["notifications"])


@router.get("")
def list_notifications(user: dict = Depends(current_user)) -> list[dict]:
    db = get_database()
    rows = list(db.notifications.find(
        {"business_id": user["business_id"]}, {"_id": 1, "product_id": 1, "type": 1, "quantity": 1,
        "minimum_quantity": 1, "read": 1, "created_at": 1}
    ).sort("created_at", -1).limit(100))
    product_ids = {row.get("product_id") for row in rows if row.get("product_id")}
    product_names = {
        product["_id"]: product["name"]
        for product in db.products.find({"_id": {"$in": list(product_ids)}}, {"_id": 1, "name": 1})
    } if product_ids else {}
    result = []
    for row in rows:
        row["product_name"] = product_names.get(row.get("product_id"), "Product")
        row["id"] = row.pop("_id")
        result.append(row)
    return result


@router.post("/{notification_id}/read", status_code=204)
def mark_read(notification_id: str, user: dict = Depends(current_user)) -> None:
    get_database().notifications.update_one(
        {"_id": notification_id, "business_id": user["business_id"]}, {"$set": {"read": True}}
    )


@router.delete("", status_code=204)
def clear_notifications(user: dict = Depends(current_user)) -> None:
    get_database().notifications.delete_many({"business_id": user["business_id"]})

