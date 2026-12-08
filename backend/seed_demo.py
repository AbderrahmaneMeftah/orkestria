"""Fill the database for the demo (run once, from backend/ with the venv active):

    python seed_demo.py

- creates the 3 demo accounts shown on the frontend login page
  (password: Atlas@2026!) if they do not exist yet
- imports produits_test.csv and fournisseurs_test.csv (or other files:
  python seed_demo.py mes_produits.xlsx mes_fournisseurs.xlsx)
"""

import sys
from pathlib import Path

from sqlalchemy import select

from app.database import Base, SessionLocal, engine
from app.models import approval, order, product, supplier, user, workflow  # noqa: F401
from app.models.user import User
from app.security import hash_password
from app.services.import_service import import_products, import_suppliers, read_table

HERE = Path(__file__).resolve().parent
DEMO_PASSWORD = "Atlas@2026!"
DEMO_USERS = [
    ("k.bennani@atlas-distrib.ma", "Karim Bennani", "manager"),
    ("s.elidrissi@atlas-distrib.ma", "Salma El Idrissi", "admin"),
    ("y.tazi@atlas-distrib.ma", "Youssef Tazi", "employee"),
]


def main() -> None:
    sys.stdout.reconfigure(encoding="utf-8")
    produits = Path(sys.argv[1]) if len(sys.argv) > 1 else HERE / "produits_test.csv"
    fournisseurs = Path(sys.argv[2]) if len(sys.argv) > 2 else HERE / "fournisseurs_test.csv"

    Base.metadata.create_all(bind=engine)
    db = SessionLocal()
    try:
        for email, name, role in DEMO_USERS:
            if not db.scalar(select(User).where(User.email == email)):
                db.add(User(email=email, full_name=name, role=role,
                            hashed_password=hash_password(DEMO_PASSWORD)))
                print(f"Compte créé : {email} ({role})")
        db.commit()

        with open(produits, "rb") as f:
            print("Produits :", import_products(db, read_table(f, produits.name)))
        with open(fournisseurs, "rb") as f:
            print("Fournisseurs :", import_suppliers(db, read_table(f, fournisseurs.name)))
    finally:
        db.close()
    print(f"OK. Connexion avec un des comptes ci-dessus, mot de passe : {DEMO_PASSWORD}")


if __name__ == "__main__":
    main()
