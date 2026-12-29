"""Daily-revenue forecasting.

Model: linear trend + day-of-week effects (LinearRegression), plus an
optional residual learner — XGBoost if installed, else RandomForest when
there is enough data. Prophet is optional and not required; the linear /
seasonal model is the supported fallback and the default.

Evaluation is an honest time-based split: train on the earlier part, score
MAE/RMSE/MAPE on the later part, then refit on all data for the horizon
forecast. Confidence interval comes from residual standard deviation.
"""
from __future__ import annotations

import math
from datetime import date, timedelta
from typing import Any

import numpy as np
import pandas as pd
from sklearn.ensemble import RandomForestRegressor
from sklearn.linear_model import LinearRegression

try:  # optional dependency, graceful fallback
    from xgboost import XGBRegressor  # type: ignore

    HAS_XGBOOST = True
except Exception:  # pragma: no cover - depends on environment
    XGBRegressor = None  # type: ignore
    HAS_XGBOOST = False

try:  # optional, only reported as available; not used by default
    import prophet  # noqa: F401  # type: ignore

    HAS_PROPHET = True
except Exception:
    HAS_PROPHET = False

VERSION = "forecast-linear-seasonal-v1"
NOTE = ("Forecast is a statistical estimate from historical daily revenue, "
        "not a guarantee of future revenue. Interval is approximately "
        "95% based on residual standard deviation.")


def _frame(daily: list[dict[str, Any]]) -> pd.DataFrame:
    rows = []
    for row in daily or []:
        try:
            d = date.fromisoformat(str(row.get("date"))[:10])
            rev = float(row.get("revenue"))
        except (TypeError, ValueError):
            continue
        if math.isfinite(rev):
            rows.append({"date": d, "revenue": rev})
    if not rows:
        return pd.DataFrame(columns=["date", "revenue"])
    df = pd.DataFrame(rows).groupby("date", as_index=False)["revenue"].sum()
    return df.sort_values("date").reset_index(drop=True)


def _features(dates: list[date], start: date) -> np.ndarray:
    """[t, dow one-hot x6] — trend plus weekly seasonality."""
    out = []
    for d in dates:
        dow = [0.0] * 6
        if d.weekday() < 6:
            dow[d.weekday()] = 1.0
        out.append([float((d - start).days), *dow])
    return np.array(out, dtype=float)


class _Model:
    def __init__(self) -> None:
        self.linear = LinearRegression()
        self.residual_model: Any = None
        self.residual_kind = "none"
        self.start: date | None = None

    def fit(self, dates: list[date], y: np.ndarray) -> "_Model":
        self.start = dates[0]
        X = _features(dates, self.start)
        self.linear.fit(X, y)
        residuals = y - self.linear.predict(X)
        # Residual learner sees seasonality only (no t), so it cannot
        # distort trend extrapolation.
        if len(y) >= 30 and float(np.std(residuals)) > 0:
            try:
                if HAS_XGBOOST:
                    self.residual_model = XGBRegressor(
                        n_estimators=200, max_depth=3, learning_rate=0.05,
                        subsample=0.9, random_state=42)
                    self.residual_kind = "xgboost-residuals"
                else:
                    self.residual_model = RandomForestRegressor(
                        n_estimators=200, random_state=42, n_jobs=1)
                    self.residual_kind = "random-forest-residuals"
                self.residual_model.fit(X[:, 1:], residuals)
            except Exception:
                self.residual_model, self.residual_kind = None, "none"
        return self

    def predict(self, dates: list[date]) -> np.ndarray:
        assert self.start is not None
        X = _features(dates, self.start)
        pred = self.linear.predict(X)
        if self.residual_model is not None:
            pred = pred + self.residual_model.predict(X[:, 1:])
        return np.maximum(pred, 0.0)


def _metrics(y_true: np.ndarray, y_pred: np.ndarray) -> dict[str, float | None]:
    if len(y_true) == 0:
        return {"mae": None, "rmse": None, "mape": None}
    err = y_true - y_pred
    mae = float(np.mean(np.abs(err)))
    rmse = float(np.sqrt(np.mean(err ** 2)))
    mask = y_true != 0
    mape = float(np.mean(np.abs(err[mask] / y_true[mask])) * 100) if mask.any() else None
    return {"mae": round(mae, 2), "rmse": round(rmse, 2),
            "mape": None if mape is None else round(mape, 2)}


def forecast_revenue(daily: list[dict[str, Any]], horizon_days: int = 30) -> dict[str, Any]:
    df = _frame(daily)
    if len(df) < 3:
        raise ValueError("At least 3 daily revenue points are required to forecast.")
    dates: list[date] = list(df["date"])
    y = df["revenue"].to_numpy(dtype=float)

    # Time-based train/test split for honest metrics.
    if len(df) >= 10:
        n_test = max(3, int(round(len(df) * 0.2)))
        train_dates, test_dates = dates[:-n_test], dates[-n_test:]
        y_train, y_test = y[:-n_test], y[-n_test:]
        eval_model = _Model().fit(train_dates, y_train)
        test_pred = eval_model.predict(test_dates)
        metrics = _metrics(y_test, test_pred)
        residual_std = float(np.std(y_test - test_pred)) if n_test > 1 else 0.0
    else:
        metrics = {"mae": None, "rmse": None, "mape": None}
        residual_std = 0.0

    model = _Model().fit(dates, y)
    if residual_std == 0.0:
        in_sample = y - model.predict(dates)
        residual_std = float(np.std(in_sample)) if len(in_sample) > 1 else 0.0

    future_dates = [dates[-1] + timedelta(days=i + 1) for i in range(horizon_days)]
    preds = model.predict(future_dates)
    forecast = []
    for i, (d, p) in enumerate(zip(future_dates, preds)):
        # Interval widens slowly with horizon.
        half = 1.96 * residual_std * math.sqrt(1.0 + (i + 1) / max(len(df), 1))
        forecast.append({
            "date": d.isoformat(),
            "predicted": round(float(p), 2),
            "lower": round(max(0.0, float(p) - half), 2),
            "upper": round(float(p) + half, 2),
        })

    model_name = "linear-trend+weekly-seasonality"
    if model.residual_kind != "none":
        model_name += f"+{model.residual_kind}"
    return {
        "model": model_name,
        "version": VERSION,
        "metrics": metrics,
        "history": [{"date": d.isoformat(), "revenue": round(float(v), 2)}
                    for d, v in zip(dates, y)],
        "forecast": forecast,
        "note": NOTE + ("" if metrics["mae"] is not None else
                        " Too few points for a held-out test split, so metrics are null."),
    }
