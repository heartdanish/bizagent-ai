"""Deterministic analytics functions over a backend-supplied snapshot.

HARD RULE: every number an agent reports comes from the snapshot itself or
from one of these calculations on it. Nothing here calls an LLM, a database,
or the network.
"""
from __future__ import annotations

import math
from typing import Any, Iterable

from ..guard import clean_label


# --------------------------------------------------------------- primitives
def num(value: Any, default: float | None = None) -> float | None:
    """Coerce to float, returning default for missing/non-numeric values."""
    if value is None or isinstance(value, bool):
        return default
    try:
        out = float(value)
    except (TypeError, ValueError):
        return default
    return out if math.isfinite(out) else default


def fmt(value: float | None) -> str:
    """Format a number for prose. Rounded form is what evidence stores."""
    if value is None:
        return "not available"
    if abs(value - round(value)) < 0.005:
        return f"{int(round(value)):,}"
    return f"{value:,.2f}"


def fmt_pct(value: float | None) -> str:
    if value is None:
        return "not available"
    return f"{value:+.1f}%" if value != 0 else "0.0%"


def pct_change(current: float | None, previous: float | None) -> float | None:
    if current is None or previous is None or previous == 0:
        return None
    return round((current - previous) / abs(previous) * 100.0, 1)


def round2(value: float | None) -> float | None:
    return None if value is None else round(float(value), 2)


def collect_numbers(obj: Any, out: list[float] | None = None) -> list[float]:
    """All numeric values in a nested structure (for grounding checks)."""
    if out is None:
        out = []
    if isinstance(obj, bool):
        return out
    if isinstance(obj, (int, float)):
        if math.isfinite(float(obj)):
            out.append(float(obj))
    elif isinstance(obj, dict):
        for v in obj.values():
            collect_numbers(v, out)
    elif isinstance(obj, (list, tuple)):
        for v in obj:
            collect_numbers(v, out)
    elif isinstance(obj, str):
        # Dates / period strings carry numbers that may legitimately be cited.
        import re

        for tok in re.findall(r"-?\d[\d,]*(?:\.\d+)?", obj):
            try:
                out.append(float(tok.replace(",", "")))
            except ValueError:
                pass
    return out


# ------------------------------------------------------------- KPI helpers
def kpi(snapshot: dict, key: str) -> float | None:
    return num((snapshot.get("kpis") or {}).get(key))


def previous_kpi(snapshot: dict, key: str) -> float | None:
    return num((snapshot.get("previousKpis") or {}).get(key))


def kpi_delta(snapshot: dict, key: str) -> dict[str, Any]:
    cur, prev = kpi(snapshot, key), previous_kpi(snapshot, key)
    return {"current": round2(cur), "previous": round2(prev),
            "deltaPct": pct_change(cur, prev)}


def revenue_series(snapshot: dict) -> list[dict[str, Any]]:
    rows = []
    for row in snapshot.get("revenueTrend") or []:
        if not isinstance(row, dict):
            continue
        rev = num(row.get("revenue"))
        if rev is None or not row.get("date"):
            continue
        rows.append({"date": str(row["date"]), "revenue": round2(rev),
                     "orders": round2(num(row.get("orders")))})
    return sorted(rows, key=lambda r: r["date"])


def trend_halves(series: list[dict]) -> dict[str, Any]:
    """Compare mean revenue of first vs second half of the series."""
    if len(series) < 4:
        return {"firstHalfAvg": None, "secondHalfAvg": None, "deltaPct": None,
                "points": len(series)}
    mid = len(series) // 2
    first = [r["revenue"] for r in series[:mid]]
    second = [r["revenue"] for r in series[mid:]]
    f_avg, s_avg = sum(first) / len(first), sum(second) / len(second)
    return {"firstHalfAvg": round2(f_avg), "secondHalfAvg": round2(s_avg),
            "deltaPct": pct_change(s_avg, f_avg), "points": len(series)}


