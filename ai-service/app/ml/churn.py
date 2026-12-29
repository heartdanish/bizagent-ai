"""Customer churn classification from RFM-like features.

If real churn labels are supplied they are used. If labels are absent, a
proxy label is derived from a recency threshold and the response says so
explicitly (labelSource + note); metrics then describe fit to the proxy,
not to true churn. Predictions are risk estimates, not certainties.
"""
from __future__ import annotations

import math
from typing import Any

import numpy as np
from sklearn.ensemble import RandomForestClassifier
from sklearn.metrics import f1_score, precision_score, recall_score, roc_auc_score
from sklearn.model_selection import train_test_split

try:  # optional dependency, graceful fallback
    from xgboost import XGBClassifier  # type: ignore

    HAS_XGBOOST = True
except Exception:  # pragma: no cover
    XGBClassifier = None  # type: ignore
    HAS_XGBOOST = False

VERSION = "churn-rf-v1"
PROXY_RECENCY_DAYS = 90
_FEATURE_ALIASES = {
    "recencyDays": ("recencyDays", "recency", "daysSinceLastOrder"),
    "frequency": ("frequency", "orderCount", "orders", "totalOrders"),
    "monetary": ("monetary", "totalSpent", "lifetimeValue", "revenue"),
    "avgOrderValue": ("avgOrderValue", "aov"),
    "tenureDays": ("tenureDays", "tenure"),
    "returnRate": ("returnRate",),
}
_LABEL_KEYS = ("churned", "churn", "label", "isChurned")


def _get(row: dict, aliases: tuple[str, ...]) -> float | None:
    for key in aliases:
        if row.get(key) is not None:
            try:
                v = float(row[key])
                return v if math.isfinite(v) else None
            except (TypeError, ValueError):
                return None
    return None


def _label(row: dict) -> int | None:
    for key in _LABEL_KEYS:
        if row.get(key) is not None:
            v = row[key]
            if isinstance(v, bool):
                return int(v)
            try:
                return 1 if float(v) >= 0.5 else 0
            except (TypeError, ValueError):
                return 1 if str(v).lower() in {"yes", "true", "churned"} else 0
    return None


def _rule_probability(recency: float | None, frequency: float | None) -> float:
    """Transparent fallback when a classifier cannot be trained."""
    r = 180.0 if recency is None else recency
    f = 1.0 if frequency is None else frequency
    logit = (r - 90.0) / 45.0 - 0.35 * max(f - 1.0, 0.0)
    return 1.0 / (1.0 + math.exp(-logit))


def predict_churn(customers: list[dict[str, Any]]) -> dict[str, Any]:
    rows = [c for c in (customers or []) if isinstance(c, dict)]
    if not rows:
        raise ValueError("At least one customer record is required.")

    feature_names = [name for name, aliases in _FEATURE_ALIASES.items()
                     if any(_get(r, aliases) is not None for r in rows)]
    if "recencyDays" not in feature_names:
        feature_names.insert(0, "recencyDays")
    X = np.array([[(_get(r, _FEATURE_ALIASES[name]) or 0.0) for name in feature_names]
                  for r in rows], dtype=float)
    recency = X[:, feature_names.index("recencyDays")]
    frequency = (X[:, feature_names.index("frequency")]
                 if "frequency" in feature_names else np.ones(len(rows)))

    labels = [_label(r) for r in rows]
    has_labels = all(v is not None for v in labels) and len(set(labels)) == 2
    if has_labels:
        y = np.array(labels, dtype=int)
        label_source = "provided_labels"
        note = ("Trained on provided churn labels. Probabilities are risk "
                "estimates, not certainties that a customer will churn.")
    else:
        threshold = float(PROXY_RECENCY_DAYS)
        y = (recency > threshold).astype(int)
        if len(set(y.tolist())) < 2:  # all on one side: split at median
            threshold = float(np.median(recency))
            y = (recency > threshold).astype(int)
        label_source = "proxy_recency_threshold"
        note = (f"No churn labels were provided, so a proxy label was derived: "
                f"customers with recencyDays > {threshold:g} are treated as "
                f"churned. Metrics describe fit to that proxy, not to true "
                f"churn. Probabilities are risk estimates, not certainties.")

    metrics: dict[str, float | None] = {
        "precision": None, "recall": None, "f1": None, "rocAuc": None}
    model_name = "rule-based-recency"
    probabilities: np.ndarray

    if len(rows) >= 10 and len(set(y.tolist())) == 2:
        try:
            X_train, X_test, y_train, y_test = train_test_split(
                X, y, test_size=0.25, random_state=42, stratify=y)
            if HAS_XGBOOST:
                clf: Any = XGBClassifier(
                    n_estimators=200, max_depth=3, learning_rate=0.05,
                    subsample=0.9, random_state=42, eval_metric="logloss")
                model_name = "xgboost"
            else:
                clf = RandomForestClassifier(
                    n_estimators=300, random_state=42, n_jobs=1)
                model_name = "random-forest"
            clf.fit(X_train, y_train)
            test_prob = clf.predict_proba(X_test)[:, 1]
            test_pred = (test_prob >= 0.5).astype(int)
            metrics = {
                "precision": round(float(precision_score(y_test, test_pred, zero_division=0)), 4),
                "recall": round(float(recall_score(y_test, test_pred, zero_division=0)), 4),
                "f1": round(float(f1_score(y_test, test_pred, zero_division=0)), 4),
                "rocAuc": (round(float(roc_auc_score(y_test, test_prob)), 4)
                           if len(set(y_test.tolist())) == 2 else None),
            }
            clf.fit(X, y)  # refit on all data for scoring
            probabilities = clf.predict_proba(X)[:, 1]
        except Exception:
            probabilities = np.array([_rule_probability(r, f)
                                      for r, f in zip(recency, frequency)])
            model_name = "rule-based-recency"
    else:
        probabilities = np.array([_rule_probability(r, f)
                                  for r, f in zip(recency, frequency)])
        note += " Too few/single-class records to train a classifier, so a transparent recency rule was used and metrics are null."

    at_risk = []
    for row, prob in zip(rows, probabilities):
        if prob >= 0.5:
            at_risk.append({
                "customerId": str(row.get("customerId") or row.get("id") or ""),
                "name": str(row.get("name") or "Customer"),
                "probability": round(float(prob), 4),
            })
    at_risk.sort(key=lambda r: -r["probability"])
    return {
        "model": model_name,
        "version": VERSION,
        "metrics": metrics,
        "atRisk": at_risk[:50],
        "labelSource": label_source,
        "note": note,
    }
