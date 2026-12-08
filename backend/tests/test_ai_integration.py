"""End-to-end test of the AI orchestrator inside the backend.

Uses a temporary SQLite database (no PostgreSQL needed) and never calls Gemini.
Run from backend/:  python -m pytest tests -q
"""
import os
import sys
import tempfile
from pathlib import Path

DB_FILE = Path(tempfile.mkdtemp()) / "test.db"
os.environ["DATABASE_URL"] = f"sqlite:///{DB_FILE.as_posix()}"
os.environ["SECRET_KEY"] = "test-secret-key-for-pytest-only-32b"
os.environ["ORKESTRIA_OFFLINE"] = "1"   # AI module without Gemini (rule-based fallback)
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from fastapi.testclient import TestClient  # noqa: E402

from app.main import app  # noqa: E402
from app.services import ai_orchestrator  # noqa: E402

HERE = Path(__file__).resolve().parents[1]
client = TestClient(app)


def _login() -> dict:
    client.post("/auth/register", json={"email": "gerant@test.ma", "password": "secret123",
                                        "full_name": "Gérant Test", "role": "manager"})
    token = client.post("/auth/login", json={"email": "gerant@test.ma", "password": "secret123"}).json()["access_token"]
    return {"Authorization": f"Bearer {token}"}


def test_chat_uses_ai_then_resumes_after_decisions():
    assert ai_orchestrator.ai_enabled()
    h = _login()
    for route, name in (("/import/products", "produits_test.csv"), ("/import/suppliers", "fournisseurs_test.csv")):
        with open(HERE / name, "rb") as f:
            assert client.post(route, headers=h, files={"file": (name, f, "text/csv")}).status_code == 200

    offers = client.get("/suppliers", headers=h).json()
    assert len(offers) == 6 and {"product_sku", "unit_price", "delivery_days"} <= offers[0].keys()

    r = client.post("/chat", headers=h, json={"message": "Prépare le plan d'achat de la semaine prochaine"})
    assert r.status_code == 200, r.text
    wf, orders = r.json()["workflow"], r.json()["orders"]
    assert wf["thread_id"] and wf["status"] == "a_valider"
    assert wf["steps"][0]["name"] == "Compréhension de la demande"
    assert "validation" in wf["recommendation"].lower()
    assert orders and all(o["status"] == "a_valider" for o in orders)

    # Manager: approve the first order, refuse the others
    for i, o in enumerate(orders):
        decision = "approuve" if i == 0 else "refuse"
        assert client.post(f"/orders/{o['id']}/decision", headers=h,
                           json={"decision": decision}).status_code == 200

    wf = client.get(f"/workflows/{wf['id']}", headers=h).json()
    assert wf["status"] == "termine"
    last = wf["steps"][-1]
    assert last["name"] == "Validation humaine" and last["status"] == "termine"
    assert "Accepté" in last["detail"]


def test_fallback_to_mock_when_ai_disabled(monkeypatch):
    monkeypatch.setenv("ORKESTRIA_AI", "0")
    h = _login()
    r = client.post("/chat", headers=h, json={"message": "Prépare les achats"})
    assert r.status_code == 200
    assert r.json()["workflow"]["thread_id"] is None   # the simulation has no graph
