from datetime import datetime, timezone
from uuid import uuid4

from fastapi import APIRouter, Depends, HTTPException
from pymongo.errors import DuplicateKeyError
from bson import ObjectId

from app.api.dependencies import require_roles
from app.db.mongo import get_database
from app.modules.suppliers.schemas import SupplierCreate, SupplierOut, SupplierUpdate, normalize_sri_lankan_phone

router = APIRouter(prefix="/api/suppliers", tags=["suppliers"])


def as_supplier(doc: dict) -> SupplierOut:
    return SupplierOut(
        id=str(doc["_id"]), name=doc["name"], contact_name=doc.get("contact_name", ""),
        email=doc.get("email") or doc.get("contact_email") or None,
        phone=normalize_sri_lankan_phone(doc.get("phone") or doc.get("contact_phone", "")), lead_time_days=doc.get("lead_time_days", 7),
        address=doc.get("address", ""), notes=doc.get("notes", ""), active=doc.get("active", True),
        created_at=doc["created_at"],
    )


def supplier_scope(business_id: str) -> dict:
    if business_id == "default":
        return {"$or": [{"business_id": business_id}, {"business_id": {"$exists": False}}]}
    return {"business_id": business_id}


def id_values(supplier_id: str) -> list:
    values = [supplier_id]
    if ObjectId.is_valid(supplier_id):
        values.append(ObjectId(supplier_id))
    return values


@router.get("", response_model=list[SupplierOut])
def list_suppliers(user: dict = Depends(require_roles("owner", "manager"))) -> list[SupplierOut]:
    rows = get_database().suppliers.find(supplier_scope(user["business_id"])).sort("name", 1).limit(500)
    return [as_supplier(row) for row in rows]


@router.post("", response_model=SupplierOut, status_code=201)
def create_supplier(body: SupplierCreate, user: dict = Depends(require_roles("owner", "manager"))) -> SupplierOut:
    name = body.name.strip()
    db = get_database()
    existing_names = {
        str(doc.get("name_key") or doc.get("name", "")).casefold()
        for doc in db.suppliers.find(supplier_scope(user["business_id"]), {"name": 1, "name_key": 1})
    }
    if name.casefold() in existing_names:
        raise HTTPException(status_code=409, detail="A supplier with that name already exists.")
    doc = {
        "_id": str(uuid4()), "business_id": user["business_id"], "name": name,
        "name_key": name.casefold(), "contact_name": body.contact_name.strip(),
        "email": str(body.email).lower() if body.email else None, "phone": body.phone.strip(),
        "lead_time_days": body.lead_time_days, "address": body.address.strip(), "notes": body.notes.strip(),
        "active": True, "created_at": datetime.now(timezone.utc), "updated_at": datetime.now(timezone.utc),
    }
    try:
        db.suppliers.insert_one(doc)
    except DuplicateKeyError as exc:
        raise HTTPException(status_code=409, detail="A supplier with that name already exists.") from exc
    return as_supplier(doc)


@router.patch("/{supplier_id}", response_model=SupplierOut)
def update_supplier(
    supplier_id: str,
    body: SupplierUpdate,
    user: dict = Depends(require_roles("owner", "manager")),
) -> SupplierOut:
    changes = body.model_dump(exclude_unset=True)
    if not changes:
        raise HTTPException(status_code=400, detail="Provide a supplier field to update.")
    if "name" in changes and changes["name"] is not None:
        changes["name"] = changes["name"].strip()
        changes["name_key"] = changes["name"].casefold()
    if "email" in changes:
        changes["email"] = str(changes["email"]).lower() if changes["email"] else None
    for field in ("contact_name", "phone", "address", "notes"):
        if field in changes and changes[field] is not None:
            changes[field] = changes[field].strip()
    changes["updated_at"] = datetime.now(timezone.utc)
    try:
        doc = get_database().suppliers.find_one_and_update(
            {"_id": {"$in": id_values(supplier_id)}, **supplier_scope(user["business_id"])},
            {"$set": changes}, return_document=True,
        )
    except DuplicateKeyError as exc:
        raise HTTPException(status_code=409, detail="A supplier with that name already exists.") from exc
    if not doc:
        raise HTTPException(status_code=404, detail="Supplier not found.")
    return as_supplier(doc)

