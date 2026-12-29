from datetime import date

import pytest

from app.modules.forecasting.service import compare_forecasters


def test_insufficient_sales_history_is_rejected():
    with pytest.raises(ValueError, match="At least 35 days"):
        compare_forecasters([1.0] * 34, 7, date(2026, 1, 1))


def test_model_comparison_returns_measured_metrics_and_future_points():
    values = [float(12 + (day % 7) * 2 + (day // 20)) for day in range(70)]

    selected, results, forecast = compare_forecasters(values, 14, date(2026, 1, 1))

    assert selected in {"ARIMA", "Prophet", "LSTM"}
    assert len(forecast) == 14
    assert {row["model"] for row in results} == {"ARIMA", "Prophet", "LSTM"}
    for row in results:
        assert row["available"] is True
        assert row["mae"] >= 0
        assert row["rmse"] >= 0

