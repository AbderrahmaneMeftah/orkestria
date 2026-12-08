import pandas as pd
from sqlalchemy import select
from sqlalchemy.orm import Session
from app.models.product import Product
from app.models.supplier import Supplier

PRODUCT_COLUMNS = ["sku", "name", "current_stock", "safety_stock", "avg_weekly_sales"]


def read_table(file_obj, filename: str) -> pd.DataFrame:
    name = filename.lower()
    if name.endswith(".csv"):
        # sep=None : détecte automatiquement "," ou ";" (Excel en français utilise ";")
        return pd.read_csv(file_obj, sep=None, engine="python", encoding="utf-8-sig")
    if name.endswith(".xlsx"):
        return pd.read_excel(file_obj)
    raise ValueError("Format non supporté : utilisez un fichier .csv ou .xlsx")


def import_products(db: Session, df: pd.DataFrame) -> dict:
    df.columns = [str(c).strip().lower() for c in df.columns]

    missing = [c for c in PRODUCT_COLUMNS if c not in df.columns]
    if missing:
        raise ValueError(f"Colonnes manquantes : {', '.join(missing)}")

    df = df.dropna(subset=["sku", "name"])
    created, updated = 0, 0

    for _, row in df.iterrows():
        sku = str(row["sku"]).strip()
        product = db.scalar(select(Product).where(Product.sku == sku))
        values = {
            "name": str(row["name"]).strip(),
            "current_stock": int(row["current_stock"]),
            "safety_stock": int(row["safety_stock"]),
            "avg_weekly_sales": float(row["avg_weekly_sales"]),
        }
        if product:
            for key, val in values.items():
                setattr(product, key, val)
            updated += 1
        else:
            db.add(Product(sku=sku, **values))
            created += 1

    db.commit()
    return {"created": created, "updated": updated, "total": created + updated}




SUPPLIER_COLUMNS = ["name", "sku", "unit_price", "delivery_days", "is_priority"]


def _to_bool(value) -> bool:
    return str(value).strip().lower() in ("true", "1", "oui", "yes", "vrai", "x")


def import_suppliers(db: Session, df: pd.DataFrame) -> dict:
    df.columns = [str(c).strip().lower() for c in df.columns]

    missing = [c for c in SUPPLIER_COLUMNS if c not in df.columns]
    if missing:
        raise ValueError(f"Colonnes manquantes : {', '.join(missing)}")

    df = df.dropna(subset=["name", "sku"])
    created, updated = 0, 0
    unknown_skus = set()

    for _, row in df.iterrows():
        sku = str(row["sku"]).strip()
        product = db.scalar(select(Product).where(Product.sku == sku))
        if not product:
            unknown_skus.add(sku)
            continue

        name = str(row["name"]).strip()
        supplier = db.scalar(
            select(Supplier).where(Supplier.name == name, Supplier.product_id == product.id)
        )
        values = {
            "unit_price": float(row["unit_price"]),
            "delivery_days": int(row["delivery_days"]),
            "is_priority": _to_bool(row["is_priority"]),
        }
        if supplier:
            for key, val in values.items():
                setattr(supplier, key, val)
            updated += 1
        else:
            db.add(Supplier(name=name, product_id=product.id, **values))
            created += 1

    db.commit()
    return {
        "created": created,
        "updated": updated,
        "total": created + updated,
        "unknown_skus": sorted(unknown_skus),
    }