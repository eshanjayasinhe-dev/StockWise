from functools import lru_cache

from pymongo import MongoClient
from pymongo.database import Database

from app.core.config import get_settings


@lru_cache
def get_client() -> MongoClient | None:
    settings = get_settings()
    if not settings.mongodb_uri:
        return None
    return MongoClient(settings.mongodb_uri, serverSelectionTimeoutMS=2500, tz_aware=True)


def get_database() -> Database:
    client = get_client()
    if client is None:
        raise RuntimeError("MongoDB is not configured. Set MONGODB_URI in the root .env file.")
    return client[get_settings().mongodb_database]


def ensure_indexes() -> None:
    db = get_database()
    db.users.create_index([("email", 1)], unique=True)
    db.products.create_index([("sku", 1)], unique=True)
    db.products.create_index([("name", 1)])
    db.categories.create_index(
        [("business_id", 1), ("name_key", 1)], unique=True,
        partialFilterExpression={"business_id": {"$type": "string"}, "name_key": {"$type": "string"}},
    )
    db.suppliers.create_index(
        [("business_id", 1), ("name_key", 1)], unique=True,
        partialFilterExpression={"business_id": {"$type": "string"}, "name_key": {"$type": "string"}},
    )
    db.purchase_orders.create_index([("business_id", 1), ("created_at", -1)])
    db.sales.create_index([("sold_at", -1)])
    db.stock_movements.create_index([("product_id", 1), ("created_at", -1)])
    db.notifications.create_index([("read", 1), ("created_at", -1)])

