# -*- coding: utf-8 -*-
"""Tests de create_order_draft() pour OrkestrIA.

Les identifiants utilises ici sont des fixtures de test uniquement. Ils ne
representent pas des identifiants reels de la base Backend.
"""

import sys
from pathlib import Path

DOSSIER_PYTHON = Path(__file__).resolve().parent
sys.path.insert(0, str(DOSSIER_PYTHON))

from data_logic import check_budget, create_order_draft


PRODUIT = {
    "id": 101,  # fixture de test, pas un ID Backend pretendu reel
    "sku": "SKU-TEST-001",
    "name": "Produit de test",
}

FOURNISSEUR = {
    "id": 501,  # fixture de test, pas un ID Backend pretendu reel
    "product_id": 101,
    "name": "Fournisseur de test",
    "unit_price": 45.0,
    "delivery_days": 2,
    "is_priority": True,
}


def verifier(condition, message):
    if not condition:
        raise AssertionError(message)
    print(f"[OK] {message}")


def erreur_attendue(exception_type, fonction, message):
    try:
        fonction()
    except exception_type:
        print(f"[OK] {message}")
    else:
        raise AssertionError(message)


# 1-4. Commande avec budget respecte et coherence des champs orders.
draft = create_order_draft(PRODUIT, FOURNISSEUR, 100)
verifier(draft["product_id"] == PRODUIT["id"], "product_id vient du produit fourni")
verifier(draft["supplier_id"] == FOURNISSEUR["id"], "supplier_id vient du fournisseur fourni")
verifier(draft["quantity"] == 100, "quantity est conservee")
verifier(draft["unit_price"] == 45.0, "unit_price vient du fournisseur fourni")
verifier(draft["total_amount"] == 4500.0, "total_amount = quantity * unit_price")
verifier(draft["delivery_days"] == 2, "delivery_days est conserve")
verifier(draft["status"] == "brouillon", "budget respecte -> statut brouillon")
verifier(
    draft["budget_check"] == check_budget(4500.0),
    "budget_check conserve exactement le resultat de check_budget",
)

# 5. Depassement : validation requise, sans rejet automatique.
draft_a_valider = create_order_draft(PRODUIT, FOURNISSEUR, 500)
verifier(draft_a_valider["total_amount"] == 22500.0, "total_amount du cas depassement est correct")
verifier(draft_a_valider["status"] == "a_valider", "budget depasse -> statut a_valider")
verifier(
    draft_a_valider["budget_check"]["validation_requise"] is True,
    "budget depasse -> validation requise",
)
verifier(draft_a_valider["budget_check"]["dépassement"] == 2500.0, "depassement de 2500 DH conserve")

# 6. Coherence produit / fournisseur.
fournisseur_autre_produit = {**FOURNISSEUR, "product_id": 999}
erreur_attendue(
    ValueError,
    lambda: create_order_draft(PRODUIT, fournisseur_autre_produit, 100),
    "fournisseur rattache a un autre produit -> ValueError",
)

# 7. Quantite nulle, negative et booleenne.
for valeur in (0, -1):
    erreur_attendue(
        ValueError,
        lambda valeur=valeur: create_order_draft(PRODUIT, FOURNISSEUR, valeur),
        f"quantity={valeur} -> ValueError",
    )
erreur_attendue(
    TypeError,
    lambda: create_order_draft(PRODUIT, FOURNISSEUR, True),
    "quantity booleenne -> TypeError",
)

# 8. Prix negatif, non numerique et booleen.
for prix, exception_type in ((-1, ValueError), ("inconnu", TypeError), (True, TypeError)):
    fournisseur = {**FOURNISSEUR, "unit_price": prix}
    erreur_attendue(
        exception_type,
        lambda fournisseur=fournisseur: create_order_draft(PRODUIT, fournisseur, 1),
        f"unit_price={prix!r} -> {exception_type.__name__}",
    )

# 9. Identifiant produit manquant.
erreur_attendue(
    ValueError,
    lambda: create_order_draft({"sku": "SKU-TEST-001"}, FOURNISSEUR, 1),
    "product.id absent -> ValueError",
)

# 10. Identifiant fournisseur manquant.
fournisseur_sans_id = {k: v for k, v in FOURNISSEUR.items() if k != "id"}
erreur_attendue(
    ValueError,
    lambda: create_order_draft(PRODUIT, fournisseur_sans_id, 1),
    "supplier.id absent -> ValueError",
)

# 11. Delai invalide : negatif, trop long et booleen.
for delai, exception_type in ((-1, ValueError), (4, ValueError), (True, TypeError)):
    fournisseur = {**FOURNISSEUR, "delivery_days": delai}
    erreur_attendue(
        exception_type,
        lambda fournisseur=fournisseur: create_order_draft(PRODUIT, fournisseur, 1),
        f"delivery_days={delai!r} -> {exception_type.__name__}",
    )

# 12. Identifiants manquants et invalides : aucun ID n'est fabrique.
erreur_attendue(
    ValueError,
    lambda: create_order_draft({**PRODUIT, "id": 0}, FOURNISSEUR, 1),
    "product.id nul -> ValueError",
)
erreur_attendue(
    ValueError,
    lambda: create_order_draft(PRODUIT, {**FOURNISSEUR, "id": 0}, 1),
    "supplier.id nul -> ValueError",
)

print("Tous les tests create_order_draft() sont reussis.")
