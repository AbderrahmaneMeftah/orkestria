"""Load the business data from Excel (.xlsx) or CSV files with Pandas.

Expected files in the data folder (ai/data by default, or ORKESTRIA_DATA_DIR):
  produits.xlsx or produits.csv          (if both exist, the .xlsx wins)
  fournisseurs.xlsx or fournisseurs.csv
"""

from pathlib import Path

import pandas as pd

from . import config

PRODUITS_COLS = ["produit_id", "produit", "categorie", "unite", "stock_actuel",
                 "commandes_en_cours", "ventes_30j", "stock_securite"]
PRODUITS_NUM = ["stock_actuel", "commandes_en_cours", "ventes_30j", "stock_securite"]

FOURNISSEURS_COLS = ["produit_id", "fournisseur", "prix_unitaire", "delai_jours"]
FOURNISSEURS_NUM = ["prix_unitaire", "delai_jours"]


class DataError(ValueError):
    """The data file is missing or badly formatted."""


def _find(data_dir: Path, name: str) -> Path:
    for ext in (".xlsx", ".csv"):
        path = data_dir / f"{name}{ext}"
        if path.exists():
            return path
    raise DataError(f"Fichier introuvable: {data_dir / name}.xlsx ou .csv")


def _read(path: Path, cols: list[str], num_cols: list[str]) -> list[dict]:
    if path.suffix == ".xlsx":
        df = pd.read_excel(path, dtype={"produit_id": str})
    else:
        df = pd.read_csv(path, encoding="utf-8", dtype={"produit_id": str})

    df.columns = [str(c).strip().lower() for c in df.columns]
    missing = [c for c in cols if c not in df.columns]
    if missing:
        raise DataError(f"{path.name}: colonnes manquantes {missing}")

    df = df[cols].dropna(subset=["produit_id"])
    for c in num_cols:
        df[c] = pd.to_numeric(df[c], errors="coerce").fillna(0)
    for c in cols:
        if c not in num_cols:
            df[c] = df[c].astype(str).str.strip()
    return df.to_dict(orient="records")


def charger_donnees(data_dir: Path | str | None = None) -> tuple[list[dict], list[dict]]:
    """Return (produits, fournisseurs) as lists of plain dicts (JSON-friendly)."""
    data_dir = Path(data_dir) if data_dir else config.DATA_DIR
    produits = _read(_find(data_dir, "produits"), PRODUITS_COLS, PRODUITS_NUM)
    fournisseurs = _read(_find(data_dir, "fournisseurs"), FOURNISSEURS_COLS, FOURNISSEURS_NUM)
    # numpy numbers -> plain Python numbers (int when it is a whole number)
    for row in produits + fournisseurs:
        for k, v in row.items():
            if isinstance(v, float) and v.is_integer() and k != "prix_unitaire":
                row[k] = int(v)
            elif hasattr(v, "item"):
                row[k] = v.item()
    return produits, fournisseurs
