"""Version 2: learning, business memory, orders in progress, deliveries, imports, simulator.
Same setup as test_ai_integration.py: temporary SQLite database, never calls Gemini."""
import io

import pytest
from test_ai_integration import client  # sets the environment variables before importing the app

import seed_demo
from app.database import Base, SessionLocal, engine
from app.models.v2 import DataIssue

DATA = seed_demo.DEMO_DATA
PLAN = "Prépare le plan d'achat de la semaine prochaine"


@pytest.fixture()
def h(monkeypatch):
    Base.metadata.drop_all(engine)
    monkeypatch.setattr("sys.argv", ["seed_demo.py", "--reset"])
    monkeypatch.setattr("sys.stdout.reconfigure", lambda **k: None, raising=False)
    seed_demo.main()
    yield _login("k.bennani@atlas-distrib.ma")
    Base.metadata.drop_all(engine)
    Base.metadata.create_all(engine)


def _login(email):
    r = client.post("/auth/login", json={"email": email, "password": seed_demo.DEMO_PASSWORD})
    return {"Authorization": f"Bearer {r.json()['access_token']}"}


def _plan(h, message=PLAN):
    r = client.post("/chat", headers=h, json={"message": message})
    assert r.status_code == 200, r.text
    data = r.json()
    assert data["workflow"]["thread_id"], "the simulated orchestrator answered instead of the graph"
    return data["workflow"], {o["product_sku"]: o for o in data["orders"]}


def _decide(h, order, decision="approuve", **kw):
    r = client.post(f"/orders/{order['id']}/decision", headers=h, json={"decision": decision, **kw})
    assert r.status_code == 200, r.text


def _rules(h):
    return {r["kind"]: r for r in client.get("/memory", headers=h).json()["rules"]}


def _set_rule(h, kind, **patch):
    r = client.patch(f"/memory/rules/{_rules(h)[kind]['id']}", headers=h, json=patch)
    assert r.status_code == 200, r.text


def test_first_plan_keeps_the_numbers_of_the_deck(h):
    wf, orders = _plan(h)
    assert len(orders) == 11
    assert {s for s, o in orders.items() if o["priority"] == "urgent"} == {"DA-001", "DA-003", "DA-021"}
    assert sum(o["total_amount"] for o in orders.values()) == 67453
    assert sum(o["postponable"] for o in orders.values()) == 4
    assert "17 453 DH" in wf["anomalies"]
    assert orders["DA-001"]["supplier_name"] == "Distri Atlas Casablanca"
    assert not any(o["learned"] for o in orders.values())


def test_learning_is_suggested_then_applied_only_if_accepted(h):
    learned = {l["key"]: l for l in client.get("/memory", headers=h).json()["learned"]}
    assert set(learned) == {"quantite|DA-009|hausse", "fournisseur|DA-025|Hygiène Plus Tanger"}
    assert all(l["statut"] == "a_decider" and len(l["preuves"]) == 2 for l in learned.values())

    for key in learned:
        assert client.post("/memory/learned", headers=h, json={"key": key, "active": True}).status_code == 200
    _, orders = _plan(h)
    assert orders["DA-009"]["quantity"] == 175  # 140 + 25 %
    assert orders["DA-025"]["supplier_name"] == "Hygiène Plus Tanger"
    assert orders["DA-009"]["learned"] and orders["DA-025"]["learned"]

    client.post("/memory/learned", headers=h, json={"key": "quantite|DA-009|hausse", "active": None})
    assert _plan(h)[1]["DA-009"]["quantity"] == 140


def test_app_learns_from_new_decisions(h):
    def keys():
        return {l["key"] for l in client.get("/memory", headers=h).json()["learned"]}
    offers = client.get("/suppliers", headers=h).json()
    fast = next(o for o in offers if o["product_sku"] == "DA-030" and o["name"].startswith("Distri"))
    for i in range(2):
        assert "fournisseur|DA-030|Distri Atlas Casablanca" not in keys()
        _, orders = _plan(h)
        _decide(h, orders["DA-030"], "modifie", supplier_id=fast["id"])
        client.post(f"/receptions/{orders['DA-030']['id']}", headers=h, json={"received_qty": 0, "actual_days": 2})
    assert "fournisseur|DA-030|Distri Atlas Casablanca" in keys()


