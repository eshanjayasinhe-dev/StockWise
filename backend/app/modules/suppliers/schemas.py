from datetime import datetime
import re

from pydantic import BaseModel, EmailStr, Field, field_validator


def normalize_sri_lankan_phone(value: str | None) -> str:
    if not value or not value.strip():
        return ""
    digits = re.sub(r"\D", "", value)
    if digits.startswith("0094"):
        digits = digits[4:]
    elif digits.startswith("94"):
        digits = digits[2:]
    if digits.startswith("0"):
        digits = digits[1:]
    if len(digits) != 9 or not digits.startswith(tuple("123456789")):
        raise ValueError("Enter a Sri Lankan phone number, such as 077 123 4567 or +94 77 123 4567.")
    return f"+94 {digits[:2]} {digits[2:5]} {digits[5:]}"


class SupplierCreate(BaseModel):
    name: str = Field(min_length=2, max_length=120)
    contact_name: str = Field(default="", max_length=120)
    email: EmailStr | None = None
    phone: str = Field(default="", max_length=60)
    lead_time_days: int = Field(default=7, ge=0, le=365)
    address: str = Field(default="", max_length=500)
    notes: str = Field(default="", max_length=1000)

    @field_validator("phone")
    @classmethod
    def local_phone(cls, value: str) -> str:
        return normalize_sri_lankan_phone(value)


class SupplierUpdate(BaseModel):
    name: str | None = Field(default=None, min_length=2, max_length=120)
    contact_name: str | None = Field(default=None, max_length=120)
    email: EmailStr | None = None
    phone: str | None = Field(default=None, max_length=60)
    lead_time_days: int | None = Field(default=None, ge=0, le=365)
    address: str | None = Field(default=None, max_length=500)
    notes: str | None = Field(default=None, max_length=1000)
    active: bool | None = None

    @field_validator("phone")
    @classmethod
    def local_phone(cls, value: str | None) -> str | None:
        return normalize_sri_lankan_phone(value) if value is not None else None


class SupplierOut(BaseModel):
    id: str
    name: str
    contact_name: str
    email: EmailStr | None
    phone: str
    lead_time_days: int
    address: str
    notes: str
    active: bool
    created_at: datetime

