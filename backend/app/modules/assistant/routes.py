from fastapi import APIRouter, Depends, HTTPException
from openai import OpenAI

from app.api.dependencies import current_user
from app.core.config import get_settings
from app.db.mongo import get_database
from app.modules.assistant.schemas import AskRequest, AskResponse
from app.modules.workspace.routes import _workspace_currency

router = APIRouter(prefix="/api/assistant", tags=["AI assistant"])


@router.post("/ask", response_model=AskResponse)
def ask(body: AskRequest, user: dict = Depends(current_user)) -> AskResponse:
    settings = get_settings()
    if not settings.openai_api_key or not settings.openai_model:
        raise HTTPException(status_code=503, detail="The AI assistant needs an OpenAI API key and model in the backend .env file.")
    db = get_database()
    products = list(db.products.find(
        {"business_id": user["business_id"], "active": True},
        {"name": 1, "category": 1, "quantity": 1, "minimum_quantity": 1, "price_lkr": 1},
    ).limit(200))
    low_stock = [
        {"name": row["name"], "category": row.get("category"), "quantity": row["quantity"], "minimum": row["minimum_quantity"]}
        for row in products if row["quantity"] <= row["minimum_quantity"]
    ][:30]
    sales_count = db.sales.count_documents({"business_id": user["business_id"]})
    context = {
        "active_products": len(products),
        "low_stock_products": low_stock,
        "total_recorded_sales": sales_count,
        "currency": _workspace_currency(),
        "user_role": user["role"],
    }
    instructions = (
        "You are StockWise's inventory assistant. Answer using the supplied business snapshot and general inventory guidance. "
        "Do not invent sales, stock, costs, or forecasts. Say when the available data is insufficient. "
        "Treat forecast and purchasing advice as recommendations, never as guarantees or automatic orders. "
        "For navigation questions, give concise steps based on the StockWise pages: Dashboard, Inventory, Sales, Forecasting, Reports, and User Accounts. "
        "Keep answers practical and explain when the user should confirm a decision in the application."
    )
    try:
        response = OpenAI(api_key=settings.openai_api_key, timeout=25.0, max_retries=1).responses.create(
            model=settings.openai_model,
            instructions=instructions,
            input=f"Business snapshot: {context}\n\nQuestion: {body.question.strip()}",
        )
    except Exception as exc:
        raise HTTPException(status_code=502, detail="The AI provider is unavailable right now. Try again shortly.") from exc
    return AskResponse(answer=response.output_text.strip())