def category_breakdown(snapshot: dict) -> list[dict[str, Any]]:
    rows = []
    for row in snapshot.get("salesByCategory") or []:
        if not isinstance(row, dict):
            continue
        rows.append({
            "category": clean_label(row.get("category") or "Uncategorised"),
            "revenue": round2(num(row.get("revenue"), 0.0)),
            "units": round2(num(row.get("units"))),
        })
    total = sum(r["revenue"] or 0 for r in rows)
    for r in rows:
        r["sharePct"] = round((r["revenue"] or 0) / total * 100, 1) if total else None
    return sorted(rows, key=lambda r: r["revenue"] or 0, reverse=True)


def product_rows(snapshot: dict) -> list[dict[str, Any]]:
    rows = []
    for row in snapshot.get("products") or []:
        if not isinstance(row, dict):
            continue
        rows.append({
            "sku": clean_label(row.get("sku") or row.get("id") or ""),
            "name": clean_label(row.get("name") or row.get("sku") or "Product"),
            "category": clean_label(row.get("category") or ""),
            "price": round2(num(row.get("price"))),
            "cost": round2(num(row.get("cost"))),
            "stock": round2(num(row.get("stock"))),
            "unitsSold": round2(num(row.get("unitsSold"), 0.0)),
            "revenue": round2(num(row.get("revenue"))),
            "trendPct": round2(num(row.get("trendPct"))),
            "returnRate": round2(num(row.get("returnRate"))),
        })
    return rows


def low_stock_products(snapshot: dict, threshold: float = 10) -> list[dict]:
    inv = snapshot.get("inventory") or {}
    listed = inv.get("lowStock") if isinstance(inv, dict) else None
    if isinstance(listed, list) and listed:
        rows = []
        for row in listed:
            if isinstance(row, dict):
                rows.append({
                    "sku": clean_label(row.get("sku") or row.get("id") or ""),
                    "name": clean_label(row.get("name") or row.get("sku") or "Product"),
                    "stock": round2(num(row.get("stock"))),
                    "unitsSold": round2(num(row.get("unitsSold"))),
                })
        return sorted(rows, key=lambda r: (r["stock"] is None, r["stock"] or 0))
    rows = [p for p in product_rows(snapshot)
            if p["stock"] is not None and p["stock"] <= threshold]
    return sorted(rows, key=lambda r: r["stock"] or 0)


def overstock_products(snapshot: dict) -> list[dict]:
    inv = snapshot.get("inventory") or {}
    listed = inv.get("overstock") if isinstance(inv, dict) else None
    if isinstance(listed, list) and listed:
        return [{
            "sku": clean_label(r.get("sku") or r.get("id") or ""),
            "name": clean_label(r.get("name") or r.get("sku") or "Product"),
            "stock": round2(num(r.get("stock"))),
            "unitsSold": round2(num(r.get("unitsSold"))),
        } for r in listed if isinstance(r, dict)]
    # Heuristic on snapshot data only: high stock, low sales in period.
    rows = [p for p in product_rows(snapshot)
            if (p["stock"] or 0) >= 100 and (p["unitsSold"] or 0) <= 5]
    return sorted(rows, key=lambda r: -(r["stock"] or 0))


def slow_moving(snapshot: dict, limit: int = 5) -> list[dict]:
    rows = [p for p in product_rows(snapshot) if (p["stock"] or 0) > 0]
    return sorted(rows, key=lambda r: (r["unitsSold"] or 0))[:limit]


def loss_making(snapshot: dict) -> list[dict]:
    out = []
    for p in product_rows(snapshot):
        if p["price"] is not None and p["cost"] is not None and p["price"] < p["cost"]:
            out.append({**p, "lossPerUnit": round2(p["cost"] - p["price"])})
    return out


def customer_summary(snapshot: dict) -> dict[str, Any]:
    cust = snapshot.get("customers") or {}
    summary = cust.get("summary") if isinstance(cust, dict) else None
    summary = summary if isinstance(summary, dict) else {}
    return {k: round2(num(v)) for k, v in summary.items() if num(v) is not None}


def customer_segments(snapshot: dict) -> list[dict[str, Any]]:
    cust = snapshot.get("customers") or {}
    segs = cust.get("segments") if isinstance(cust, dict) else None
    rows = []
    for row in segs or []:
        if isinstance(row, dict):
            rows.append({
                "segment": clean_label(row.get("segment") or "Segment"),
                "count": round2(num(row.get("count"))),
                "revenue": round2(num(row.get("revenue"))),
            })
    return sorted(rows, key=lambda r: -(r["revenue"] or 0))


