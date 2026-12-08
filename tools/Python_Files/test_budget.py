# -*- coding: utf-8 -*-
"""Tests de la fonction check_budget() pour OrkestrIA."""

import sys
from pathlib import Path

DOSSIER_PYTHON = Path(__file__).resolve().parent
sys.path.insert(0, str(DOSSIER_PYTHON))

from data_logic import check_budget


def verifier(condition, message):
    if not condition:
        raise AssertionError(message)
    print(f"[OK] {message}")


# --- Cas de succès ---
# 1. Montant de 10 000 DH : budget respecté.
r = check_budget(10000)
verifier(r["montant_total"] == 10000.0, "montant_total = 10000 DH")
verifier(r["budget_max"] == 20000.0, "budget_max par défaut = 20000 DH")
verifier(r["statut"] == "respecte", "budget respecté pour 10000 DH")
verifier(r["validation_requise"] is False, "aucune validation requise pour 10000 DH")
verifier(r["dépassement"] == 0.0, "aucun dépassement pour 10000 DH")

# 2. Montant de 20 000 DH : budget respecté (limite).
r = check_budget(20000)
verifier(r["montant_total"] == 20000.0, "montant_total = 20000 DH")
verifier(r["statut"] == "respecte", "budget respecté pour 20000 DH (limite)")
verifier(r["validation_requise"] is False, "aucune validation requise pour 20000 DH")
verifier(r["dépassement"] == 0.0, "aucun dépassement pour 20000 DH")

# 3. Montant de 20 500 DH : validation du responsable nécessaire.
r = check_budget(20500)
verifier(r["montant_total"] == 20500.0, "montant_total = 20500 DH")
verifier(r["statut"] == "dépassement", "statut dépassement pour 20500 DH")
verifier(r["validation_requise"] is True, "validation requise pour 20500 DH")
verifier(r["dépassement"] == 500.0, "dépassement de 500 DH")

# 4. Montant de 25 000 DH : validation du responsable nécessaire.
r = check_budget(25000)
verifier(r["montant_total"] == 25000.0, "montant_total = 25000 DH")
verifier(r["statut"] == "dépassement", "statut dépassement pour 25000 DH")
verifier(r["validation_requise"] is True, "validation requise pour 25000 DH")
verifier(r["dépassement"] == 5000.0, "dépassement de 5000 DH")

# 5. Montant nul : budget respecté.
r = check_budget(0)
verifier(r["montant_total"] == 0.0, "montant_total = 0 DH")
verifier(r["statut"] == "respecte", "budget respecté pour 0 DH")
verifier(r["validation_requise"] is False, "aucune validation requise pour 0 DH")
verifier(r["dépassement"] == 0.0, "aucun dépassement pour 0 DH")

# --- Cas d'erreur ---

# 6. Montant négatif : erreur.
try:
    check_budget(-100)
    raise AssertionError("Un montant négatif devrait lever ValueError")
except ValueError:
    verifier(True, "montant négatif -> ValueError")

# 7. Montant non numérique : erreur.
try:
    check_budget("1000")
    raise AssertionError("Un montant non numérique devrait lever TypeError")
except TypeError:
    verifier(True, "montant non numérique -> TypeError")

# 8. Budget maximal nul ou négatif : erreur.
try:
    check_budget(1000, budget_max=0)
    raise AssertionError("Un budget_max de 0 devrait lever ValueError")
except ValueError:
    verifier(True, "budget_max = 0 -> ValueError")

try:
    check_budget(1000, budget_max=-500)
    raise AssertionError("Un budget_max négatif devrait lever ValueError")
except ValueError:
    verifier(True, "budget_max négatif -> ValueError")

# 9. Valeur booléenne : erreur.
try:
    check_budget(True)
    raise AssertionError("Une valeur booléenne devrait lever TypeError")
except TypeError:
    verifier(True, "montant booléen -> TypeError")

try:
    check_budget(1000, budget_max=False)
    raise AssertionError("Un budget_max booléen devrait lever TypeError")
except TypeError:
    verifier(True, "budget_max booléen -> TypeError")

print("Tous les tests check_budget() sont reussis.")
