from fastapi import APIRouter, Depends
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.database import get_db
from app.dependencies import get_current_user
from app.models.product import Product
from app.models.user import User
from app.schemas.product import ProductOut
from app.services.memory import commandes_en_cours, problemes_ouverts, tendances

router = APIRouter(prefix="/products", tags=["Products"])


@router.get("", response_model=list[ProductOut])
def list_products(
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    products = db.scalars(select(Product).order_by(Product.sku)).all()
    en_cours, tend = commandes_en_cours(db), tendances(db)
    alertes = {i.sku: i.message for i in problemes_ouverts(db) if i.sku and i.kind != "doublon"}
    return [
        {
            "id": p.id,
            "sku": p.sku,
            "name": p.name,
            "current_stock": p.current_stock,
            "safety_stock": p.safety_stock,
            "avg_weekly_sales": p.avg_weekly_sales,
            "status": "alerte" if p.current_stock < p.safety_stock else "ok",
            "in_transit": en_cours.get(p.id, 0),
            "trend_pct": (tend.get(p.sku) or {}).get("pct"),
            "data_warning": alertes.get(p.sku),
        }
        for p in products
    ]