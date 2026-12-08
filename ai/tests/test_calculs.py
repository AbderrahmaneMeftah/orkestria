from orkestria import calculs

PRODUIT = {"produit_id": "P1", "produit": "Sucre 1kg", "categorie": "sucre", "unite": "paquet",
           "stock_actuel": 15, "commandes_en_cours": 20, "ventes_30j": 450, "stock_securite": 30}
OFFRES = [
    {"produit_id": "P1", "fournisseur": "Distri Atlas", "prix_unitaire": 7.2, "delai_jours": 2},
    {"produit_id": "P1", "fournisseur": "Souss Grossiste", "prix_unitaire": 6.8, "delai_jours": 5},
]


def test_quantite():
    # 15/day * 7 + 30 - 15 - 20 = 100
    assert calculs.quantite_a_commander(PRODUIT, 7) == 100


def test_fournisseur_plus_rapide_si_rupture():
    p = calculs.analyser_produit(PRODUIT, OFFRES, 7)
    assert p["couverture_jours"] == 2.3          # (15+20)/15
    assert p["fournisseur"] == "Distri Atlas"    # Souss is cheaper but arrives after the stockout
    assert p["raison_choix"] == "plus_rapide_evite_rupture"
    assert p["priorite"] == "urgent"
    assert p["total"] == 720.0


def test_fournisseur_moins_cher_si_pas_de_rupture():
    calme = PRODUIT | {"stock_actuel": 100}      # coverage 8 days
    p = calculs.analyser_produit(calme, OFFRES, 14)
    assert p["fournisseur"] == "Souss Grossiste"
    assert p["raison_choix"] == "moins_cher"


def test_rien_a_commander():
    assert calculs.analyser_produit(PRODUIT | {"stock_actuel": 500}, OFFRES, 7) is None


def test_budget_depasse_reporte_le_moins_urgent():
    props = [
        {"produit_id": "A", "priorite": "urgent", "total": 5000.0},
        {"produit_id": "B", "priorite": "normale", "total": 3000.0},
        {"produit_id": "C", "priorite": "moyenne", "total": 2000.0},
    ]
    b = calculs.controler_budget(props, 8000)
    assert b["total"] == 10000.0 and b["depasse"] and b["depassement"] == 2000.0
    assert b["a_reporter"] == ["B"] and b["total_apres_report"] == 7000.0
    assert not calculs.controler_budget(props, None)["depasse"]


def test_decisions_journal_stats_bons():
    prop = calculs.analyser_produit(PRODUIT, OFFRES, 7)
    autre = calculs.analyser_produit(PRODUIT | {"produit_id": "P2", "produit": "Sucre 5kg"}, OFFRES, 7)
    lignes, journal = calculs.appliquer_decisions([prop, autre], [
        {"produit_id": "P1", "decision": "modifie", "fournisseur": "Souss Grossiste", "qte": 120},
        {"produit_id": "P2", "decision": "rejete"},
    ])
    assert lignes == [{"produit_id": "P1", "produit": "Sucre 1kg", "unite": "paquet", "qte": 120,
                       "fournisseur": "Souss Grossiste", "prix_unitaire": 6.8, "delai_jours": 5,
                       "total": 816.0}]
    assert journal[1]["qte_finale"] == 0 and journal[1]["fournisseur_final"] is None
    s = calculs.statistiques(journal)
    assert (s["pct_modifie"], s["pct_rejete"], s["pct_accepte"]) == (50.0, 50.0, 0.0)
    bons = calculs.bons_de_commande(lignes)
    assert bons[0]["fournisseur"] == "Souss Grossiste" and bons[0]["total"] == 816.0
