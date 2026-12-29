from datetime import date, datetime, time, timedelta, timezone
from io import BytesIO

from fastapi import APIRouter, Depends, HTTPException, Query
from fastapi.responses import StreamingResponse
from openpyxl import Workbook
from reportlab.lib import colors
from reportlab.lib.pagesizes import letter, landscape
from reportlab.platypus import SimpleDocTemplate, Table, TableStyle

from app.api.dependencies import current_user, require_roles
from app.db.mongo import get_database
from app.modules.workspace.routes import _workspace_currency, latest_lkr_rates

router = APIRouter(prefix="/api/dashboard", tags=["dashboard"])


@router.get("")
def dashboard(tz_offset: int = Query(default=0, ge=-840, le=840), user: dict = Depends(current_user)) -> dict:
    offset = timedelta(minutes=tz_offset)
    db = get_database()
    scope = {"business_id": user["business_id"], "active": True}
    total_products = db.products.count_documents(scope)
    inventory = list(db.products.find(scope, {"quantity": 1, "minimum_quantity": 1, "price_lkr": 1}))
    low_stock = sum(1 for product in inventory if product["quantity"] <= product["minimum_quantity"])
    now = datetime.now(timezone.utc)
    sales_visible = user.get("role") in {"owner", "manager"}
    sales = []
    if sales_visible:
        month_start = (now + offset).replace(day=1, hour=0, minute=0, second=0, microsecond=0) - offset
        sales = list(db.sales.find({"business_id": user["business_id"], "sold_at": {"$gte": month_start}}))
    return {
        "total_products": total_products,
        "total_units": sum(product["quantity"] for product in inventory),
        "low_stock_products": low_stock,
        "sales_visible": sales_visible,
        "sales_count_month": len(sales) if sales_visible else None,
        "out_of_stock_products": sum(1 for product in inventory if product["quantity"] <= 0),
        "inventory_value_lkr": round(sum(p["quantity"] * p["price_lkr"] for p in inventory), 2),
        "sales_daily": daily_sales(db, user["business_id"], now, offset) if sales_visible else [],
        "sales_total_lkr_month": round(sum(sale["total_lkr"] for sale in sales), 2) if sales_visible else None,
        "recent_sales": [
            {"id": sale["_id"], "product_id": sale["product_id"], "product_name": sale["product_name"], "quantity": sale["quantity"],
             "total_lkr": sale["total_lkr"], "sold_at": sale["sold_at"]}
            for sale in (db.sales.find({"business_id": user["business_id"]}).sort("sold_at", -1).limit(5) if sales_visible else [])
        ],
    }


def daily_sales(db, business_id: str, now: datetime, offset: timedelta) -> list[dict]:
    """Sales totals for each of the last 14 UTC days, including empty days."""
    start = (now + offset).date() - timedelta(days=13)
    totals = {start + timedelta(days=i): 0.0 for i in range(14)}
    since = datetime.combine(start, time.min, tzinfo=timezone.utc) - offset
    for sale in db.sales.find({"business_id": business_id, "sold_at": {"$gte": since}}, {"sold_at": 1, "total_lkr": 1}):
        day = (sale["sold_at"] + offset).date()
        if day in totals:
            totals[day] += sale["total_lkr"]
    return [{"date": day.isoformat(), "total_lkr": round(total, 2)} for day, total in totals.items()]


reports_router = APIRouter(prefix="/api/reports", tags=["reports"])


@reports_router.get("/export")
def export_report(
    kind: str = Query(pattern="^(sales|inventory)$"),
    file_format: str = Query(alias="format", pattern="^(xlsx|pdf)$"),
    start_date: date | None = None,
    end_date: date | None = None,
    tz_offset: int = Query(default=0, ge=-840, le=840),
    user: dict = Depends(require_roles("owner", "manager")),
) -> StreamingResponse:
    if start_date and end_date and end_date < start_date:
        raise HTTPException(status_code=422, detail="End date must be on or after start date.")
    db = get_database()
    offset = timedelta(minutes=tz_offset)
    currency = _workspace_currency()
    rate = 1.0 if currency == "LKR" else latest_lkr_rates()["rates"].get(currency)
    if rate is None:
        raise HTTPException(status_code=503, detail=f"An exchange rate for {currency} is not available right now.")
    if kind == "sales":
        query: dict = {"business_id": user["business_id"]}
        if start_date:
            query.setdefault("sold_at", {})["$gte"] = datetime.combine(start_date, time.min, tzinfo=timezone.utc) - offset
        if end_date:
            query.setdefault("sold_at", {})["$lt"] = datetime.combine(end_date + timedelta(days=1), time.min, tzinfo=timezone.utc) - offset
        docs = list(db.sales.find(query).sort("sold_at", -1).limit(10000))
        rows = [["Date", "Product", "Quantity", f"Unit price ({currency})", f"Total ({currency})"]]
        rows.extend([[(doc["sold_at"] + offset).strftime("%Y-%m-%d %H:%M"), doc["product_name"], doc["quantity"], round(doc["unit_price_lkr"] * rate, 2), round(doc["total_lkr"] * rate, 2)] for doc in docs])
        title = "StockWise Sales Report"
    else:
        docs = list(db.products.find({"business_id": user["business_id"], "active": True}).sort("name", 1).limit(10000))
        rows = [["Product", "SKU", "Category", f"Price ({currency})", "Quantity", "Minimum quantity"]]
        rows.extend([[doc["name"], doc["sku"], doc.get("category", "Uncategorised"), round(doc["price_lkr"] * rate, 2), doc["quantity"], doc["minimum_quantity"]] for doc in docs])
        title = "StockWise Inventory Report"

    output = BytesIO()
    if file_format == "xlsx":
        workbook = Workbook()
        sheet = workbook.active
        sheet.title = kind.capitalize()
        for row in rows:
            sheet.append(row)
        sheet.freeze_panes = "A2"
        sheet.auto_filter.ref = sheet.dimensions
        for column_cells in sheet.columns:
            width = min(36, max(12, max(len(str(cell.value or "")) for cell in column_cells) + 2))
            sheet.column_dimensions[column_cells[0].column_letter].width = width
        workbook.save(output)
        media_type = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
        filename = f"stockwise-{kind}-report.xlsx"
    else:
        document = SimpleDocTemplate(output, pagesize=landscape(letter), title=title)
        table = Table(rows, repeatRows=1)
        table.setStyle(TableStyle([
            ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#17324D")),
            ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
            ("FONTNAME", (0, 0), (-1, 0), "Helvetica-Bold"),
            ("FONTSIZE", (0, 0), (-1, -1), 8),
            ("GRID", (0, 0), (-1, -1), 0.35, colors.HexColor("#E2E8F0")),
            ("ROWBACKGROUNDS", (0, 1), (-1, -1), [colors.white, colors.HexColor("#F4F7FA")]),
            ("TOPPADDING", (0, 0), (-1, -1), 7),
            ("BOTTOMPADDING", (0, 0), (-1, -1), 7),
        ]))
        document.build([table])
        media_type = "application/pdf"
        filename = f"stockwise-{kind}-report.pdf"
    output.seek(0)
    return StreamingResponse(output, media_type=media_type, headers={"Content-Disposition": f'attachment; filename="{filename}"'})

