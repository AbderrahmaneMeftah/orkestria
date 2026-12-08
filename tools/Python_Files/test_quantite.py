# -*- coding: utf-8 -*-
"""
Tests Livraison 1 (suite) — calculate_quantity()
Chaque quantite est recalculable a la main.
"""

import sys
from pathlib import Path

import pandas as pd

DOSSIER_PYTHON = Path(__file__).resolve().parent
DOSSIER_PROJET = DOSSIER_PYTHON.parent
DOSSIER_DATA = DOSSIER_PROJET / "data"
sys.path.insert(0, str(DOSSIER_PYTHON))

from data_logic import read_excel, analyze_stock, calculate_quantity

BASE = DOSSIER_DATA

ok, ko = [], []


def check(label, condition, detail=""):
    (ok if condition else ko).append(label)
    print(f"  [{'OK ' if condition else 'ECHEC'}] {label}" + (f"  -> {detail}" if detail else ""))


prod = read_excel(BASE / "produits.xlsx")
p = {r.sku: r for r in prod.itertuples()}

print("=" * 78)
print("TEST 1 — quantites pour 1 semaine (table complete)")
print("=" * 78)

attendus_1sem = {
    # sku       : (ventes, securite, actuel, quantite attendue)
    "SKU-001": (120, 60,  40,  140),   # 120*1 + 60 -  40 = 140
    "SKU-002": (200, 80, 150,  130),   # 200*1 + 80 - 150 = 130
    "SKU-003": ( 90, 50,  30,  110),   #  90*1 + 50 -  30 = 110
    "SKU-004": (150,100, 200,   50),   # 150*1 +100 - 200 =  50
    "SKU-005": (300,120,  90,  330),   # 300*1 +120 -  90 = 330
    "SKU-006": (130, 70, 110,   90),   # 130*1 + 70 - 110 =  90
    "SKU-007": ( 80, 60,  60,   80),   #  80*1 + 60 -  60 =  80
    "SKU-008": (600,200, 500,  300),   # 600*1 +200 - 500 = 300
    "SKU-009": ( 70, 55,  70,   55),   #  70*1 + 55 -  70 =  55
    "SKU-010": (160, 90, 130,  120),   # 160*1 + 90 - 130 = 120
}

lignes = []
for sku, (ventes, secu, actuel, attendu) in attendus_1sem.items():
    obtenu = calculate_quantity(p[sku], semaines=1)
    lignes.append((sku, ventes, secu, actuel, attendu, obtenu))

print(f"{'sku':<9}{'ventes':>7}{'securite':>10}{'actuel':>8}{'attendu':>9}{'obtenu':>8}  OK")
for sku, v, s, a, att, obt in lignes:
    print(f"{sku:<9}{v:>7}{s:>10}{a:>8}{att:>9}{obt:>8}  {'oui' if att == obt else 'NON'}")

check("10/10 quantites conformes au calcul manuel",
      all(att == obt for _, _, _, _, att, obt in lignes),
      f"total attendu = {sum(x[4] for x in lignes)}")

print()
print("=" * 78)
print("TEST 2 — propriete de conservation du stock de securite")
print("=" * 78)
print("  Apres commande puis vente sur `semaines` : current + qte - ventes*semaines == safety")

for sku, (ventes, secu, actuel, _) in attendus_1sem.items():
    q = calculate_quantity(p[sku], semaines=1)
    final = actuel + q - ventes * 1
    check(f"{sku} : stock final = stock de securite", final == secu, f"{actuel} + {q} - {ventes} = {final} (safety={secu})")

print()
print("=" * 78)
print("TEST 3 — le plancher a 0")
print("=" * 78)

# SKU-008 est largement surstocke : a 0 semaine, aucun besoin
q = calculate_quantity(p["SKU-008"], semaines=0)
check("SKU-008, 0 semaine -> 0 (surstock)", q == 0, f"obtenu = {q}")

# produit synthetique : stock tres au-dessus du besoin
surstock = {"avg_weekly_sales": 10, "safety_stock": 50, "current_stock": 500}
q = calculate_quantity(surstock, semaines=1)
check("produit synthetique surstocke -> 0", q == 0, f"10*1 + 50 - 500 = -440 -> {q}")

# resultat exactement nul
pile = {"avg_weekly_sales": 10, "safety_stock": 50, "current_stock": 60}
q = calculate_quantity(pile, semaines=1)
check("besoin exactement nul -> 0", q == 0, f"10*1 + 50 - 60 = 0 -> {q}")

print()
print("=" * 78)
print("TEST 4 — cas limites et erreurs")
print("=" * 78)

# 0 semaine, stock sous securite : on commande le trou
q = calculate_quantity(p["SKU-001"], semaines=0)
check("SKU-001, 0 semaine -> comble le trou (60-40=20)", q == 20, f"obtenu = {q}")

# arrondi superieur
dec = {"avg_weekly_sales": 10.5, "safety_stock": 5, "current_stock": 0}
q = calculate_quantity(dec, semaines=1)
check("arrondi au superieur (15.5 -> 16)", q == 16, f"obtenu = {q}")
check("le retour est bien un int", isinstance(q, int), type(q).__name__)

# 2 semaines
q = calculate_quantity(p["SKU-001"], semaines=2)
check("SKU-001, 2 semaines -> 260 (240+60-40)", q == 260, f"obtenu = {q}")

# commandes en cours
q = calculate_quantity(p["SKU-005"], semaines=1, commandes_en_cours=100)
check("SKU-005 avec 100 deja en cours -> 230 (330-100)", q == 230, f"obtenu = {q}")

# commandes en cours superieures au besoin -> 0
q = calculate_quantity(p["SKU-005"], semaines=1, commandes_en_cours=1000)
check("commandes en cours > besoin -> 0", q == 0, f"obtenu = {q}")

# dict et Series donnent le meme resultat
series = prod[prod["sku"] == "SKU-005"].iloc[0]
check("dict et Series pandas -> meme resultat",
      calculate_quantity(dict(series), 1) == calculate_quantity(series, 1) == 330)

# erreurs
for label, appel in [
    ("semaines negatif -> ValueError", lambda: calculate_quantity(p["SKU-001"], -1)),
    ("semaines non numerique -> ValueError", lambda: calculate_quantity(p["SKU-001"], "deux")),
    ("champ manquant -> ValueError", lambda: calculate_quantity({"safety_stock": 10, "current_stock": 5}, 1)),
    ("commandes_en_cours negatif -> ValueError", lambda: calculate_quantity(p["SKU-001"], 1, -5)),
]:
    try:
        appel()
        check(label, False, "aucune exception")
    except ValueError as e:
        check(label, True, str(e)[:58])

print()
print("=" * 78)
print("TEST 5 — complementarite avec analyze_stock()")
print("=" * 78)

alertes = set(analyze_stock(prod)["sku"])
q7 = calculate_quantity(p["SKU-007"], semaines=1)

check("SKU-007 n'est PAS dans analyze_stock (60 n'est pas < 60)",
      "SKU-007" not in alertes)
check("...mais calculate_quantity demande quand meme 80 unites",
      q7 == 80, f"obtenu = {q7}")
print("  -> Les deux fonctions repondent a deux questions differentes :")
print("     analyze_stock      = qui est SOUS le seuil aujourd'hui ?")
print("     calculate_quantity = combien commander pour tenir N semaines ?")

print()
print("=" * 78)
print(f"RESULTAT : {len(ok)} reussis / {len(ok) + len(ko)} — {len(ko)} echec(s)")
if ko:
    print("Echecs : " + ", ".join(ko))
print("=" * 78)
sys.exit(1 if ko else 0)
