from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.database import get_db
from app.dependencies import get_current_user, require_roles
from app.models.approval import Approval
from app.models.order import Order
from app.models.supplier import Supplier
from app.models.user import User
from app.models.workflow import Workflow
from app.schemas.chat import OrderOut
from app.schemas.order import DecisionRequest
from app.services.ai_orchestrator import finalize_workflow
from app.services.mock_orchestrator import order_to_dict

router = APIRouter(prefix="/orders", tags=["Orders"])


@router.get("", response_model=list[OrderOut])
def list_orders(
    workflow_id: int | None = None,
    status: str | None = None,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    query = select(Order).order_by(Order.id)
    if user.role == "employee":
        query = query.join(Workflow, Workflow.id == Order.workflow_id).where(
            Workflow.user_id == user.id
        )
    if workflow_id:
        query = query.where(Order.workflow_id == workflow_id)
    if status:
        query = query.where(Order.status == status)
    return [order_to_dict(db, o) for o in db.scalars(query).all()]


@router.post("/{order_id}/decision", response_model=OrderOut)
def decide(
    order_id: int,
    data: DecisionRequest,
    db: Session = Depends(get_db),
    user: User = Depends(require_roles("admin", "manager")),
):
    order = db.get(Order, order_id)
    if not order:
        raise HTTPException(status_code=404, detail="Commande introuvable")
    if order.status != "a_valider":
        raise HTTPException(status_code=400, detail="Cette commande a déjà été traitée")

    modifications: list[str] = []

    if data.decision == "modifie":
        if data.supplier_id is not None and data.supplier_id != order.supplier_id:
            new_supplier = db.get(Supplier, data.supplier_id)
            if not new_supplier or new_supplier.product_id != order.product_id:
                raise HTTPException(
                    status_code=400, detail="Fournisseur invalide pour ce produit"
                )
            old_supplier = db.get(Supplier, order.supplier_id)
            modifications.append(f"Fournisseur : {old_supplier.name} -> {new_supplier.name}")
            order.supplier_id = new_supplier.id
            order.unit_price = new_supplier.unit_price
            order.delivery_days = new_supplier.delivery_days

        if data.quantity is not None and data.quantity != order.quantity:
            modifications.append(f"Quantité : {order.quantity} -> {data.quantity}")
            order.quantity = data.quantity

        if not modifications:
            raise HTTPException(status_code=400, detail="Aucune modification fournie")

        order.total_amount = order.quantity * order.unit_price
        order.status = "approuve"
    elif data.decision == "approuve":
        order.status = "approuve"
    else:
        order.status = "refuse"

    db.add(
        Approval(
            order_id=order.id,
            workflow_id=order.workflow_id,
            validator_id=user.id,
            decision=data.decision,
            modifications=" | ".join(modifications) if modifications else None,
            comment=data.comment,
        )
    )
    db.flush()

    # Si plus aucune commande du workflow n'attend de validation, on le clôture
    remaining = db.scalar(
        select(func.count())
        .select_from(Order)
        .where(Order.workflow_id == order.workflow_id, Order.status == "a_valider")
    )
    if remaining == 0:
        statuses = db.scalars(
            select(Order.status).where(Order.workflow_id == order.workflow_id)
        ).all()
        workflow = db.get(Workflow, order.workflow_id)
        workflow.status = "termine" if "approuve" in statuses else "refuse"
        finalize_workflow(db, workflow)  # resume the AI graph: Human Advantage stats

    db.commit()
    db.refresh(order)
    return order_to_dict(db, order)