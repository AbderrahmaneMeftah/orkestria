"""Fill the database for the demo (from backend/ with the venv active):

    python seed_demo.py                 # demo accounts + tools/data/demo/ (30 products of a distributor)
    python seed_demo.py --maroc         # the 40-product file of tools/data/maroc/
    python seed_demo.py --full          # the big Moroccan files (4 303 products, 8 606 offers)
    python seed_demo.py --reset         # same, but empties products/suppliers/workflows first
    python seed_demo.py produits.xlsx fournisseurs.xlsx   # other files (.xlsx or .csv)

- creates the 3 demo accounts shown on the frontend login page
  (password: Atlas@2026!) if they do not exist yet
- imports the products and supplier offers files (fake data, same columns as the DB):
  products:  sku, name, current_stock, safety_stock, avg_weekly_sales
  suppliers: sku, name, unit_price, delivery_days, is_priority
Running it again updates the rows (same sku / same supplier name): change the Excel, re-run, refresh the page.
With the default demo files, an empty database also gets 2 past purchase plans already
decided by the manager (weeks 48 and 49), so the History page and the Human Advantage
numbers are not empty during the demo.
"""

import sys
from datetime import datetime, timedelta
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
DEMO_DATA = TOOLS_DATA / "demo"
DEMO_PASSWORD = "Atlas@2026!"
DEMO_USERS = [
    ("k.bennani@atlas-distrib.ma", "Karim Bennani", "manager"),
    ("s.elidrissi@atlas-distrib.ma", "Salma El Idrissi", "admin"),
    ("y.tazi@atlas-distrib.ma", "Youssef Tazi", "employee"),
]


def _default_files(full: bool = False, maroc: bool = False) -> tuple[Path, Path]:
    if not (full or maroc) and (DEMO_DATA / "produits.xlsx").exists():
        return DEMO_DATA / "produits.xlsx", DEMO_DATA / "fournisseurs.xlsx"
    suffix = "_full" if full else ""
    produits, fournisseurs = MAROC_DATA / f"produits{suffix}.xlsx", MAROC_DATA / f"fournisseurs{suffix}.xlsx"
    if produits.exists() and fournisseurs.exists():
        return produits, fournisseurs
    if (TOOLS_DATA / "produits.xlsx").exists() and (TOOLS_DATA / "fournisseurs.xlsx").exists():
        return TOOLS_DATA / "produits.xlsx", TOOLS_DATA / "fournisseurs.xlsx"
    return HERE / "produits_test.csv", HERE / "fournisseurs_test.csv"


def main() -> None:
    sys.stdout.reconfigure(encoding="utf-8")
    args = [a for a in sys.argv[1:] if a not in ("--reset", "--full", "--maroc")]
    reset = "--reset" in sys.argv
    produits, fournisseurs = (
        (Path(args[0]), Path(args[1])) if len(args) >= 2
        else _default_files("--full" in sys.argv, "--maroc" in sys.argv)
    )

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

        if produits.parent == DEMO_DATA:
            seed_history(db)
    finally:
        db.close()
    print(f"OK. Connexion avec un des comptes démo, mot de passe : {DEMO_PASSWORD}")



# ---------- Past decisions for the demo (History page) ----------
# (sku, supplier, proposed qty, decision, final qty, new supplier or None, comment)
PAST_PLANS = [
    ("Prépare le plan d'achat de la semaine 48", 21, [
        ("DA-001", "Distri Atlas Casablanca", 120, "approuve", 120, None, None),
        ("DA-009", "Sebou Négoce Kénitra", 160, "modifie", 200, None,
         "Grosse commande d'un client épicier à Rabat : +40 packs."),
        ("DA-021", "Hygiène Plus Tanger", 60, "approuve", 60, None, None),
        ("DA-014", "Sebou Négoce Kénitra", 40, "refuse", 40, None,
         "Stock de riz suffisant : le client grossiste a annulé sa commande."),
    ]),
    ("Prépare le plan d'achat de la semaine 49", 14, [
        ("DA-003", "Sebou Négoce Kénitra", 80, "approuve", 80, None, None),
        ("DA-005", "Sebou Négoce Kénitra", 50, "modifie", 50, "Fès Agro Distribution",
         "Livraison en 2 jours nécessaire avant le week-end."),
        ("DA-017", "Sebou Négoce Kénitra", 30, "approuve", 30, None, None),
        ("DA-010", "Distri Atlas Casablanca", 250, "approuve", 250, None, None),
        ("DA-029", "Fès Agro Distribution", 30, "modifie", 20, None,
         "Ventes de biscuits en baisse cette semaine."),
    ]),
]


def seed_history(db) -> None:
    """Add 2 past purchase plans with the manager's decisions, only on an empty database."""
    if db.scalar(select(Workflow.id)):
        return
    manager = db.scalar(select(User).where(User.role == "manager"))
    products = {p.sku: p for p in db.scalars(select(Product)).all()}
    suppliers = {(s.product_id, s.name): s for s in db.scalars(select(Supplier)).all()}
    count = 0
    for objective, days_ago, lines in PAST_PLANS:
        when = datetime.now() - timedelta(days=days_ago)
        steps = [
            {"name": "Compréhension de la demande", "status": "termine", "detail": "plan_achat, 7 jours"},
            {"name": "Analyse des besoins", "status": "termine", "detail": f"{len(lines)} produit(s) à commander"},
            {"name": "Validation humaine", "status": "termine", "detail": "Décisions du gérant enregistrées"},
        ]
        wf = Workflow(user_id=manager.id, objective=objective, status="termine", steps=steps,
                      recommendation="Plan validé par le gérant.", created_at=when, updated_at=when)
        db.add(wf)
        db.flush()
        for i, (sku, sup_name, qty, decision, final_qty, new_sup, comment) in enumerate(lines):
            product = products.get(sku)
            proposed = suppliers.get((product.id, sup_name)) if product else None
            final_sup = suppliers.get((product.id, new_sup)) if (product and new_sup) else proposed
            if proposed is None or final_sup is None:
                continue
            order = Order(workflow_id=wf.id, product_id=product.id, supplier_id=final_sup.id,
                          quantity=final_qty, unit_price=final_sup.unit_price,
                          total_amount=round(final_qty * final_sup.unit_price, 2),
                          delivery_days=final_sup.delivery_days,
                          status="refuse" if decision == "refuse" else "approuve", created_at=when)
            db.add(order)
            db.flush()
            mods = []
            if new_sup:
                mods.append(f"Fournisseur : {sup_name} -> {new_sup}")
            if final_qty != qty:
                mods.append(f"Quantité : {qty} -> {final_qty}")
            db.add(Approval(order_id=order.id, workflow_id=wf.id, validator_id=manager.id, decision=decision,
                            modifications=" | ".join(mods) or None, comment=comment,
                            decided_at=when + timedelta(hours=2, minutes=i)))
            count += 1
    db.commit()
    print(f"Historique démo : {count} décisions passées ajoutées (semaines 48 et 49).")


if __name__ == "__main__":
    main()
