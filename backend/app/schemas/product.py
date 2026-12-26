from pydantic import BaseModel


class ProductOut(BaseModel):
    id: int
    sku: str
    name: str
    current_stock: int
    safety_stock: int
    avg_weekly_sales: float
    status: str  # "alerte" ou "ok"
    in_transit: int = 0       # approved orders not delivered yet
    trend_pct: float | None = None
    data_warning: str | None = None
