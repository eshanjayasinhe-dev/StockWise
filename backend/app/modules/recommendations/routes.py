from datetime import datetime, timezone
from math import ceil
from uuid import uuid4

from fastapi import APIRouter, Depends, HTTPException

from app.api.dependencies import require_roles
from app.db.mongo import get_database

router = APIRouter(prefix="/api/recommendations", tags=["stock recommendations"])


@router.post("/{forecast_id}")
def create_recommendation(forecast_id: str, user: dict = Depends(require_roles("owner", "manager"))) -> dict:
    db = get_database()
    run = db.forecast_runs.find_one({"_id": forecast_id, "business_id": user["business_id"]})
    if not run:
        raise HTTPException(status_code=404, detail="Forecast not found.")
    product = db.products.find_one({"_id": run["product_id"], "business_id": user["business_id"], "active": True})
    if not product:
        raise HTTPException(status_code=404, detail="Product not found.")
    demand = round(sum(float(point["quantity"]) for point in run["forecast"]), 2)
    quantity = max(0, ceil(demand - product["quantity"]))
    recommendation = {
        "_id": str(uuid4()), "business_id": user["business_id"], "forecast_id": forecast_id,
        "product_id": product["_id"], "product_name": product["name"],
        "forecast_demand": demand, "current_quantity": product["quantity"],
        "recommended_quantity": quantity, "horizon_days": run["horizon_days"],
        "created_at": datetime.now(timezone.utc),
    }
    db.recommendations.insert_one(recommendation)
    return {key: value for key, value in recommendation.items() if key != "_id"} | {"id": recommendation["_id"]}


@router.get("")
def list_recommendations(user: dict = Depends(require_roles("owner", "manager"))) -> list[dict]:
    rows = get_database().recommendations.find({"business_id": user["business_id"]}).sort("created_at", -1).limit(100)
    return [{**row, "id": row.pop("_id")} for row in rows]

