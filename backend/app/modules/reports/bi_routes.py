import hmac
from datetime import datetime, timezone
from typing import Annotated

from fastapi import APIRouter, Header, HTTPException

from app.core.config import get_settings
from app.db.mongo import get_database

router = APIRouter(prefix="/api/bi", tags=["Power BI data"])


def validate_powerbi_key(key: Annotated[str | None, Header(alias="X-StockWise-Api-Key")] = None) -> None:
    expected = get_settings().powerbi_data_api_key
    if not expected:
        raise HTTPException(status_code=503, detail="Power BI data access is not configured.")
    if not key or not hmac.compare_digest(key, expected):
        raise HTTPException(status_code=401, detail="Invalid Power BI data credential.")


@router.get("/inventory")
def inventory_snapshot(key: Annotated[str | None, Header(alias="X-StockWise-Api-Key")] = None) -> list[dict]:
    validate_powerbi_key(key)
    rows = get_database().products.find(
        {"business_id": "default", "active": True},
        {"_id": 1, "name": 1, "sku": 1, "category": 1, "price_lkr": 1, "quantity": 1, "minimum_quantity": 1, "updated_at": 1},
    ).sort("name", 1).limit(10000)
    return [{
        "product_id": row["_id"], "name": row["name"], "sku": row["sku"],
        "category": row.get("category", "Uncategorised"), "price_lkr": row["price_lkr"],
        "quantity": row["quantity"], "minimum_quantity": row["minimum_quantity"],
        "low_stock": row["quantity"] <= row["minimum_quantity"],
        "updated_at": row.get("updated_at", datetime.now(timezone.utc)),
    } for row in rows]


@router.get("/sales")
def sales_history(key: Annotated[str | None, Header(alias="X-StockWise-Api-Key")] = None) -> list[dict]:
    validate_powerbi_key(key)
    rows = get_database().sales.find(
        {"business_id": "default"},
        {"_id": 1, "product_id": 1, "product_name": 1, "quantity": 1, "unit_price_lkr": 1, "total_lkr": 1, "sold_at": 1},
    ).sort("sold_at", 1).limit(100000)
    return [{"sale_id": row["_id"], **{key: value for key, value in row.items() if key != "_id"}} for row in rows]

