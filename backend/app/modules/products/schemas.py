from datetime import datetime

from pydantic import BaseModel, Field


class ProductCreate(BaseModel):
    name: str = Field(min_length=2, max_length=120)
    sku: str = Field(min_length=1, max_length=64, pattern=r"^[A-Za-z0-9._-]+$")
    category: str = Field(default="Uncategorised", min_length=2, max_length=80)
    price_lkr: float = Field(ge=0)
    quantity: int = Field(ge=0)
    minimum_quantity: int = Field(ge=0)


class ProductUpdate(BaseModel):
    name: str | None = Field(default=None, min_length=2, max_length=120)
    sku: str | None = Field(default=None, min_length=1, max_length=64, pattern=r"^[A-Za-z0-9._-]+$")
    category: str | None = Field(default=None, min_length=2, max_length=80)
    price_lkr: float | None = Field(default=None, ge=0)
    minimum_quantity: int | None = Field(default=None, ge=0)


class ProductOut(BaseModel):
    id: str
    name: str
    sku: str
    category: str
    price_lkr: float
    quantity: int
    minimum_quantity: int
    created_at: datetime

