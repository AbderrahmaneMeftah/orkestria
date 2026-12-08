from fastapi import APIRouter, Depends
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.database import get_db
from app.dependencies import get_current_user
from app.models.product import Product
from app.models.user import User
from app.schemas.product import ProductOut

router = APIRouter(prefix="/products", tags=["Products"])


@router.get("", response_model=list[ProductOut])
def list_products(
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    products = db.scalars(select(Product).order_by(Product.sku)).all()
    return [
        {
            "id": p.id,
            "sku": p.sku,
            "name": p.name,
            "current_stock": p.current_stock,
            "safety_stock": p.safety_stock,
            "avg_weekly_sales": p.avg_weekly_sales,
            "status": "alerte" if p.current_stock < p.safety_stock else "ok",
        }
        for p in products
    ]