from datetime import date, datetime, timedelta, timezone
from math import ceil
from uuid import uuid4

from fastapi import APIRouter, Depends, HTTPException

from app.api.dependencies import require_roles
from app.db.mongo import get_database
from app.modules.forecasting.schemas import ForecastRequest, ForecastResponse
from app.modules.forecasting.service import compare_forecasters

router = APIRouter(prefix="/api/forecasts", tags=["forecasting"])


@router.post("", response_model=ForecastResponse, status_code=201)
def generate_forecast(body: ForecastRequest, user: dict = Depends(require_roles("owner", "manager"))) -> ForecastResponse:
    db = get_database()
    product = db.products.find_one({"_id": body.product_id, "business_id": user["business_id"], "active": True})
    if not product:
        raise HTTPException(status_code=404, detail="Product not found.")
    rows = list(db.sales.find({"business_id": user["business_id"], "product_id": body.product_id}, {"sold_at": 1, "quantity": 1}))
    if not rows:
        raise HTTPException(status_code=422, detail="This product has no sales history to forecast.")
    daily = {}
    for row in rows:
        sold = row["sold_at"]
        day = sold.date() if isinstance(sold, datetime) else sold
        daily[day] = daily.get(day, 0) + row["quantity"]
    start = min(daily)
    end = max(daily)
    history_dates = [start + timedelta(days=i) for i in range((end - start).days + 1)]
    history_values = [float(daily.get(day, 0)) for day in history_dates]
    if len(history_values) < 35:
        raise HTTPException(status_code=422, detail="At least 35 days of dated sales history are needed to compare ARIMA, Prophet and LSTM.")
    try:
        selected, comparisons, predictions = compare_forecasters(history_values, body.horizon_days, start)
    except (ValueError, RuntimeError) as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    forecast_start = end + timedelta(days=1)
    forecast_points = [{"date": (forecast_start + timedelta(days=i)).isoformat(), "quantity": predictions[i]} for i in range(len(predictions))]
    recommendation = max(0, ceil(sum(predictions) - product["quantity"]))
    forecast_id = str(uuid4())
    document = {
        "_id": forecast_id, "business_id": user["business_id"], "product_id": body.product_id,
        "product_name": product["name"], "horizon_days": body.horizon_days, "selected_model": selected,
        "current_quantity": product["quantity"], "recommended_quantity": recommendation,
        "history": [{"date": day.isoformat(), "quantity": history_values[i]} for i, day in enumerate(history_dates)],
        "forecast": forecast_points, "comparisons": comparisons, "created_at": datetime.now(timezone.utc),
    }
    db.forecast_runs.insert_one(document)
    return ForecastResponse(**{key: value for key, value in document.items() if key not in {"_id", "business_id", "created_at"}}, id=forecast_id)


@router.get("")
def list_forecasts(user: dict = Depends(require_roles("owner", "manager"))) -> list[dict]:
    rows = get_database().forecast_runs.find({"business_id": user["business_id"]}, {"_id": 1, "product_id": 1, "product_name": 1, "horizon_days": 1, "selected_model": 1, "created_at": 1}).sort("created_at", -1).limit(50)
    return [{**row, "id": row.pop("_id")} for row in rows]

