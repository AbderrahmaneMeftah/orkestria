from fastapi.testclient import TestClient

from orkestria.api import app
from orkestria.intent import parse_intent

client = TestClient(app)


def test_fallback_intent_darija():
    intent, source = parse_intent("Bghit plan d'achat dyal zit w sokkar l simana, budget 3000")
    assert source == "fallback"
    assert intent.categories == ["huile", "sucre"] and intent.budget_max == 3000
    assert intent.langue == "darija" and intent.horizon_jours == 7


def test_api_flux_complet():
    r = client.post("/plans", json={"demande": "Bghit plan d'achat dyal zit w sokkar l simana, budget 1000"})
    assert r.status_code == 200
    plan = r.json()
    assert plan["statut"] == "en_attente_validation"
    ids = [p["produit_id"] for p in plan["propositions"]]
    assert ids == ["P003", "P001"]               # sugar is urgent, sunflower oil normal
    assert plan["budget"]["depasse"] and plan["budget"]["a_reporter"] == ["P001"]
    assert "produits" not in plan                  # raw data not exposed

    tid = plan["thread_id"]
    bad = client.post(f"/plans/{tid}/decisions", json={"decisions": [
        {"produit_id": "P003", "decision": "modifie", "fournisseur": "Inconnu"}]})
    assert bad.status_code == 422

    r = client.post(f"/plans/{tid}/decisions", json={"decisions": [
        {"produit_id": "P003", "decision": "accepte"},
        {"produit_id": "P001", "decision": "rejete", "commentaire": "on attend la promo"},
    ]})
    fin = r.json()
    assert fin["statut"] == "termine"
    assert fin["statistiques"]["pct_accepte"] == 50.0
    assert [b["fournisseur"] for b in fin["bons_de_commande"]] == ["Distri Atlas"]
    assert client.post(f"/plans/{tid}/decisions", json={"decisions": []}).status_code == 409


def test_plan_inconnu():
    assert client.get("/plans/nope").status_code == 404