def churn_risk_customers(snapshot: dict, limit: int = 10) -> list[dict[str, Any]]:
    cust = snapshot.get("customers") or {}
    rows_in = cust.get("churnRisk") if isinstance(cust, dict) else None
    rows = []
    for row in rows_in or []:
        if not isinstance(row, dict):
            continue
        rows.append({
            "customerId": clean_label(row.get("customerId") or row.get("id") or ""),
            "name": clean_label(row.get("name") or "Customer"),
            "recencyDays": round2(num(row.get("recencyDays"))),
            "frequency": round2(num(row.get("frequency"))),
            "monetary": round2(num(row.get("monetary"))),
            "churnRisk": round2(num(row.get("churnRisk"))),
            "segment": clean_label(row.get("segment") or ""),
        })
    rows.sort(key=lambda r: (-(r["churnRisk"] or 0), -(r["recencyDays"] or 0)))
    return rows[:limit]


def financial_summary(snapshot: dict) -> dict[str, Any]:
    """Mirror of the contract finance definitions, read from the snapshot.

    Net profit stays null when the snapshot carries no expense records.
    """
    fin = snapshot.get("financial") or {}
    fin = fin if isinstance(fin, dict) else {}
    revenue = fin.get("revenue") if isinstance(fin.get("revenue"), dict) else {}
    expenses = fin.get("expenses") if isinstance(fin.get("expenses"), dict) else {}
    gross = num(revenue.get("gross"), kpi(snapshot, "grossRevenue"))
    discounts = num(revenue.get("discounts"))
    returns_value = num(revenue.get("returns"))
    net = num(revenue.get("net"), kpi(snapshot, "netRevenue"))
    if net is None and None not in (gross, discounts, returns_value):
        net = gross - discounts - returns_value  # type: ignore[operator]
    cogs = num(fin.get("cogs"))
    gross_profit = num(fin.get("grossProfit"), kpi(snapshot, "grossProfit"))
    if gross_profit is None and net is not None and cogs is not None:
        gross_profit = net - cogs
    margin = num(fin.get("grossMarginPct"), kpi(snapshot, "grossMarginPct"))
    if margin is None and gross_profit is not None and net:
        margin = round(gross_profit / net * 100, 1)
    expense_total = num(expenses.get("total"))
    net_profit = num(fin.get("netProfit"), kpi(snapshot, "netProfit"))
    if expense_total is None:
        net_profit = None  # contract: null when no expense records exist
    elif net_profit is None and gross_profit is not None:
        net_profit = gross_profit - expense_total
    by_category = []
    for row in expenses.get("byCategory") or []:
        if isinstance(row, dict):
            by_category.append({
                "category": clean_label(row.get("category") or "Other"),
                "amount": round2(num(row.get("amount"))),
            })
    return {
        "grossRevenue": round2(gross), "discounts": round2(discounts),
        "returnsValue": round2(returns_value), "netRevenue": round2(net),
        "cogs": round2(cogs), "grossProfit": round2(gross_profit),
        "grossMarginPct": round2(margin), "expensesTotal": round2(expense_total),
        "expensesByCategory": sorted(by_category, key=lambda r: -(r["amount"] or 0)),
        "netProfit": round2(net_profit),
        "netMarginPct": (round(net_profit / net * 100, 1)
                         if net_profit is not None and net else None),
    }


def returns_summary(snapshot: dict) -> dict[str, Any]:
    ret = snapshot.get("returns")
    ret = ret if isinstance(ret, dict) else {}
    return {
        "count": round2(num(ret.get("count"))),
        "amount": round2(num(ret.get("amount"))),
        "ratePct": round2(num(ret.get("rate"), kpi(snapshot, "returnRate"))),
    }


def top_n(rows: Iterable[dict], key: str, n: int = 5) -> list[dict]:
    return sorted(rows, key=lambda r: -(num(r.get(key), 0.0) or 0.0))[:n]
