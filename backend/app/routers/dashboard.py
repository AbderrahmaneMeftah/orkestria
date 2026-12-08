from fastapi import APIRouter, Depends
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.database import get_db
from app.dependencies import get_current_user
from app.models.order import Order
from app.models.product import Product
from app.models.user import User
from app.models.workflow import Workflow

router = APIRouter(prefix="/dashboard", tags=["Dashboard"])


@router.get("/summary")
def summary(
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    low_stock = db.scalars(
        select(Product).where(Product.current_stock < Product.safety_stock)
    ).all()

    pending_orders = db.scalar(
        select(func.count()).select_from(Order).where(Order.status == "a_valider")
    )
    actions_to_validate = db.scalar(
        select(func.count()).select_from(Workflow).where(Workflow.status == "a_valider")
    )
    finished_workflows = db.scalar(
        select(func.count()).select_from(Workflow).where(Workflow.status == "termine")
    )

    return {
        "products_to_watch": len(low_stock),
        "actions_to_validate": actions_to_validate,
        "pending_orders": pending_orders,
        "finished_workflows": finished_workflows,
        "alerts": [
            {
                "sku": p.sku,
                "name": p.name,
                "current_stock": p.current_stock,
                "safety_stock": p.safety_stock,
                "message": f"Stock faible : {p.name} ({p.current_stock} / {p.safety_stock})",
            }
            for p in low_stock
        ],
    }