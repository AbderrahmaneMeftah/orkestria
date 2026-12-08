# -*- coding: utf-8 -*-
"""
Tests Livraison 1 — OrkestrIA
Chaque resultat est recalculable a la main a partir des fichiers Excel.
"""

import sys
from pathlib import Path

import pandas as pd

DOSSIER_PYTHON = Path(__file__).resolve().parent
DOSSIER_PROJET = DOSSIER_PYTHON.parent
DOSSIER_DATA = DOSSIER_PROJET / "data"
sys.path.insert(0, str(DOSSIER_PYTHON))

from data_logic import read_excel, analyze_stock, COLONNES_PRODUITS, COLONNES_FOURNISSEURS

BASE = DOSSIER_DATA

ok, ko = [], []


def check(label, condition, detail=""):
    (ok if condition else ko).append(label)
    print(f"  [{'OK ' if condition else 'ECHEC'}] {label}" + (f"  -> {detail}" if detail else ""))


print("=" * 78)
print("TEST 1 — read_excel() sur produits.xlsx")
print("=" * 78)
prod = read_excel(BASE / "produits.xlsx")

check("10 produits lus", len(prod) == 10, f"lu = {len(prod)}")
check("colonnes exactes du Backend", list(prod.columns) == COLONNES_PRODUITS, str(list(prod.columns)))
check("aucune valeur nulle", prod[COLONNES_PRODUITS].notna().all().all())
check("types numeriques entiers", all(
    pd.api.types.is_integer_dtype(prod[c]) for c in ["current_stock", "safety_stock", "avg_weekly_sales"]
), str(prod.dtypes.to_dict()))
check("sku unique", prod["sku"].is_unique)
check("sku present comme colonne", "sku" in prod.columns)

print()
print("=" * 78)
print("TEST 2 — read_excel() sur fournisseurs.xlsx")
print("=" * 78)
fourn = read_excel(BASE / "fournisseurs.xlsx")

check("20 fournisseurs lus", len(fourn) == 20, f"lu = {len(fourn)}")
check("colonnes conformes suppliers", list(fourn.columns) == COLONNES_FOURNISSEURS, str(list(fourn.columns)))
check("is_priority est booleen", fourn["is_priority"].dtype == bool, str(fourn["is_priority"].dtype))
check("exactement 2 fournisseurs par produit",
      (fourn.groupby("sku").size() == 2).all(),
      str(fourn.groupby("sku").size().to_dict()))
check("aucun sku orphelin (tous presents dans produits.xlsx)",
      fourn["sku"].isin(prod["sku"]).all(),
      f"orphelins = {sorted(set(fourn['sku']) - set(prod['sku']))}")
check("exactement 1 fournisseur prioritaire par produit",
      (fourn.groupby("sku")["is_priority"].sum() == 1).all())

print()
print("=" * 78)
print("TEST 3 — analyze_stock() : produits sous stock de securite")
print("=" * 78)
alertes = analyze_stock(prod)

print(alertes.to_string(index=False))
print()

attendus = {"SKU-001": 40 - 60, "SKU-003": 30 - 50, "SKU-005": 90 - 120}  # -20, -20, -30
check("3 produits en alerte (conforme a la spec)", len(alertes) == 3, f"trouve = {len(alertes)}")
check("sku en alerte exacts", sorted(alertes["sku"]) == sorted(attendus), str(sorted(alertes["sku"])))
check("ecart = safety_stock - current_stock",
      all(r.ecart == -attendus[r.sku] for r in alertes.itertuples()),
      str(dict(zip(alertes["sku"], alertes["ecart"]))))
check("tri par gravite (ecart decroissant)",
      list(alertes["ecart"]) == sorted(alertes["ecart"], reverse=True),
      str(list(alertes["ecart"])))

# --- cas limite : SKU-007 a current == safety -> PAS en alerte
check("SKU-007 (60 == 60) NON en alerte (regle : ne pas descendre SOUS)",
      "SKU-007" not in set(alertes["sku"]))

# --- couverture recalculable a la main
couverture_attendue = {"SKU-005": round(90 / 300, 2), "SKU-001": round(40 / 120, 2), "SKU-003": round(30 / 90, 2)}
check("couverture = current_stock / avg_weekly_sales",
      all(abs(r.couverture - couverture_attendue[r.sku]) < 1e-9 for r in alertes.itertuples()),
      str(dict(zip(alertes["sku"], alertes["couverture"]))))

print()
print("=" * 78)
print("TEST 4 — read_excel() : gestion des erreurs")
print("=" * 78)

import tempfile, os
with tempfile.TemporaryDirectory() as tmp:
    # colonne manquante
    p = os.path.join(tmp, "produits.xlsx")
    prod.drop(columns=["safety_stock"]).to_excel(p, index=False)
    try:
        read_excel(p, type_fichier="produits")
        check("colonne manquante detectee", False)
    except ValueError as e:
        check("colonne manquante detectee", "safety_stock" in str(e), str(e)[:70])

    # sku duplique
    p = os.path.join(tmp, "produits.xlsx")
    pd.concat([prod[COLONNES_PRODUITS], prod[COLONNES_PRODUITS].head(1)]).to_excel(p, index=False)
    try:
        read_excel(p, type_fichier="produits")
        check("sku duplique detecte", False)
    except ValueError as e:
        check("sku duplique detecte", "dupliques" in str(e), str(e)[:70])

    # valeur numerique invalide
    bad = prod[COLONNES_PRODUITS].astype(object)   # on force l'objet pour ecrire un texte
    bad.loc[bad.index[0], "current_stock"] = "beaucoup"
    p = os.path.join(tmp, "produits.xlsx")
    bad.to_excel(p, index=False)
    try:
        read_excel(p, type_fichier="produits")
        check("valeur numerique invalide detectee", False)
    except ValueError as e:
        check("valeur numerique invalide detectee", "non numeriques" in str(e), str(e)[:70])

    # type de fichier non deduisible
    try:
        read_excel(os.path.join(tmp, "inconnu.xlsx"))
        check("type non deduisible -> erreur explicite", False)
    except ValueError as e:
        check("type non deduisible -> erreur explicite", "type_fichier" in str(e), str(e)[:60])

print()
print("=" * 78)
print(f"RESULTAT : {len(ok)} reussis / {len(ok) + len(ko)} — {len(ko)} echec(s)")
if ko:
    print("Echecs : " + ", ".join(ko))
print("=" * 78)
sys.exit(1 if ko else 0)
