from fastapi import APIRouter, Depends
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.database import get_db
from app.dependencies import get_current_user
from app.models.product import Product
from app.models.supplier import Supplier
from app.models.user import User

router = APIRouter(prefix="/suppliers", tags=["Suppliers"])


@router.get("")
def list_suppliers(
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    """Every supplier offer (one row per supplier x product), for the comparison page."""
    rows = db.execute(
        select(Supplier, Product)
        .join(Product, Product.id == Supplier.product_id)
        .order_by(Supplier.name, Product.sku)
    ).all()
    return [
        {
            "id": s.id,
            "name": s.name,
            "product_id": p.id,
            "product_sku": p.sku,
            "product_name": p.name,
            "unit_price": s.unit_price,
            "delivery_days": s.delivery_days,
            "is_priority": s.is_priority,
        }
        for s, p in rows
    ]
