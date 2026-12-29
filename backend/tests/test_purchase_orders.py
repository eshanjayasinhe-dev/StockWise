from datetime import datetime, timezone

import pytest
from pydantic import ValidationError

from app.modules.purchase_orders.schemas import PurchaseOrderCreate, PurchaseOrderReceive
from app.modules.purchase_orders.routes import as_purchase_order


def test_purchase_order_rejects_duplicate_product_lines():
    with pytest.raises(ValidationError, match="Each product can only appear once"):
        PurchaseOrderCreate.model_validate({
            "supplier_id": "supplier-1",
            "items": [
                {"product_id": "product-1", "quantity": 2, "unit_cost_lkr": 10},
                {"product_id": "product-1", "quantity": 3, "unit_cost_lkr": 10},
            ],
        })


def test_receipt_rejects_duplicate_product_lines():
    with pytest.raises(ValidationError, match="Each product can only appear once"):
        PurchaseOrderReceive.model_validate({
            "items": [
                {"product_id": "product-1", "quantity_received": 1},
                {"product_id": "product-1", "quantity_received": 1},
            ],
        })


def test_legacy_purchase_order_fields_are_readable():
    order = as_purchase_order({
        "_id": "legacy-order-1",
        "po_number": "PO-2046",
        "supplier_id": "legacy-supplier-1",
        "supplier_name": "Example supplier",
        "items": [{
            "product_id": "legacy-product-1", "product_name": "Example product", "sku": "EX-1",
            "ordered_quantity": 4, "received_quantity": 1, "unit_cost": 25,
        }],
        "total_cost": 100,
        "status": "Pending",
        "expected_date": datetime(2026, 3, 1, tzinfo=timezone.utc),
        "created_at": datetime(2026, 2, 20, tzinfo=timezone.utc),
        "updated_at": datetime(2026, 2, 20, tzinfo=timezone.utc),
    })

    assert order.order_number == "PO-2046"
    assert order.status == "ordered"
    assert order.items[0].quantity == 4
    assert order.items[0].unit_cost_lkr == 25
    assert str(order.expected_date) == "2026-03-01"

