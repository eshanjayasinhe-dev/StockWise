from datetime import datetime

from pydantic import BaseModel, Field


class SaleCreate(BaseModel):
    product_id: str
    quantity: int = Field(gt=0, le=100000)
    sold_at: datetime | None = None


class SaleUpdate(BaseModel):
    quantity: int | None = Field(default=None, gt=0, le=100000)
    sold_at: datetime | None = None


class SaleOut(BaseModel):
    id: str
    product_id: str
    product_name: str
    quantity: int
    unit_price_lkr: float
    total_lkr: float
    sold_at: datetime

