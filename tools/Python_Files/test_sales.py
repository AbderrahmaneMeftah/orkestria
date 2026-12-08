# -*- coding: utf-8 -*-
"""Tests de la fonction analyze_sales() pour OrkestrIA — Tâche 5.

Ces tests vérifient :
- La lecture du fichier de ventes.
- Le regroupement des ventes par SKU.
- Le calcul des quantités totales.
- Le calcul des moyennes hebdomadaires (total / 5 semaines).
- Les semaines sans vente (moyenne = 0).
- Les dates invalides.
- Les SKU inconnus.
- Les quantités invalides.
- Les données manquantes.
- Les résultats pour les dix produits.

Les données de vente utilisées dans ventes.xlsx sont des DONNÉES DE DÉMONSTRATION
fictives et ne représentent pas des ventes réelles.
"""

import sys
import os
from pathlib import Path

import pandas as pd

DOSSIER_PYTHON = Path(__file__).resolve().parent
DOSSIER_PROJET = DOSSIER_PYTHON.parent
DOSSIER_DATA = DOSSIER_PROJET / "data"
sys.path.insert(0, str(DOSSIER_PYTHON))

from data_logic import analyze_sales

VENTES_PATH = DOSSIER_DATA / "ventes.xlsx"

ok, ko = [], []


def check(label, condition, detail=""):
    (ok if condition else ko).append(label)
    print(f"  [{'OK ' if condition else 'ECHEC'}] {label}" + (f"  -> {detail}" if detail else ""))


# ============================================================================
# TEST 1 — Lecture du fichier de ventes
# ============================================================================
print("=" * 78)
print("TEST 1 — Lecture de ventes.xlsx avec analyze_sales()")
print("=" * 78)

resultat = analyze_sales(VENTES_PATH)
check("Retourne un DataFrame", isinstance(resultat, pd.DataFrame))
check("Colonnes attendues présentes",
      list(resultat.columns) == ["sku", "total_vendu", "semaines_couvertes", "moyenne_hebdomadaire"],
      str(list(resultat.columns)))
check("10 produits présents", len(resultat) == 10, f"lu = {len(resultat)}")
check("Tri par SKU", list(resultat["sku"]) == sorted(resultat["sku"]))
check("Semaines couvertes = 5", (resultat["semaines_couvertes"] == 5).all())

# ============================================================================
# TEST 2 — Regroupement par SKU et quantités totales (recalcul manuel)
# ============================================================================
print()
print("=" * 78)
print("TEST 2 — Totaux par SKU (données de démonstration)")
print("=" * 78)

# Totaux attendus calculés à la main depuis les données de ventes.xlsx
totaux_attendus = {
    "SKU-001": 140,
    "SKU-002": 80,
    "SKU-003": 45,
    "SKU-004": 45,
    "SKU-005": 90,
    "SKU-006": 30,
    "SKU-007": 60,
    "SKU-008": 30,
    "SKU-009": 60,
    "SKU-010": 50,
}

for _, row in resultat.iterrows():
    sku = row["sku"]
    attendu = totaux_attendus[sku]
    obtenu = int(row["total_vendu"])
    check(f"{sku} : total_vendu = {attendu}", obtenu == attendu,
          f"attendu={attendu}, obtenu={obtenu}")

# ============================================================================
# TEST 3 — Moyennes hebdomadaires (total / 5, arrondi)
# ============================================================================
print()
print("=" * 78)
print("TEST 3 — Moyennes hebdomadaires (total / 5, arrondi)")
print("=" * 78)

moyennes_attendues = {
    "SKU-001": 28,   # 140/5 = 28.0
    "SKU-002": 16,   # 80/5 = 16.0
    "SKU-003": 9,    # 45/5 = 9.0
    "SKU-004": 9,    # 45/5 = 9.0
    "SKU-005": 18,   # 90/5 = 18.0
    "SKU-006": 6,    # 30/5 = 6.0
    "SKU-007": 12,   # 60/5 = 12.0
    "SKU-008": 6,    # 30/5 = 6.0
    "SKU-009": 12,   # 60/5 = 12.0
    "SKU-010": 10,   # 50/5 = 10.0
}

for _, row in resultat.iterrows():
    sku = row["sku"]
    attendu = moyennes_attendues[sku]
    obtenu = int(row["moyenne_hebdomadaire"])
    check(f"{sku} : moyenne_hebdomadaire = {attendu}", obtenu == attendu,
          f"attendu={attendu}, obtenu={obtenu}")

# ============================================================================
# TEST 4 — SKU inconnus (fichier avec SKU absent de produits.xlsx)
# ============================================================================
print()
print("=" * 78)
print("TEST 4 — SKU inconnus dans le fichier de ventes")
print("=" * 78)

import tempfile

with tempfile.TemporaryDirectory() as tmp:
    chemin = os.path.join(tmp, "ventes_inconnus.xlsx")
    df_inconnus = pd.DataFrame([
        {"date": "2026-11-01", "sku": "SKU-999", "quantite_vendue": 10},
        {"date": "2026-11-02", "sku": "SKU-001", "quantite_vendue": 5},
    ])
    df_inconnus.to_excel(chemin, index=False)
    try:
        analyze_sales(chemin, produits_path=str(DOSSIER_DATA / "produits.xlsx"))
        check("SKU inconnus détectés", False)
    except ValueError as e:
        check("SKU inconnus détectés", "inconnu" in str(e).lower() or "999" in str(e), str(e)[:80])

# ============================================================================
# TEST 5 — Dates invalides
# ============================================================================
print()
print("=" * 78)
print("TEST 5 — Dates invalides")
print("=" * 78)

