"""Excel / CSV import that accepts incomplete files.

A bad cell never stops the import: the row is kept, the problem is written in data_issues
and shown to the user. Missing value of a product already in the database -> we keep the old
value; new product -> 0. Same sku twice -> the last row wins, and we say so.
"""

import difflib

import pandas as pd
from sqlalchemy import select, update
from sqlalchemy.orm import Session

from app.models.product import Product
from app.models.supplier import Supplier
from app.models.v2 import DataIssue, WeeklySale

PRODUCT_COLUMNS = ["sku", "name", "current_stock", "safety_stock", "avg_weekly_sales"]
SUPPLIER_COLUMNS = ["name", "sku", "unit_price", "delivery_days", "is_priority"]
SALES_COLUMNS = ["sku", "week", "quantity"]
FIELD_LABELS = {"current_stock": "stock", "safety_stock": "stock de sécurité", "avg_weekly_sales": "ventes par semaine",
                "unit_price": "prix", "delivery_days": "délai"}


def read_table(file_obj, filename: str) -> pd.DataFrame:
    name = filename.lower()
    if name.endswith(".csv"):
        # sep=None : détecte automatiquement "," ou ";" (Excel en français utilise ";")
        return pd.read_csv(file_obj, sep=None, engine="python", encoding="utf-8-sig")
    if name.endswith(".xlsx"):
        return pd.read_excel(file_obj)
    raise ValueError("Format non supporté : utilisez un fichier .csv ou .xlsx")


def _colonnes(df: pd.DataFrame, attendues: list[str]) -> pd.DataFrame:
    df = df.copy()
    df.columns = [str(c).strip().lower() for c in df.columns]
    missing = [c for c in attendues if c not in df.columns]
    if missing:
        raise ValueError(f"Colonnes manquantes : {', '.join(missing)}")
    return df


def _texte(value) -> str:
    return "" if pd.isna(value) else str(value).strip()


def _nombre(value) -> tuple[float | None, str | None]:
    """(number, problem). "12,5" and "1 200" are accepted. problem = manquant / invalide."""
    if _texte(value) == "":
        return None, "manquant"
    try:
        n = float(str(value).replace("\u202f", "").replace("\xa0", "").replace(" ", "").replace(",", "."))
    except ValueError:
        return None, "invalide"
    return (n, None) if 0 <= n < 1e9 else (None, "invalide")


class _Problemes:
    def __init__(self, db: Session, source: str):
        self.db, self.source, self.messages = db, source, []

    def add(self, kind: str, message: str, sku: str | None = None, field: str | None = None) -> None:
        self.messages.append({"kind": kind, "sku": sku, "field": field, "message": message})
        self.db.add(DataIssue(source=self.source, sku=sku, kind=kind, field=field, message=message))


def _resoudre(db: Session, sku: str, field: str) -> None:
    """A good value arrived: the old problem on this cell is over."""
    db.execute(update(DataIssue).where(DataIssue.sku == sku, DataIssue.field == field).values(resolved=True))


def import_products(db: Session, df: pd.DataFrame, source: str = "fichier") -> dict:
    df = _colonnes(df, PRODUCT_COLUMNS)
    pb = _Problemes(db, source)
    created, updated = 0, 0
    vus: dict[str, tuple] = {}

    for i, row in df.iterrows():
        sku, name = _texte(row["sku"]), _texte(row["name"])
        if not sku:
            if name:
                pb.add("manquant", f"Ligne {i + 2} : « {name} » n'a pas de référence (sku), ligne ignorée")
            continue
        product = db.scalar(select(Product).where(Product.sku == sku))
        if not name and not product:
            pb.add("manquant", f"Ligne {i + 2} : {sku} n'a pas de nom, ligne ignorée", sku)
            continue
        name = name or product.name

        contenu = tuple(_texte(row[c]) for c in PRODUCT_COLUMNS)
        if sku in vus:
            pb.add("doublon", f"{sku} ({name}) est deux fois dans le fichier"
                   + (" avec les mêmes valeurs" if vus[sku] == contenu else " : la dernière ligne est gardée"), sku)
        vus[sku] = contenu

        values: dict = {"name": name}
        for field in ("current_stock", "safety_stock", "avg_weekly_sales"):
            n, probleme = _nombre(row[field])
            if probleme:
                garde = getattr(product, field) if product else 0
                _resoudre(db, sku, field)  # replaced by the new problem below
                pb.add(probleme, f"{name} : {FIELD_LABELS[field]} {probleme}, "
                       + (f"ancienne valeur gardée ({garde:g})" if product else "0 en attendant"), sku, field)
                n = garde
            else:
                _resoudre(db, sku, field)
            values[field] = float(n) if field == "avg_weekly_sales" else int(n)

        if product:
            for key, val in values.items():
                setattr(product, key, val)
            updated += 1
        else:
            db.add(Product(sku=sku, **values))
            created += 1
        db.flush()

    # Same product under two references ("Huile Lesieur 5L" / "Huile lesieur 5 L")
    tous = [(p.sku, p.name, "".join(p.name.lower().split())) for p in db.scalars(select(Product))]
    if len(tous) <= 1000:  # pairwise comparison, too slow on the 4 303-product file
        for sku in vus:
            moi = next((t for t in tous if t[0] == sku), None)
            for autre in tous:
                if not moi or autre[0] == sku or (autre[0] in vus and autre[0] < sku):
                    continue
                chiffres = [c for c in moi[2] if c.isdigit()] == [c for c in autre[2] if c.isdigit()]
                if chiffres and difflib.SequenceMatcher(None, moi[2], autre[2]).ratio() >= 0.9:
                    pb.add("doublon", f"Doublon possible : {sku} « {moi[1]} » et {autre[0]} « {autre[1]} »", sku)

    db.commit()
    return {"created": created, "updated": updated, "total": created + updated, "issues": pb.messages}


