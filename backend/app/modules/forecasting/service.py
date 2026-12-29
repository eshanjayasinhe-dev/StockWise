from __future__ import annotations

from datetime import date, timedelta

import numpy as np
import pandas as pd
from sklearn.metrics import mean_absolute_error, mean_squared_error
from statsmodels.tsa.arima.model import ARIMA


def _arima(train: np.ndarray, steps: int) -> np.ndarray:
    fitted = ARIMA(train, order=(1, 1, 1)).fit()
    return np.asarray(fitted.forecast(steps=steps), dtype=float)


def _prophet(train: np.ndarray, steps: int, start: date) -> np.ndarray:
    from prophet import Prophet

    frame = pd.DataFrame({
        "ds": pd.date_range(start=start, periods=len(train), freq="D"),
        "y": train,
    })
    model = Prophet(daily_seasonality=False, weekly_seasonality=True, yearly_seasonality=len(train) >= 365)
    model.fit(frame)
    future = model.make_future_dataframe(periods=steps, freq="D", include_history=False)
    return np.asarray(model.predict(future)["yhat"], dtype=float)


def _lstm(train: np.ndarray, steps: int) -> np.ndarray:
    from sklearn.preprocessing import MinMaxScaler
    from tensorflow.keras import Sequential
    from tensorflow.keras.layers import Dense, Input, LSTM

    import tensorflow as tf

    tf.keras.utils.set_random_seed(42)
    sequence = min(7, max(3, len(train) // 8))
    scaler = MinMaxScaler()
    scaled = scaler.fit_transform(train.reshape(-1, 1)).ravel()
    x = np.asarray([scaled[i - sequence:i] for i in range(sequence, len(scaled))], dtype=np.float32)
    y = np.asarray([scaled[i] for i in range(sequence, len(scaled))], dtype=np.float32)
    model = Sequential([Input(shape=(sequence, 1)), LSTM(16), Dense(1)])
    model.compile(optimizer="adam", loss="mse")
    model.fit(x.reshape((-1, sequence, 1)), y, epochs=18, batch_size=8, verbose=0, shuffle=False)
    window = list(scaled[-sequence:])
    predictions: list[float] = []
    for _ in range(steps):
        pred = float(model.predict(np.asarray(window[-sequence:]).reshape((1, sequence, 1)), verbose=0)[0, 0])
        predictions.append(pred)
        window.append(pred)
    return scaler.inverse_transform(np.asarray(predictions).reshape(-1, 1)).ravel()


def _safe_metric(actual: np.ndarray, predicted: np.ndarray) -> tuple[float, float]:
    predicted = np.maximum(0, predicted)
    return float(mean_absolute_error(actual, predicted)), float(np.sqrt(mean_squared_error(actual, predicted)))


def compare_forecasters(values: list[float], horizon: int, start: date) -> tuple[str | None, list[dict], list[float]]:
    series = np.asarray(values, dtype=float)
    if len(series) < 35:
        raise ValueError("At least 35 days of sales history are needed to compare the forecasting models.")

    holdout = max(7, min(30, int(np.ceil(len(series) * 0.2))))
    train, actual = series[:-holdout], series[-holdout:]
    models = [("ARIMA", _arima), ("Prophet", _prophet), ("LSTM", _lstm)]
    results: list[dict] = []
    forecasts: dict[str, list[float]] = {}
    for name, model_fn in models:
        try:
            if name == "Prophet":
                test_prediction = model_fn(train, holdout, start)
                full_prediction = model_fn(series, horizon, start)
            elif name == "LSTM":
                test_prediction = model_fn(train, holdout)
                full_prediction = model_fn(series, horizon)
            else:
                test_prediction = model_fn(train, holdout)
                full_prediction = model_fn(series, horizon)
            mae, rmse = _safe_metric(actual, test_prediction[:len(actual)])
            forecasts[name] = np.maximum(0, full_prediction).round(2).tolist()
            results.append({"model": name, "mae": round(mae, 3), "rmse": round(rmse, 3), "available": True})
        except Exception as exc:
            results.append({"model": name, "available": False, "message": str(exc)[:240]})

    evaluated = [item for item in results if item.get("available") and item.get("mae") is not None]
    if not evaluated:
        raise RuntimeError("None of the forecasting models could complete. Check the ML dependencies and sales history.")
    winner = min(evaluated, key=lambda item: item["mae"])
    return winner["model"], results, forecasts[winner["model"]]

