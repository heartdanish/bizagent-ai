"""Shared snapshot fixture resembling the backend-built snapshot."""
from __future__ import annotations

from datetime import date, timedelta

import pytest


def make_snapshot() -> dict:
    start = date(2026, 11, 1)
    # Declining daily revenue: 12000 down by 150/day over 30 days.
    trend = [{"date": (start + timedelta(days=i)).isoformat(),
              "revenue": 12000 - 150 * i, "orders": 40 - i // 3}
             for i in range(30)]
    return {
        "period": {"from": "2026-11-01", "to": "2026-11-30"},
        "kpis": {
            "grossRevenue": 300000, "netRevenue": 270000,
            "totalOrders": 900, "totalCustomers": 420, "totalProducts": 4,
            "grossProfit": 81000, "grossMarginPct": 30.0,
            "netProfit": 31000, "aov": 300.0, "returnRate": 12.0,
            "inventoryUnits": 640, "lowStockCount": 2,
        },
        "previousKpis": {
            "grossRevenue": 340000, "netRevenue": 320000,
            "totalOrders": 1000, "grossMarginPct": 33.0,
        },
        "revenueTrend": trend,
        "salesByCategory": [
            {"category": "Electronics", "revenue": 180000, "units": 600},
            {"category": "Home", "revenue": 90000, "units": 300},
        ],
        "products": [
            {"sku": "SKU-1", "name": "Wireless Earbuds", "category": "Electronics",
             "price": 1499, "cost": 900, "stock": 4, "unitsSold": 320,
             "revenue": 479680, "trendPct": 10, "returnRate": 8},
            {"sku": "SKU-2", "name": "Desk Lamp", "category": "Home",
             "price": 799, "cost": 450, "stock": 8, "unitsSold": 150,
             "revenue": 119850, "trendPct": 0, "returnRate": 4},
            {"sku": "SKU-3", "name": "Old Phone Case", "category": "Electronics",
             "price": 299, "cost": 350, "stock": 480, "unitsSold": 3,
             "revenue": 897, "trendPct": -20, "returnRate": 25},
            {"sku": "SKU-4", "name": "Water Bottle", "category": "Home",
             "price": 499, "cost": 220, "stock": 148, "unitsSold": 210,
             "revenue": 104790, "trendPct": 5, "returnRate": 2},
        ],
        "customers": {
            "summary": {"total": 420, "repeatCustomers": 84,
                        "repeatRate": 20.0, "avgFrequency": 2.1,
                        "avgLifetimeValue": 1850},
            "segments": [
                {"segment": "Champions", "count": 60, "revenue": 150000},
                {"segment": "At Risk", "count": 90, "revenue": 40000},
            ],
            "churnRisk": [
                {"customerId": "c1", "name": "Asha", "recencyDays": 140,
                 "frequency": 3, "monetary": 5200, "churnRisk": 0.9,
                 "segment": "At Risk"},
                {"customerId": "c2", "name": "Ravi", "recencyDays": 120,
                 "frequency": 2, "monetary": 3100, "churnRisk": 0.8,
                 "segment": "At Risk"},
            ],
        },
        "financial": {
            "revenue": {"gross": 300000, "discounts": 15000,
                        "returns": 15000, "net": 270000},
            "cogs": 189000, "grossProfit": 81000, "grossMarginPct": 30.0,
            "expenses": {"total": 50000, "byCategory": [
                {"category": "Marketing", "amount": 30000},
                {"category": "Operations", "amount": 20000}]},
            "netProfit": 31000, "netMarginPct": 11.5,
        },
        "inventory": {
            "lowStock": [
                {"sku": "SKU-1", "name": "Wireless Earbuds", "stock": 4, "unitsSold": 320},
                {"sku": "SKU-2", "name": "Desk Lamp", "stock": 8, "unitsSold": 150},
            ],
            "overstock": [
                {"sku": "SKU-3", "name": "Old Phone Case", "stock": 480, "unitsSold": 3},
            ],
        },
        "returns": {"count": 108, "amount": 15000, "rate": 12.0},
    }


@pytest.fixture()
def snapshot() -> dict:
    return make_snapshot()
