from pydantic import BaseModel


class ProductOut(BaseModel):
    id: int
    sku: str
    name: str
    current_stock: int
    safety_stock: int
    avg_weekly_sales: float
    status: str  # "alerte" ou "ok"