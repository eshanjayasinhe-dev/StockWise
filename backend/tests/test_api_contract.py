from app.main import app


def test_required_route_groups_are_registered():
    paths = set(app.openapi()["paths"])

    assert "/api/auth/login" in paths
    assert "/api/products" in paths
    assert "/api/inventory/{product_id}/adjust" in paths
    assert "/api/sales" in paths
    assert "/api/forecasts" in paths
    assert "/api/reports/export" in paths
    assert "/api/assistant/ask" in paths
    assert "/api/audit" in paths
    assert "/api/suppliers" in paths
    assert "/api/purchase-orders" in paths
    assert "/api/purchase-orders/{order_id}/receive" in paths

