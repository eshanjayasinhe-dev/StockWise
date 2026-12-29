from datetime import date

from pydantic import BaseModel, Field


class ForecastRequest(BaseModel):
    product_id: str
    horizon_days: int = Field(default=30, ge=7, le=90)


class ForecastPoint(BaseModel):
    date: date
    quantity: float


class ModelResult(BaseModel):
    model: str
    mae: float | None = None
    rmse: float | None = None
    available: bool = True
    message: str | None = None


class ForecastResponse(BaseModel):
    id: str
    product_id: str
    product_name: str
    horizon_days: int
    current_quantity: int
    selected_model: str | None
    recommended_quantity: int
    history: list[ForecastPoint]
    forecast: list[ForecastPoint]
    comparisons: list[ModelResult]

