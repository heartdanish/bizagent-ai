"""Per-product demand prediction.

Transparent trend projection: unitsSold in the snapshot period is treated
as the demand base for an equivalent horizon, adjusted by trendPct when
supplied. This is an estimate for reorder planning, not a guarantee.
"""
from __future__ import annotations

import math
from typing import Any

from ..guard import clean_label
from ..tools.analytics import num, round2

VERSION = "demand-trend-v1"
NOTE = ("Demand is projected from unitsSold and trendPct in the snapshot; "
        "unitsSold is treated as demand over an equivalent period. "
        "Estimates for reorder planning, not guaranteed sales.")


def predict_demand(products: list[dict[str, Any]], horizon_days: int = 30) -> dict[str, Any]:
    predictions = []
    for row in products or []:
        if not isinstance(row, dict):
            continue
        units_sold = num(row.get("unitsSold"), 0.0) or 0.0
        stock = num(row.get("stock"), 0.0) or 0.0
        trend_pct = num(row.get("trendPct"), 0.0) or 0.0
        predicted = max(0.0, units_sold * (1.0 + trend_pct / 100.0))
        reorder = max(0, math.ceil(predicted - stock))
        daily_rate = predicted / horizon_days if horizon_days else 0.0
        days_of_cover = round(stock / daily_rate, 1) if daily_rate > 0 else None
        predictions.append({
            "sku": clean_label(row.get("sku") or row.get("id") or ""),
            "name": clean_label(row.get("name") or row.get("sku") or "Product"),
            "unitsSold": round2(units_sold),
            "currentStock": round2(stock),
            "trendPct": round2(trend_pct),
            "horizonDays": horizon_days,
            "predictedDemand": round(predicted, 2),
            "reorderQty": reorder,
            "daysOfCover": days_of_cover,
        })
    predictions.sort(key=lambda r: -r["reorderQty"])
    return {"model": "trend-projection", "version": VERSION,
            "predictions": predictions, "demand": predictions, "note": NOTE}