@pytest.mark.parametrize("accepted", [False, True])
def test_habit_ends_after_two_plain_approvals_unless_accepted(h, accepted):
    key = "quantite|DA-009|hausse"

    def known():
        return key in {l["key"] for l in client.get("/memory", headers=h).json()["learned"]}
    if accepted:
        client.post("/memory/learned", headers=h, json={"key": key, "active": True})
    for still_there in (True, accepted):
        _, orders = _plan(h)
        _decide(h, orders["DA-009"])
        client.post(f"/receptions/{orders['DA-009']['id']}", headers=h, json={"received_qty": 0, "actual_days": 1})
        assert known() is still_there


def test_correcting_back_cancels_an_accepted_rule(h):
    client.post("/memory/learned", headers=h, json={"key": "quantite|DA-009|hausse", "active": True})
    _, orders = _plan(h)
    _decide(h, orders["DA-009"], "modifie", quantity=140)
    assert not any("DA-009" in l["key"] for l in client.get("/memory", headers=h).json()["learned"])


def test_postponed_for_budget_is_not_learned_as_a_refusal(h):
    for comment, learned in (("Reporté (budget)", False), (None, True)):
        for _ in range(2):
            _, orders = _plan(h)
            _decide(h, orders["DA-030"], "refuse", comment=comment)
        found = "refus|DA-030" in {l["key"] for l in client.get("/memory", headers=h).json()["learned"]}
        assert found is learned


def test_orders_in_progress_then_delivery(h):
    _, orders = _plan(h)
    oil = orders["DA-001"]
    _decide(h, oil)
    product = {p["sku"]: p for p in client.get("/products", headers=h).json()}["DA-001"]
    assert product["in_transit"] == 140 and product["current_stock"] == 40
    assert "DA-001" not in _plan(h)[1]  # already ordered: not proposed again

    worker = _login("y.tazi@atlas-distrib.ma")
    r = client.post(f"/receptions/{oil['id']}", headers=worker, json={"received_qty": 130, "actual_days": 4})
    assert r.json() == {"sku": "DA-001", "current_stock": 170, "missing": 10, "late_days": 2}
    assert client.post(f"/receptions/{oil['id']}", headers=worker,
                       json={"received_qty": 130, "actual_days": 4}).status_code == 400
    assert {p["sku"]: p for p in client.get("/products", headers=h).json()}["DA-001"]["in_transit"] == 0


def test_two_late_deliveries_suggest_the_real_delay(h):
    _, orders = _plan(h)
    for sku in ("DA-001", "DA-009"):  # both Distri Atlas
        _decide(h, orders[sku])
        client.post(f"/receptions/{orders[sku]['id']}", headers=h, json={"received_qty": 10, "actual_days": 6})
    assert "delai|Distri Atlas Casablanca|6" in {l["key"] for l in client.get("/memory", headers=h).json()["learned"]}


def test_business_memory_reaches_the_graph(h):
    _set_rule(h, "budget_max", value=80000)
    wf, orders = _plan(h)
    assert not any(o["postponable"] for o in orders.values()) and "Budget" not in (wf["anomalies"] or "")
    # a budget written in the request wins
    assert "17 453 DH" in _plan(h, PLAN + ", budget 50000 DH")[0]["anomalies"]

    _set_rule(h, "delai_max", active=True)
    assert all(o["delivery_days"] <= 3 for o in _plan(h)[1].values() if o["product_sku"] != "DA-007")
    _set_rule(h, "delai_max", active=False)

    _set_rule(h, "jours_securite", value=2, active=True)
    assert _plan(h)[1]["DA-001"]["quantity"] == 175  # 17.14 x 9 + 60 - 40
    _set_rule(h, "jours_securite", active=False)

    _set_rule(h, "tendance", active=True)
    assert _plan(h)[1]["DA-001"]["quantity"] > 140  # oil sales are rising


def test_treasury_counts_approved_orders(h):
    _set_rule(h, "tresorerie", value=60000, active=True)
    wf, orders = _plan(h)
    assert "Trésorerie insuffisante" in wf["anomalies"]
    _decide(h, orders["DA-001"])  # 140 x 82.50 = 11 550 HT = 13 860 TTC
    t = client.get("/memory", headers=h).json()["treasury"]
    assert t == {"solde": 60000, "engage": 13860}


