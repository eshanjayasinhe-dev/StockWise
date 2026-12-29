from pydantic import BaseModel, EmailStr, Field, field_validator

from app.core.security import validate_password_strength


class UserCreate(BaseModel):
    name: str = Field(min_length=2, max_length=100)
    email: EmailStr
    password: str = Field(min_length=10, max_length=128)
    role: str = Field(default="employee", pattern="^(employee|manager)$")

    _validate_password = field_validator("password")(validate_password_strength)


class UserUpdate(BaseModel):
    name: str | None = Field(default=None, min_length=2, max_length=100)
    role: str | None = Field(default=None, pattern="^(employee|manager)$")
    active: bool | None = None


class ManagedUser(BaseModel):
    id: str
    name: str
    email: EmailStr
    role: str
    active: bool

