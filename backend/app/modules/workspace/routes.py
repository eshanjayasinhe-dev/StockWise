from datetime import datetime, timezone
from typing import Literal

import httpx
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel

from app.api.dependencies import current_user, require_roles
from app.db.mongo import get_database

router = APIRouter(tags=["workspace"])
Currency = Literal["LKR", "USD", "EUR", "GBP", "INR", "AUD", "CAD", "JPY", "SGD", "AED", "NZD", "CHF", "CNY", "MYR", "THB", "PHP", "IDR", "KRW", "HKD", "BDT", "PKR", "QAR", "SAR"]
_rates_cache: dict = {"loaded_at": 0.0, "data": None}


class CurrencyUpdate(BaseModel):
    currency: Currency


def _workspace_currency() -> str:
    document = get_database().workspace.find_one({"_id": "primary"}) or {}
    return document.get("currency", "LKR")


def latest_lkr_rates() -> dict:
    now = datetime.now(timezone.utc).timestamp()
    if _rates_cache["data"] is not None and now - _rates_cache["loaded_at"] < 6 * 60 * 60:
        return _rates_cache["data"]
    try:
        response = httpx.get("https://api.frankfurter.dev/v2/rates", params={"base": "LKR"}, timeout=8.0)
        response.raise_for_status()
        payload = response.json()
        if not isinstance(payload, list):
            raise ValueError("Unexpected exchange-rate response")
        rates = {"LKR": 1.0}
        rate_date = None
        for item in payload:
            if item.get("base") == "LKR" and isinstance(item.get("quote"), str):
                rates[item["quote"]] = float(item["rate"])
                rate_date = max(rate_date or item.get("date", ""), item.get("date", ""))
        if len(rates) == 1:
            raise ValueError("No LKR reference rates were returned")
        result = {"base": "LKR", "date": rate_date, "rates": rates, "source": "Frankfurter reference rates"}
        _rates_cache.update({"loaded_at": now, "data": result})
        return result
    except (httpx.HTTPError, ValueError, TypeError, KeyError) as exc:
        if _rates_cache["data"] is not None:
            return {**_rates_cache["data"], "stale": True}
        raise HTTPException(status_code=503, detail="Current exchange rates are temporarily unavailable. Try again shortly.") from exc


@router.get("/api/workspace")
def get_workspace(user: dict = Depends(current_user)) -> dict:
    return {"currency": _workspace_currency()}


@router.patch("/api/workspace/currency")
def update_workspace_currency(body: CurrencyUpdate, user: dict = Depends(require_roles("owner"))) -> dict:
    get_database().workspace.update_one(
        {"_id": "primary"},
        {"$set": {"currency": body.currency, "updated_at": datetime.now(timezone.utc)}},
        upsert=True,
    )
    return {"currency": body.currency}


@router.get("/api/currency/rates")
def get_currency_rates(user: dict = Depends(current_user)) -> dict:
    """Return current working-day reference rates with LKR as the source amount."""
    return latest_lkr_rates()
