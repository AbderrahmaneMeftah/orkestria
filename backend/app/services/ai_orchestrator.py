"""Real orchestrator: connects the backend to the AI module of Membre 3 (ai/orkestria).

Flow:
  1. run_orchestrator(db, user, message)
     - reads products and suppliers from PostgreSQL
     - runs the LangGraph of ai/orkestria (Gemini understands the request, Python computes)
     - the graph PAUSES before the human validation; we save its thread_id in the workflow
     - creates one Order "a_valider" per proposition
  2. The manager decides each order with POST /orders/{id}/decision (unchanged).
  3. finalize_workflow(db, workflow) is called when no order is left "a_valider":
     it resumes the graph with the manager's decisions and adds the
     Human Advantage statistics (% accepted / modified / rejected) to the steps.

If the AI module is missing or fails, we fall back to the simulated orchestrator,
so the demo never stops. Set ORKESTRIA_AI=0 in backend/.env to force the simulation.
"""

import logging
import os
import sys
import uuid
from pathlib import Path

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models.approval import Approval
from app.models.order import Order
from app.models.product import Product
from app.models.supplier import Supplier
from app.models.user import User
from app.models.v2 import OrderDetail
from app.models.workflow import Workflow
from app.services.memory import donnees_ia, memoire_pour_ia, problemes_ouverts
from app.services.mock_orchestrator import run_mock_orchestrator

log = logging.getLogger("orkestria.ai")

# The ai/ folder sits next to backend/ in the repository.
AI_DIR = Path(__file__).resolve().parents[3] / "ai"
if str(AI_DIR) not in sys.path:
    sys.path.append(str(AI_DIR))

try:
    from langgraph.types import Command
    from orkestria.graph import graph as ai_graph
except Exception as e:  # dependencies of ai/ not installed, ...
    ai_graph = None
    log.warning("AI module unavailable (%s): the simulated orchestrator will be used.", e)

DECISION_BACKEND_TO_AI = {"approuve": "accepte", "modifie": "modifie", "refuse": "rejete"}


def ai_enabled() -> bool:
    return ai_graph is not None and os.getenv("ORKESTRIA_AI", "1") != "0"


def _config(thread_id: str) -> dict:
    return {"configurable": {"thread_id": thread_id}}


SOURCES = {"gemini": "Gemini", "fallback": "des règles simples, sans IA"}

RAISONS = {
    "moins_cher": "le moins cher et livré avant la rupture",
    "plus_rapide_evite_rupture": "le moins cher livrerait après la rupture",
    "seul_fournisseur": "seul fournisseur en base",
    "plus_rapide_rupture_inevitable": "le plus rapide, mais rupture probable avant livraison",
    "prefere_par_le_gerant": "votre choix habituel",
    "fournisseur_prioritaire": "fournisseur prioritaire, prix proche du moins cher",
    "delai_max_respecte": "respecte votre délai maximal",
}


def _nb(x: float) -> str:
    return f"{x:.1f}".rstrip("0").rstrip(".").replace(".", ",")


def _justification(p: dict) -> str:
    """One sentence per line, written by Python from the numbers of calculs.py."""
    couverture = "" if p["couverture_jours"] is None else f", soit {_nb(p['couverture_jours'])} j de stock"
    en_cours = f" + {p['commandes_en_cours']} en cours" if p["commandes_en_cours"] else ""
    return (f"Stock {p['stock_actuel']}{en_cours}, {_nb(p['ventes_jour'])} ventes/jour{couverture}. "
            f"{p['fournisseur']} ({p['delai_jours']} j) : {RAISONS[p['raison_choix']]}.")


def _steps(state: dict, nb_produits: int, nb_offres: int, memoire: dict) -> list[dict]:
    intent = state["intent"]
    props = state["propositions"]
    budget = state["budget"]
    urgents = sum(1 for p in props if p["priorite"] == "urgent")
    cats = ", ".join(intent.get("categories") or []) or "toutes"
    def dh(x: float) -> str:  # 36 821 DH
        return f"{x:,.0f}".replace(",", " ") + " DH"

    budget_txt = dh(budget["total"])
    if budget["budget_max"] is not None:
        budget_txt += f" / budget {dh(budget['budget_max'])}" + (" (dépassé)" if budget["depasse"] else " (respecté)")

    treso = budget.get("tresorerie")
    if treso:
        budget_txt += (f" · trésorerie après plan TTC : {dh(treso['apres_plan'])}"
                       + (" (insuffisante)" if treso["insuffisante"] else ""))
    nb_appris = len(memoire.get("appris") or [])
    regles = [k for k in ("budget_max", "delai_max", "bonus_prioritaire", "jours_securite",
                          "appliquer_tendance") if memoire.get(k)]
    corriges = sum(1 for p in props if p.get("appris"))

    def step(name, detail, status="termine"):
        return {"name": name, "status": status, "detail": detail}

    return [
        step("Compréhension de la demande",
             f"{intent['intent']}, {intent['horizon_jours']} jours, catégories: {cats}, "
             f"langue: {intent['langue']} ({SOURCES[state['source_intent']]})"),
        step("Collecte des données", f"{nb_produits} produits et {nb_offres} offres fournisseurs lus en base, "
                                    f"{len(regles)} règle(s) métier et {nb_appris} règle(s) apprise(s)"),
        step("Analyse des besoins", f"{len(props)} produit(s) à commander dont {urgents} urgent(s)"
                                   + (f", {corriges} ligne(s) adaptée(s) à vos habitudes" if corriges else "")),
        step("Comparaison fournisseurs", "Prix le plus bas parmi les fournisseurs qui livrent avant la rupture"),
        step("Contrôle du budget", budget_txt),
        step("Explication", f"Rédigée par {SOURCES[state['source_explication']]}"),
        step("Validation humaine", "En attente de la décision du gérant", "en_attente" if props else "termine"),
    ]


