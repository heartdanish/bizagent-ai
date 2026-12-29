"""Inventory agent: low stock, overstock, slow movers, reorder needs."""
from __future__ import annotations

from typing import Any

from ..ml.demand import predict_demand
from ..tools import analytics as t
from .base import AgentResult, BaseAgent, Recommendation


class InventoryAgent(BaseAgent):
    name = "inventory"
    responsibility = ("Analyse stock levels, low-stock and overstock risk, "
                      "slow movers and reorder needs.")
    tools = ["low_stock_products", "overstock_products", "slow_moving",
             "loss_making", "predict_demand"]

    def run(self, snapshot: dict[str, Any], question: str,
            prior: list[AgentResult] | None = None) -> AgentResult:
        result = AgentResult(agent=self.name)
        low = t.low_stock_products(snapshot)
        over = t.overstock_products(snapshot)
        slow = t.slow_moving(snapshot)
        products = t.product_rows(snapshot)
        demand = predict_demand(products)["predictions"] if products else []
        reorder = [d for d in demand if d["reorderQty"] > 0]
        inventory_units = t.kpi(snapshot, "inventoryUnits")
        low_count_kpi = t.kpi(snapshot, "lowStockCount")
        result.evidence = {
            "lowStock": low, "overstock": over, "slowMoving": slow,
            "reorder": reorder, "inventoryUnits": t.round2(inventory_units),
            "lowStockCount": t.round2(low_count_kpi),
            "productCount": len(products), "lowStockListedCount": len(low),
            "overstockCount": len(over), "reorderCount": len(reorder),
        }

        if inventory_units is not None:
            result.facts.append(
                f"Total inventory is {t.fmt(inventory_units)} units across "
                f"{t.fmt(float(len(products)))} products in the snapshot.")
        if low:
            names = ", ".join(
                f"{p['name']} (stock {t.fmt(p['stock'])})" for p in low[:5])
            result.facts.append(
                f"{t.fmt(float(len(low)))} product(s) are low on stock: {names}.")
        elif products:
            result.facts.append("No products in the snapshot are at or below the low-stock threshold.")
        if over:
            result.facts.append(
                f"{t.fmt(float(len(over)))} product(s) look overstocked, led by "
                f"{over[0]['name']} with stock {t.fmt(over[0]['stock'])} and "
                f"{t.fmt(over[0]['unitsSold'])} units sold in the period.")
        if reorder:
            top = reorder[0]
            result.facts.append(
                f"Projected demand exceeds stock for {t.fmt(float(len(reorder)))} "
                f"product(s); the largest reorder need is {top['name']} at "
                f"{t.fmt(float(top['reorderQty']))} units "
                f"(predicted demand {t.fmt(top['predictedDemand'])}, "
                f"stock {t.fmt(top['currentStock'])}).")
        if not result.facts:
            result.facts.append("The snapshot contains no inventory figures for this period.")

        if low:
            result.recommendations.append(Recommendation(
                title="Reorder low-stock products",
                problem=f"{len(low)} product(s) are low on stock.",
                evidence=[f"Lowest stock: {low[0]['name']} at {t.fmt(low[0]['stock'])} units."],
                action=("Place reorders for the low-stock list, prioritising "
                        "products with the highest units sold."),
                expected_impact="Avoids stock-outs on selling products.",
                priority="high", confidence=0.9,
                metrics={"lowStockCount": len(low)}))
        if over:
            result.recommendations.append(Recommendation(
                title="Clear overstock",
                problem=f"{len(over)} product(s) hold high stock with low sales.",
                evidence=[f"{over[0]['name']}: stock {t.fmt(over[0]['stock'])}, "
                          f"sold {t.fmt(over[0]['unitsSold'])}."],
                action=("Pause reordering overstocked lines and consider "
                        "promotion or bundling to release tied-up cash."),
                expected_impact="Frees working capital and storage.",
                priority="medium", confidence=0.75,
                metrics={"overstockCount": len(over)}))
        if slow and (slow[0]["unitsSold"] or 0) == 0 and (slow[0]["stock"] or 0) > 0:
            result.recommendations.append(Recommendation(
                title="Review zero-sale stocked products",
                problem=f"{slow[0]['name']} sold {t.fmt(slow[0]['unitsSold'])} units with stock {t.fmt(slow[0]['stock'])}.",
                evidence=[f"Slowest mover: {slow[0]['name']}."],
                action="Check listing visibility and price, or delist if demand is absent.",
                expected_impact="Stops capital sitting in non-selling stock.",
                priority="low", confidence=0.65,
                metrics={"slowestUnitsSold": slow[0]["unitsSold"]}))

        if low:
            result.charts.append({"type": "bar", "title": "Low-stock products",
                                  "data": low})
        result.assumptions.append(
            "Low stock uses the snapshot inventory list when supplied, "
            "otherwise stock at or below 10 units.")
        return result
