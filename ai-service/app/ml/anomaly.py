"""Revenue anomaly detection: IsolationForest, z-score fallback for
short series. Each anomaly carries a human-readable reason computed from
the series itself."""
from __future__ import annotations

import math
from typing import Any

import numpy as np
from sklearn.ensemble import IsolationForest

VERSION = "anomaly-isolation-forest-v1"
NOTE = ("Anomalies are statistical outliers in daily revenue, not proof of "
        "an error or fraud; check the underlying orders for those dates.")


def detect_anomalies(daily: list[dict[str, Any]]) -> dict[str, Any]:
    rows = []
    for row in daily or []:
        try:
            rev = float(row.get("revenue"))
        except (TypeError, ValueError):
            continue
        if row.get("date") and math.isfinite(rev):
            rows.append({"date": str(row["date"])[:10], "revenue": rev})
    rows.sort(key=lambda r: r["date"])
    if len(rows) < 3:
        return {"model": "none", "version": VERSION, "anomalies": [],
                "note": NOTE + " At least 3 daily points are needed."}

    values = np.array([r["revenue"] for r in rows], dtype=float)
    median = float(np.median(values))
    mean, std = float(np.mean(values)), float(np.std(values))

    flagged: list[tuple[int, float]] = []  # (index, score; higher = more anomalous)
    if len(rows) >= 10 and std > 0:
        model_name = "isolation-forest"
        clf = IsolationForest(contamination=0.1, random_state=42)
        X = values.reshape(-1, 1)
        preds = clf.fit_predict(X)
        scores = -clf.decision_function(X)
        flagged = [(i, float(scores[i])) for i in range(len(rows)) if preds[i] == -1]
    else:
        model_name = "z-score"
        if std > 0:
            flagged = [(i, abs(float(values[i] - mean)) / std)
                       for i in range(len(rows))
                       if abs(float(values[i] - mean)) / std >= 2.0]

    anomalies = []
    for i, score in sorted(flagged, key=lambda t: rows[t[0]]["date"]):
        rev = float(values[i])
        if median:
            diff_pct = (rev - median) / abs(median) * 100
            direction = "above" if diff_pct >= 0 else "below"
            reason = (f"Revenue {rev:,.2f} is {abs(diff_pct):.1f}% {direction} "
                      f"the series median {median:,.2f}.")
        else:
            reason = f"Revenue {rev:,.2f} deviates from the series median {median:,.2f}."
        anomalies.append({"date": rows[i]["date"], "revenue": round(rev, 2),
                          "score": round(score, 4), "reason": reason})
    return {"model": model_name, "version": VERSION,
            "anomalies": anomalies, "note": NOTE}
