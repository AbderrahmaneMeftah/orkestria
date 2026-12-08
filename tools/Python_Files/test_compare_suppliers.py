# -*- coding: utf-8 -*-
"""Tests de compare_suppliers() pour OrkestrIA."""

import sys
from pathlib import Path

import pandas as pd

DOSSIER_PYTHON = Path(__file__).resolve().parent
DOSSIER_PROJET = DOSSIER_PYTHON.parent
DOSSIER_DATA = DOSSIER_PROJET / "data"
sys.path.insert(0, str(DOSSIER_PYTHON))

from data_logic import compare_suppliers, read_excel


def verifier(condition, message):
    if not condition:
        raise AssertionError(message)
    print(f"[OK] {message}")


fournisseurs = read_excel(DOSSIER_DATA / "fournisseurs.xlsx")

# 1. Le moins cher eligible est choisi, sans retenir un delai > 3.
cas_principal = pd.DataFrame([
    {"sku": "SKU-TEST", "name": "A", "unit_price": 4500, "delivery_days": 2, "is_priority": True},
    {"sku": "SKU-TEST", "name": "B", "unit_price": 4250, "delivery_days": 5, "is_priority": False},
    {"sku": "SKU-TEST", "name": "C", "unit_price": 4400, "delivery_days": 3, "is_priority": False},
])
r = compare_suppliers("SKU-TEST", cas_principal)
verifier(r["status"] == "ok", "un fournisseur eligible est trouve")
verifier(r["supplier"]["name"] == "C", "le moins cher eligible est choisi")
verifier(r["supplier"]["delivery_days"] <= 3, "le delai maximal de 3 jours est respecte")
verifier(r["supplier"]["name"] != "B", "un fournisseur a 5 jours est rejete meme moins cher")

# 2. Aucun fournisseur eligible.
tous_lents = fournisseurs[fournisseurs["sku"] == "SKU-001"].copy()
tous_lents["delivery_days"] = 4
r = compare_suppliers("SKU-001", tous_lents)
verifier(r["status"] == "aucun_fournisseur_eligible", "aucun fournisseur eligible est signale")
verifier(r["supplier"] is None, "aucun fournisseur non eligible n'est retourne")

# 3. Aucun fournisseur pour le SKU demande.
r = compare_suppliers("SKU-INEXISTANT", fournisseurs)
verifier(r["status"] == "aucun_fournisseur", "un SKU sans fournisseur est signale")
verifier(r["supplier"] is None, "aucun fournisseur d'un autre SKU n'est selectionne")

# 4. Cas limites de donnees incorrectes.
try:
    compare_suppliers("SKU-TEST", cas_principal.drop(columns=["delivery_days"]))
except ValueError as exc:
    verifier("colonnes manquantes" in str(exc), "une colonne obligatoire manquante leve ValueError")
else:
    raise AssertionError("Une colonne manquante devait lever ValueError")

cas_invalide = cas_principal.copy()
cas_invalide.loc[0, "unit_price"] = "inconnu"
try:
    compare_suppliers("SKU-TEST", cas_invalide)
except ValueError as exc:
    verifier("donnees invalides" in str(exc), "un prix non numerique leve ValueError")
else:
    raise AssertionError("Un prix non numerique devait lever ValueError")

try:
    compare_suppliers("SKU-TEST", "pas un DataFrame")
except TypeError:
    verifier(True, "un objet qui n'est pas un DataFrame leve TypeError")
else:
    raise AssertionError("Un objet non DataFrame devait lever TypeError")

print("Tous les tests compare_suppliers() sont reussis.")