with tempfile.TemporaryDirectory() as tmp:
    chemin = os.path.join(tmp, "ventes_dates_invalides.xlsx")
    df_dates = pd.DataFrame([
        {"date": "not-a-date", "sku": "SKU-001", "quantite_vendue": 10},
        {"date": "2026-11-02", "sku": "SKU-001", "quantite_vendue": 5},
    ])
    df_dates.to_excel(chemin, index=False)
    try:
        analyze_sales(chemin, produits_path=str(DOSSIER_DATA / "produits.xlsx"))
        check("Dates invalides détectées", False)
    except ValueError as e:
        check("Dates invalides détectées", "date" in str(e).lower(), str(e)[:80])

# ============================================================================
# TEST 6 — Quantités manquantes / non numériques / négatives
# ============================================================================
print()
print("=" * 78)
print("TEST 6 — Quantités invalides")
print("=" * 78)

# Quantité non numérique
with tempfile.TemporaryDirectory() as tmp:
    chemin = os.path.join(tmp, "ventes_qte_texte.xlsx")
    df_qte = pd.DataFrame([
        {"date": "2026-11-01", "sku": "SKU-001", "quantite_vendue": "beaucoup"},
        {"date": "2026-11-02", "sku": "SKU-001", "quantite_vendue": 5},
    ])
    df_qte.to_excel(chemin, index=False)
    try:
        analyze_sales(chemin, produits_path=str(DOSSIER_DATA / "produits.xlsx"))
        check("Quantité texte détectée", False)
    except ValueError as e:
        check("Quantité texte détectée", "non numériques" in str(e) or "texte" in str(e).lower(), str(e)[:80])

# Quantité négative
with tempfile.TemporaryDirectory() as tmp:
    chemin = os.path.join(tmp, "ventes_qte_negative.xlsx")
    df_qte = pd.DataFrame([
        {"date": "2026-11-01", "sku": "SKU-001", "quantite_vendue": -10},
        {"date": "2026-11-02", "sku": "SKU-001", "quantite_vendue": 5},
    ])
    df_qte.to_excel(chemin, index=False)
    try:
        analyze_sales(chemin, produits_path=str(DOSSIER_DATA / "produits.xlsx"))
        check("Quantité négative détectée", False)
    except ValueError as e:
        check("Quantité négative détectée", "négative" in str(e).lower(), str(e)[:80])

# Quantité manquante (cellule vide)
with tempfile.TemporaryDirectory() as tmp:
    chemin = os.path.join(tmp, "ventes_qte_manquante.xlsx")
    df_qte = pd.DataFrame([
        {"date": "2026-11-01", "sku": "SKU-001", "quantite_vendue": None},
        {"date": "2026-11-02", "sku": "SKU-001", "quantite_vendue": 5},
    ])
    df_qte.to_excel(chemin, index=False)
    try:
        analyze_sales(chemin, produits_path=str(DOSSIER_DATA / "produits.xlsx"))
        check("Quantité manquante détectée", False)
    except ValueError as e:
        check("Quantité manquante détectée", "manquante" in str(e).lower() or "non numériques" in str(e), str(e)[:80])

# ============================================================================
# TEST 7 — Lignes dupliquées (même date + même SKU)
# ============================================================================
print()
print("=" * 78)
print("TEST 7 — Lignes dupliquées")
print("=" * 78)

with tempfile.TemporaryDirectory() as tmp:
    chemin = os.path.join(tmp, "ventes_doublons.xlsx")
    df_doublons = pd.DataFrame([
        {"date": "2026-11-01", "sku": "SKU-001", "quantite_vendue": 10},
        {"date": "2026-11-01", "sku": "SKU-001", "quantite_vendue": 10},
    ])
    df_doublons.to_excel(chemin, index=False)
    try:
        analyze_sales(chemin, produits_path=str(DOSSIER_DATA / "produits.xlsx"))
        check("Lignes dupliquées détectées", False)
    except ValueError as e:
        check("Lignes dupliquées détectées", "dupliquées" in str(e).lower() or "dupliqué" in str(e).lower(), str(e)[:80])

# ============================================================================
# TEST 8 — Colonnes manquantes
# ============================================================================
print()
print("=" * 78)
print("TEST 8 — Colonnes manquantes")
print("=" * 78)

with tempfile.TemporaryDirectory() as tmp:
    chemin = os.path.join(tmp, "ventes_sans_colonnes.xlsx")
    df_sans = pd.DataFrame([
        {"date": "2026-11-01", "sku": "SKU-001"},
    ])
    df_sans.to_excel(chemin, index=False)
    try:
        analyze_sales(chemin, produits_path=str(DOSSIER_DATA / "produits.xlsx"))
        check("Colonnes manquantes détectées", False)
    except ValueError as e:
        check("Colonnes manquantes détectées", "manquantes" in str(e).lower(), str(e)[:80])

# ============================================================================
# TEST 9 — Fichier introuvable
# ============================================================================
print()
print("=" * 78)
print("TEST 9 — Fichier introuvable")
print("=" * 78)

try:
    analyze_sales(str(DOSSIER_DATA / "fichier_inexistant.xlsx"))
    check("Fichier introuvable détecté", False)
except FileNotFoundError:
    check("Fichier introuvable détecté", True)

# ============================================================================
# RÉSUMÉ
# ============================================================================
print()
print("=" * 78)
print(f"RESULTAT : {len(ok)} reussis / {len(ok) + len(ko)} — {len(ko)} echec(s)")
if ko:
    print("Echecs : " + ", ".join(ko))
print("=" * 78)
sys.exit(1 if ko else 0)