def _to_bool(value) -> bool:
    return str(value).strip().lower() in ("true", "1", "1.0", "oui", "yes", "vrai", "x")


def import_suppliers(db: Session, df: pd.DataFrame, source: str = "fichier") -> dict:
    df = _colonnes(df, SUPPLIER_COLUMNS)
    pb = _Problemes(db, source)
    created, updated = 0, 0
    unknown_skus = set()

    for i, row in df.iterrows():
        sku, name = _texte(row["sku"]), _texte(row["name"])
        if not sku or not name:
            if sku or name:
                pb.add("manquant", f"Ligne {i + 2} : fournisseur ou référence manquant, ligne ignorée")
            continue
        product = db.scalar(select(Product).where(Product.sku == sku))
        if not product:
            unknown_skus.add(sku)
            continue

        supplier = db.scalar(
            select(Supplier).where(Supplier.name == name, Supplier.product_id == product.id)
        )
        values = {"is_priority": _to_bool(row["is_priority"])}
        incomplet = False
        for field in ("unit_price", "delivery_days"):
            n, probleme = _nombre(row[field])
            if probleme or (field == "unit_price" and n == 0):
                probleme = probleme or "invalide"
                incomplet = incomplet or supplier is None
                pb.add(probleme, f"{product.name} chez {name} : {FIELD_LABELS[field]} {probleme}, "
                       + (f"ancienne valeur gardée ({getattr(supplier, field):g})" if supplier
                          else "offre non utilisée"), sku, f"{field}:{name}"[:50])
                continue
            _resoudre(db, sku, f"{field}:{name}"[:50])
            values[field] = float(n) if field == "unit_price" else int(n)
        if incomplet:
            continue  # an offer without price or delay cannot be compared

        if supplier:
            for key, val in values.items():
                setattr(supplier, key, val)
            updated += 1
        else:
            db.add(Supplier(name=name, product_id=product.id, **values))
            created += 1
        db.flush()

    db.commit()
    return {
        "created": created,
        "updated": updated,
        "total": created + updated,
        "unknown_skus": sorted(unknown_skus),
        "issues": pb.messages,
    }


def import_sales(db: Session, df: pd.DataFrame, source: str = "fichier") -> dict:
    """Weekly sales (sku, week like 2026-S50, quantity). The average of the last 4 weeks
    becomes avg_weekly_sales, so the quantities follow the real sales."""
    df = _colonnes(df, SALES_COLUMNS)
    pb = _Problemes(db, source)
    connus = {p.sku: p for p in db.scalars(select(Product))}
    unknown_skus, touches = set(), set()
    created, updated = 0, 0
    for i, row in df.iterrows():
        sku, week = _texte(row["sku"]), _texte(row["week"])
        if sku not in connus:
            if sku:
                unknown_skus.add(sku)
            continue
        n, probleme = _nombre(row["quantity"])
        if probleme or not week:
            pb.add(probleme or "manquant", f"Ligne {i + 2} : ventes de {connus[sku].name} non lues, semaine ignorée", sku, "sales")
            continue
        vente = db.scalar(select(WeeklySale).where(WeeklySale.sku == sku, WeeklySale.week == week))
        if vente:
            vente.quantity = n
            updated += 1
        else:
            db.add(WeeklySale(sku=sku, week=week, quantity=n))
            created += 1
        db.flush()
        touches.add(sku)
    for sku in touches:
        dernieres = db.scalars(select(WeeklySale.quantity).where(WeeklySale.sku == sku)
                               .order_by(WeeklySale.week.desc()).limit(4)).all()
        if len(dernieres) == 4:
            connus[sku].avg_weekly_sales = sum(dernieres) / 4
    db.commit()
    return {"created": created, "updated": updated, "total": created + updated,
            "unknown_skus": sorted(unknown_skus), "issues": pb.messages}
