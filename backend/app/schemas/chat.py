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


class ChatResponse(BaseModel):
    workflow: WorkflowOut
    orders: list[OrderOut]