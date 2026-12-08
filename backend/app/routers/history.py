from fastapi import APIRouter, Depends
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.database import get_db
from app.dependencies import require_roles
from app.models.approval import Approval
from app.models.order import Order
from app.models.product import Product
from app.models.supplier import Supplier
from app.models.user import User
from app.models.workflow import Workflow
from app.schemas.history import HistoryOut

router = APIRouter(prefix="/history", tags=["History"])


@router.get("", response_model=list[HistoryOut])
def list_history(
    decision: str | None = None,
    db: Session = Depends(get_db),
    user: User = Depends(require_roles("admin", "manager")),
):
    query = (
        select(Approval, Order, Product, Supplier, User, Workflow)
        .join(Order, Order.id == Approval.order_id)
        .join(Product, Product.id == Order.product_id)
        .join(Supplier, Supplier.id == Order.supplier_id)
        .join(User, User.id == Approval.validator_id)
        .join(Workflow, Workflow.id == Approval.workflow_id)
        .order_by(Approval.decided_at.desc(), Approval.id.desc())
    )
    if decision:
        query = query.where(Approval.decision == decision)

    return [
        {
            "approval_id": a.id,
            "decided_at": a.decided_at,
            "decision": a.decision,
            "validator_name": u.full_name,
            "workflow_id": w.id,
            "objective": w.objective,
            "order_id": o.id,
            "product_name": p.name,
            "supplier_name": s.name,
            "quantity": o.quantity,
            "total_amount": o.total_amount,
            "modifications": a.modifications,
            "comment": a.comment,
        }
        for a, o, p, s, u, w in db.execute(query).all()
    ]