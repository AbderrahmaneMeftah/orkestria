from datetime import datetime

from pydantic import BaseModel


class HistoryOut(BaseModel):
    approval_id: int
    decided_at: datetime
    decision: str
    validator_name: str
    workflow_id: int
    objective: str
    order_id: int
    product_name: str
    supplier_name: str
    quantity: int
    total_amount: float
    modifications: str | None = None
    comment: str | None = None