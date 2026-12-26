from pydantic import BaseModel

from app.schemas.workflow import WorkflowOut


class ChatRequest(BaseModel):
    message: str


class OrderOut(BaseModel):
    id: int
    workflow_id: int
    product_sku: str
    product_name: str
    supplier_name: str
    quantity: int
    unit_price: float
    total_amount: float
    delivery_days: int
    status: str
    # version 2: what the AI proposed (None for orders created before)
    proposed_quantity: int | None = None
    proposed_supplier: str | None = None
    priority: str | None = None
    rationale: str | None = None
    learned: list[str] = []
    postponable: bool = False


class ChatResponse(BaseModel):
    workflow: WorkflowOut
    orders: list[OrderOut]