def test_employee_cannot_change_rules(h):
    worker = _login("y.tazi@atlas-distrib.ma")
    rule = _rules(h)["budget_max"]["id"]
    assert client.patch(f"/memory/rules/{rule}", headers=worker, json={"value": 1}).status_code == 403
    assert client.post("/import/confirm", headers=worker,
                       json={"lignes": [{"type": "stock", "sku": "DA-001", "quantite": 1}]}).status_code == 403


def test_grouped_purchase_orders(h):
    wf, orders = _plan(h)
    for o in orders.values():
        _decide(h, o)
    bons = client.get(f"/workflows/{wf['id']}/purchase-orders", headers=h).json()
    assert len({b["fournisseur"] for b in bons}) == len(bons) < len(orders)
    assert sum(b["total"] for b in bons) == 67453
    assert sum(len(b["lignes"]) for b in bons) == 11


def test_incomplete_file_is_imported_and_reported(h):
    with open(DATA / "produits_incomplets.xlsx", "rb") as f:
        r = client.post("/import/products", headers=h, files={"file": ("produits_incomplets.xlsx", f)})
    assert r.status_code == 200, r.text
    assert sorted(i["kind"] for i in r.json()["issues"]) == ["doublon", "doublon", "invalide", "manquant", "manquant"]
    wf, orders = _plan(h)
    assert orders["DA-005"]["quantity"] == 47  # the old stock was kept
    assert "Farine de blé T55 25kg : stock manquant" in wf["anomalies"]

    issue = next(i for i in client.get("/data-issues", headers=h).json() if i["sku"] == "DA-005")
    client.post(f"/data-issues/{issue['id']}/resolve", headers=h, json={"field": "current_stock", "value": 20})
    assert _plan(h)[1]["DA-005"]["quantity"] == 55
    with SessionLocal() as db:
        assert db.get(DataIssue, issue["id"]).resolved


def test_whatsapp_text_is_checked_then_saved(h):
    text = (DATA / "whatsapp_fournisseurs.txt").read_text(encoding="utf-8")
    r = client.post("/import/extract", headers=h, data={"text": text}).json()
    assert r["source"] == "regles"
    assert [(l["sku"], l["fournisseur"], l["prix_unitaire"], l["delai_jours"]) for l in r["lignes"]] == [
        ("DA-001", "Souss Grossiste Agadir", 76.5, 5),
        ("DA-003", "Distri Atlas Casablanca", 139, 2),
        ("DA-005", "Fès Agro Distribution", 175, 2),
    ]

    def price():
        return next(o["unit_price"] for o in client.get("/suppliers", headers=h).json()
                    if o["product_sku"] == "DA-001" and o["name"] == "Souss Grossiste Agadir")
    assert price() == 78  # reading writes nothing
    keep = [{k: l[k] for k in ("type", "sku", "fournisseur", "prix_unitaire", "delai_jours")} for l in r["lignes"]]
    assert client.post("/import/confirm", headers=h, json={"lignes": keep}).json() == {"offres": 3, "stocks": 0}
    assert price() == 76.5


def test_pdf_without_gemini_and_photo_message(h):
    with open(DATA / "devis_hygiene_plus.pdf", "rb") as f:
        r = client.post("/import/extract", headers=h, files={"file": ("devis.pdf", f, "application/pdf")})
    assert [l["sku"] for l in r.json()["lignes"]] == ["DA-021", "DA-022", "DA-025"]
    r = client.post("/import/extract", headers=h, files={"file": ("p.png", io.BytesIO(b"x"), "image/png")})
    assert r.status_code == 400 and "Gemini" in r.json()["detail"]


def test_simulator_writes_nothing(h):
    before = len(client.get("/workflows", headers=h).json())
    same = client.post("/simulate", headers=h, json={}).json()
    assert same["base"] == same["scenario"] and same["base"]["total_ht"] == 67453 and same["changements"] == []
    r = client.post("/simulate", headers=h, json={"ventes_pct": 40, "fournisseur": "Distri Atlas Casablanca",
                                                  "fournisseur_absent": True}).json()
    assert r["scenario"]["total_ht"] > 67453 and r["changements"]
    ork, cheap, fast = r["strategies"]
    assert cheap["total_ht"] <= ork["total_ht"] <= fast["total_ht"] and cheap["nb_ruptures"] >= ork["nb_ruptures"]
    assert len(client.get("/workflows", headers=h).json()) == before
