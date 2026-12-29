from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException

from app.api.dependencies import require_roles
from app.db.mongo import get_database
from app.modules.audit.service import submit_event, verify_event

router = APIRouter(prefix="/api/audit", tags=["blockchain records"])


@router.get("")
def list_audit_events(user: dict = Depends(require_roles("owner", "manager"))) -> list[dict]:
    rows = get_database().audit_events.find(
        {"business_id": user["business_id"]},
        {"_id": 1, "event_type": 1, "reference_id": 1, "event_hash": 1, "created_at": 1, "blockchain_status": 1, "transaction_hash": 1, "block_number": 1},
    ).sort("created_at", -1).limit(200)
    return [{**row, "id": row.pop("_id")} for row in rows]


@router.post("/{event_id}/verify")
def verify(event_id: str, user: dict = Depends(require_roles("owner", "manager"))) -> dict:
    record = get_database().audit_events.find_one({"_id": event_id, "business_id": user["business_id"]})
    if not record:
        raise HTTPException(status_code=404, detail="Activity record not found.")
    try:
        return verify_event(event_id)
    except LookupError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc


@router.post("/{event_id}/retry", status_code=202)
def retry_submission(
    event_id: str,
    background_tasks: BackgroundTasks,
    user: dict = Depends(require_roles("owner", "manager")),
) -> dict:
    event = get_database().audit_events.find_one({"_id": event_id, "business_id": user["business_id"]})
    if not event:
        raise HTTPException(status_code=404, detail="Activity record not found.")
    if event.get("blockchain_status") == "confirmed":
        raise HTTPException(status_code=409, detail="This activity record is already confirmed on-chain.")
    get_database().audit_events.update_one({"_id": event_id}, {"$set": {"blockchain_status": "pending", "blockchain_note": None}})
    background_tasks.add_task(submit_event, event_id)
    return {"event_id": event_id, "blockchain_status": "pending"}

