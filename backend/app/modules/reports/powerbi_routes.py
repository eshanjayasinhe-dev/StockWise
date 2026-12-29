from fastapi import APIRouter, Depends, HTTPException

from app.api.dependencies import require_roles
from app.modules.reports.powerbi import powerbi_embed_info

router = APIRouter(prefix="/api/reports/powerbi", tags=["Power BI"])


@router.get("/embed")
def get_embed_info(user: dict = Depends(require_roles("owner", "manager"))) -> dict:
    try:
        return powerbi_embed_info()
    except RuntimeError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc
    except Exception as exc:
        raise HTTPException(status_code=502, detail="Power BI is temporarily unavailable.") from exc

