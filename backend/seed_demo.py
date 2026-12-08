"""Fill the database for the demo (from backend/ with the venv active):

    python seed_demo.py                 # demo accounts + the Excel files of tools/data/maroc/ (40 products)
    python seed_demo.py --full          # the big Moroccan files (4 303 products, 8 606 offers)
    python seed_demo.py --reset         # same, but empties products/suppliers/workflows first
    python seed_demo.py produits.xlsx fournisseurs.xlsx   # other files (.xlsx or .csv)

- creates the 3 demo accounts shown on the frontend login page
  (password: Atlas@2026!) if they do not exist yet
- imports the products and supplier offers files (fake data, same columns as the DB):
  products:  sku, name, current_stock, safety_stock, avg_weekly_sales
  suppliers: sku, name, unit_price, delivery_days, is_priority
Running it again updates the rows (same sku / same supplier name): change the Excel, re-run, refresh the page.
"""

import sys
from pathlib import Path

from sqlalchemy import delete, select

from app.database import Base, SessionLocal, engine
from app.models import approval, order, product, supplier, user, workflow  # noqa: F401
from app.models.approval import Approval
from app.models.order import Order
from app.models.product import Product
from app.models.supplier import Supplier
from app.models.user import User
from app.models.workflow import Workflow
from app.security import hash_password
from app.services.import_service import import_products, import_suppliers, read_table

HERE = Path(__file__).resolve().parent
TOOLS_DATA = HERE.parent / "tools" / "data"
MAROC_DATA = TOOLS_DATA / "maroc"
DEMO_PASSWORD = "Atlas@2026!"
DEMO_USERS = [
    ("k.bennani@atlas-distrib.ma", "Karim Bennani", "manager"),
    ("s.elidrissi@atlas-distrib.ma", "Salma El Idrissi", "admin"),
    ("y.tazi@atlas-distrib.ma", "Youssef Tazi", "employee"),
]


def _default_files(full: bool = False) -> tuple[Path, Path]:
    suffix = "_full" if full else ""
    produits, fournisseurs = MAROC_DATA / f"produits{suffix}.xlsx", MAROC_DATA / f"fournisseurs{suffix}.xlsx"
    if produits.exists() and fournisseurs.exists():
        return produits, fournisseurs
    if (TOOLS_DATA / "produits.xlsx").exists() and (TOOLS_DATA / "fournisseurs.xlsx").exists():
        return TOOLS_DATA / "produits.xlsx", TOOLS_DATA / "fournisseurs.xlsx"
    return HERE / "produits_test.csv", HERE / "fournisseurs_test.csv"


def main() -> None:
    sys.stdout.reconfigure(encoding="utf-8")
    args = [a for a in sys.argv[1:] if a not in ("--reset", "--full")]
    reset = "--reset" in sys.argv
    produits, fournisseurs = (Path(args[0]), Path(args[1])) if len(args) >= 2 else _default_files("--full" in sys.argv)

    Base.metadata.create_all(bind=engine)
    db = SessionLocal()
    try:
        if reset:
            for model in (Approval, Order, Workflow, Supplier, Product):
                db.execute(delete(model))
            db.commit()
            print("Base vidée (produits, fournisseurs, workflows, commandes, décisions).")

        for email, name, role in DEMO_USERS:
            if not db.scalar(select(User).where(User.email == email)):
                db.add(User(email=email, full_name=name, role=role,
                            hashed_password=hash_password(DEMO_PASSWORD)))
                print(f"Compte créé : {email} ({role})")
        db.commit()

        with open(produits, "rb") as f:
            print(f"Produits ({produits.name}) :", import_products(db, read_table(f, produits.name)))
        with open(fournisseurs, "rb") as f:
            print(f"Fournisseurs ({fournisseurs.name}) :", import_suppliers(db, read_table(f, fournisseurs.name)))
    finally:
        db.close()
    print(f"OK. Connexion avec un des comptes démo, mot de passe : {DEMO_PASSWORD}")


if __name__ == "__main__":
    main()
