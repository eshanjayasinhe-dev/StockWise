"""Seed or remove the clearly labeled StockWise demo dataset."""

import argparse
from datetime import datetime, timedelta, timezone
from uuid import uuid4

from app.core.config import get_settings
from app.db.mongo import get_client, get_database

BATCH_ID = "stockwise-demo-delete-me-v1"
LABEL = "[DEMO DELETE ME]"


def seed() -> None:
    db = get_database()
    if db.products.count_documents({"demo_batch_id": BATCH_ID}):
        print("Demo data is already present; no records were added.")
        return

    now = datetime.now(timezone.utc)
    coffee_id = str(uuid4())
    products = [
        {"_id": coffee_id, "name": f"{LABEL} Coffee Beans", "sku": "DEMO-DEL-001", "category": LABEL, "price_lkr": 1950.0, "quantity": 22, "minimum_quantity": 6, "sale_history": True},
        {"_id": str(uuid4()), "name": f"{LABEL} Green Tea", "sku": "DEMO-DEL-002", "category": LABEL, "price_lkr": 1250.0, "quantity": 4, "minimum_quantity": 6, "sale_history": False},
        {"_id": str(uuid4()), "name": f"{LABEL} Ceramic Mug", "sku": "DEMO-DEL-003", "category": LABEL, "price_lkr": 850.0, "quantity": 18, "minimum_quantity": 5, "sale_history": False},
        {"_id": str(uuid4()), "name": f"{LABEL} Chocolate Bar", "sku": "DEMO-DEL-004", "category": LABEL, "price_lkr": 500.0, "quantity": 7, "minimum_quantity": 8, "sale_history": False},
    ]

    sales = []
    movements = []
    for product in products:
        history_count = 42 if product["sale_history"] else 0
        history_quantities = [1 + ((index * 7 + index // 4) % 4) for index in range(history_count)]
        product["quantity"] += sum(history_quantities)
        movements.append({
            "_id": str(uuid4()), "business_id": "default", "product_id": product["_id"],
            "type": "opening_balance", "delta": product["quantity"], "reason": f"{LABEL} demo opening balance",
            "actor_id": "demo-seed", "created_at": now, "demo_batch_id": BATCH_ID,
        })
        for index, quantity in enumerate(history_quantities):
            sold_at = now - timedelta(days=history_count - index, hours=12)
            total = round(product["price_lkr"] * quantity, 2)
            sale_id = str(uuid4())
            sales.append({
                "_id": sale_id, "business_id": "default", "product_id": product["_id"],
                "product_name": product["name"], "quantity": quantity,
                "unit_price_lkr": product["price_lkr"], "total_lkr": total,
                "sold_at": sold_at, "actor_id": "demo-seed",
                "transaction_code": f"DEMO-SALE-{index + 1:03d}", "demo_batch_id": BATCH_ID,
            })
            movements.append({
                "_id": str(uuid4()), "business_id": "default", "product_id": product["_id"],
                "type": "sale", "delta": -quantity, "reason": f"{LABEL} demo sale {sale_id}",
                "sale_id": sale_id, "actor_id": "demo-seed", "created_at": sold_at,
                "demo_batch_id": BATCH_ID,
            })
        product.update({
            "business_id": "default", "active": True, "created_at": now,
            "updated_at": now, "demo_batch_id": BATCH_ID,
        })

    category = {
        "_id": str(uuid4()), "business_id": "default", "name": LABEL,
        "name_key": LABEL.casefold(), "description": "Demo-only category. Remove with the demo data cleanup command.",
        "created_at": now, "updated_at": now, "demo_batch_id": BATCH_ID,
    }
    notifications = [
        {
            "_id": str(uuid4()), "business_id": "default", "product_id": product["_id"],
            "type": "low_stock", "quantity": product["quantity"],
            "minimum_quantity": product["minimum_quantity"], "read": False,
            "created_at": now, "demo_batch_id": BATCH_ID,
        }
        for product in products if product["quantity"] <= product["minimum_quantity"]
    ]

    client = get_client()
    if client is None:
        raise RuntimeError("MongoDB is not configured.")
    with client.start_session() as session:
        with session.start_transaction():
            db.categories.insert_one(category, session=session)
            db.products.insert_many(products, session=session)
            db.stock_movements.insert_many(movements, session=session)
            db.sales.insert_many(sales, session=session)
            if notifications:
                db.notifications.insert_many(notifications, session=session)
    print(f"Added {len(products)} products, {len(sales)} sample sales, and {len(notifications)} low-stock alerts.")
    print(f"Every record is labeled '{LABEL}' and tagged batch {BATCH_ID}.")


def cleanup() -> None:
    db = get_database()
    collections = ("sales", "stock_movements", "notifications", "audit_events", "recommendations", "products", "categories")
    removed = 0
    for name in collections:
        result = db[name].delete_many({"demo_batch_id": BATCH_ID})
        removed += result.deleted_count
    print(f"Removed {removed} records from the {BATCH_ID} demo batch.")


def main() -> None:
    parser = argparse.ArgumentParser(description="Seed or clean up StockWise demo data.")
    parser.add_argument("--cleanup", action="store_true", help="delete only records tagged with the StockWise demo batch ID")
    args = parser.parse_args()
    if get_settings().environment == "production":
        raise SystemExit("Refusing to modify a production database with the demo data script.")
    cleanup() if args.cleanup else seed()


if __name__ == "__main__":
    main()
