from datetime import date, datetime
from typing import Literal

from pydantic import BaseModel, Field, model_validator


class PurchaseOrderItemCreate(BaseModel):
    product_id: str = Field(min_length=1, max_length=100)
    quantity: int = Field(ge=1, le=100000)
    unit_cost_lkr: float = Field(ge=0, le=1000000000)


class PurchaseOrderCreate(BaseModel):
    supplier_id: str = Field(min_length=1, max_length=100)
    items: list[PurchaseOrderItemCreate] = Field(min_length=1, max_length=100)
    expected_date: date | None = None
    notes: str = Field(default="", max_length=1000)

    @model_validator(mode="after")
    def product_ids_are_unique(self):
        ids = [item.product_id for item in self.items]
        if len(ids) != len(set(ids)):
            raise ValueError("Each product can only appear once in a purchase order.")
        return self


class ReceiptItem(BaseModel):
    product_id: str = Field(min_length=1, max_length=100)
    quantity_received: int = Field(ge=1, le=100000)


class PurchaseOrderReceive(BaseModel):
    items: list[ReceiptItem] = Field(min_length=1, max_length=100)

    @model_validator(mode="after")
    def product_ids_are_unique(self):
        ids = [item.product_id for item in self.items]
        if len(ids) != len(set(ids)):
            raise ValueError("Each product can only appear once in a receipt.")
        return self


class PurchaseOrderItemOut(BaseModel):
    product_id: str
    product_name: str
    sku: str
    quantity: int
    received_quantity: int
    unit_cost_lkr: float


class PurchaseOrderOut(BaseModel):
    id: str
    order_number: str
    supplier_id: str
    supplier_name: str
    items: list[PurchaseOrderItemOut]
    total_lkr: float
    status: Literal["ordered", "partially_received", "received", "cancelled"]
    expected_date: date | None
    notes: str
    created_at: datetime
    updated_at: datetime
    received_at: datetime | None = None