# ---------- 1. Start ----------
def run_orchestrator(db: Session, user: User, message: str) -> tuple[Workflow, list[Order]]:
    if not ai_enabled():
        return run_mock_orchestrator(db, user, message)
    try:
        return _run_ai(db, user, message)
    except Exception:
        log.exception("AI orchestrator failed, falling back to the simulation")
        db.rollback()
        return run_mock_orchestrator(db, user, message)


def _run_ai(db: Session, user: User, message: str) -> tuple[Workflow, list[Order]]:
    produits, fournisseurs, products_by_sku, suppliers_by_key = donnees_ia(db)
    memoire = memoire_pour_ia(db)
    thread_id = str(uuid.uuid4())
    state = ai_graph.invoke(
        {"demande": message, "produits": produits, "fournisseurs": fournisseurs, "memoire": memoire},
        _config(thread_id),
    )

    workflow = Workflow(user_id=user.id, objective=message, status="en_cours", steps=[], thread_id=thread_id)
    db.add(workflow)
    db.flush()

    orders: list[Order] = []
    for p in state["propositions"]:
        product = products_by_sku[p["produit_id"]]
        supplier = suppliers_by_key[(p["produit_id"], p["fournisseur"])]
        order = Order(
            workflow_id=workflow.id,
            product_id=product.id,
            supplier_id=supplier.id,
            quantity=p["qte"],
            unit_price=p["prix_unitaire"],
            total_amount=p["total"],
            delivery_days=p["delai_jours"],
            status="a_valider",
        )
        db.add(order)
        db.flush()
        db.add(OrderDetail(
            order_id=order.id, workflow_id=workflow.id, sku=p["produit_id"],
            proposed_qty=p["qte"], base_qty=p["qte_base"], proposed_supplier=p["fournisseur"],
            priority=p["priorite"], rationale=_justification(p), learned=p["appris"],
            postponable=p["produit_id"] in state["budget"]["a_reporter"],
        ))
        orders.append(order)

    anomalies = list(state.get("avertissements") or [])
    budget = state["budget"]
    if budget["depasse"]:
        a_reporter = [p["produit"] for p in state["propositions"] if p["produit_id"] in budget["a_reporter"]]
        anomalies.append(f"Budget dépassé de {budget['depassement']:,.0f} DH: on peut reporter ".replace(",", " ")
                         + ", ".join(a_reporter))
    for p in state["propositions"]:
        if p["raison_choix"] == "plus_rapide_rupture_inevitable":
            anomalies.append(f"{p['produit']}: rupture probable avant toute livraison")

    treso = budget.get("tresorerie")
    if treso and treso["insuffisante"]:
        anomalies.append(f"Trésorerie insuffisante : il manque {-treso['apres_plan']:,.0f} DH pour payer le plan TTC".replace(",", " "))
    # Missing data never stops the plan: the manager sees which products to check.
    analyses = {p["produit_id"] for p in state["produits"]}
    for issue in problemes_ouverts(db):
        if issue.kind != "doublon" and issue.sku in analyses:
            anomalies.append(f"Donnée à vérifier : {issue.message}")

    workflow.steps = _steps(state, len(produits), len(fournisseurs), memoire)
    workflow.recommendation = state["explication"]
    workflow.anomalies = " | ".join(anomalies) if anomalies else None
    workflow.status = "a_valider" if orders else "termine"

    db.commit()
    db.refresh(workflow)
    for o in orders:
        db.refresh(o)
    return workflow, orders


# ---------- 3. Resume after the human decisions ----------
def finalize_workflow(db: Session, workflow: Workflow) -> None:
    """Best effort: if the graph is no longer in memory (server restarted), the
    decisions are still saved by the backend; only the AI statistics are skipped."""
    if not workflow.thread_id or ai_graph is None:
        return
    try:
        snap = ai_graph.get_state(_config(workflow.thread_id))
        if "validation_humaine" not in snap.next:
            return

        decisions = []
        orders = db.scalars(select(Order).where(Order.workflow_id == workflow.id)).all()
        for o in orders:
            approval = db.scalar(select(Approval).where(Approval.order_id == o.id)
                                 .order_by(Approval.id.desc()))
            if approval is None:
                continue
            product = db.get(Product, o.product_id)
            supplier = db.get(Supplier, o.supplier_id)
            decisions.append({
                "produit_id": product.sku,
                "decision": DECISION_BACKEND_TO_AI[approval.decision],
                "qte": o.quantity,
                "fournisseur": supplier.name,
                "commentaire": approval.comment,
            })

        final = ai_graph.invoke(Command(resume=decisions), _config(workflow.thread_id))
        s = final["statistiques"]
        steps = [st for st in (workflow.steps or []) if st.get("name") != "Validation humaine"]
        steps.append({
            "name": "Validation humaine",
            "status": "termine",
            "detail": (f"Accepté {s['pct_accepte']}% · modifié {s['pct_modifie']}% · rejeté {s['pct_rejete']}% "
                       f"({s['montant_propose']:,.0f} DH proposé -> {s['montant_final']:,.0f} DH validé)".replace(",", " ")),
        })
        workflow.steps = steps  # new list so SQLAlchemy saves the JSON column
    except Exception:
        log.exception("Could not resume the AI graph for workflow %s", workflow.id)
