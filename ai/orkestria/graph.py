"""The OrkestrIA orchestrator: one LangGraph for the purchase-planning workflow.

START -> comprendre_demande -> charger_donnees -> analyser_besoins -> controler_budget
      -> expliquer -> (nothing to order? END) -> validation_humaine [PAUSE] -> enregistrer -> END

Gemini is used in 2 nodes only (comprendre_demande, expliquer).
All numbers are computed in calculs.py (plain Python).
"""

import unicodedata
from typing import TypedDict

from langgraph.checkpoint.memory import MemorySaver
from langgraph.graph import END, START, StateGraph
from langgraph.types import interrupt

from . import calculs
from .data import charger_donnees as _charger
from .explication import expliquer as _expliquer
from .intent import parse_intent


class State(TypedDict, total=False):
    demande: str             # the manager's request (free text)
    intent: dict             # UserIntent as dict
    source_intent: str       # "gemini" or "fallback"
    produits: list           # products after the category filter
    fournisseurs: list       # supplier offers
    avertissements: list     # warnings to show (unknown category, ...)
    propositions: list       # one purchase proposition per product
    budget: dict             # total, budget_max, overrun, products to postpone
    explication: str         # text for the manager, in his language
    source_explication: str  # "gemini" or "fallback"
    decisions: list          # the manager's decisions (from the interrupt)
    lignes_finales: list     # what will really be ordered
    bons_de_commande: list   # draft purchase orders grouped by supplier
    journal: list            # audit log, one line per proposition
    statistiques: dict       # % accepted / modified / rejected


def _norm(s: str) -> str:
    s = unicodedata.normalize("NFKD", s.lower().strip())
    return "".join(c for c in s if not unicodedata.combining(c)).rstrip("s")


# ---------- NODES ----------
def comprendre_demande(state: State) -> dict:
    intent, source = parse_intent(state["demande"])
    return {"intent": intent.model_dump(), "source_intent": source}


def charger_donnees(state: State) -> dict:
    produits, fournisseurs = _charger()
    avertissements = []
    demandees = state["intent"].get("categories") or []
    if demandees:
        voulues = {_norm(c) for c in demandees}
        filtres = [p for p in produits if _norm(p["categorie"]) in voulues]
        connues = {_norm(p["categorie"]) for p in produits}
        inconnues = [c for c in demandees if _norm(c) not in connues]
        if inconnues:
            avertissements.append(f"Catégories sans produits dans les données: {', '.join(inconnues)}")
        if filtres:
            produits = filtres
        else:
            avertissements.append("Aucune catégorie reconnue: analyse de tout le stock.")
    return {"produits": produits, "fournisseurs": fournisseurs, "avertissements": avertissements}


def analyser_besoins(state: State) -> dict:
    horizon = state["intent"].get("horizon_jours") or 7
    return {"propositions": calculs.analyser_besoins(state["produits"], state["fournisseurs"], horizon)}


def controler_budget(state: State) -> dict:
    return {"budget": calculs.controler_budget(state["propositions"], state["intent"].get("budget_max"))}


def expliquer(state: State) -> dict:
    texte, source = _expliquer(state["intent"], state["propositions"], state["budget"])
    return {"explication": texte, "source_explication": source}


def validation_humaine(state: State) -> dict:
    """PAUSE here until the manager decides. On resume, interrupt() returns his decisions.
    No side effect before interrupt(): this node is re-run from the top on resume."""
    decisions = interrupt({
        "propositions": state["propositions"],
        "budget": state["budget"],
        "explication": state["explication"],
    })
    return {"decisions": decisions}


def enregistrer(state: State) -> dict:
    lignes, journal = calculs.appliquer_decisions(state["propositions"], state["decisions"])
    return {
        "lignes_finales": lignes,
        "bons_de_commande": calculs.bons_de_commande(lignes),
        "journal": journal,
        "statistiques": calculs.statistiques(journal),
    }


def _apres_explication(state: State) -> str:
    return "validation_humaine" if state["propositions"] else END


# ---------- GRAPH ----------
def build_graph(checkpointer=None):
    b = StateGraph(State)
    for name, fn in [("comprendre_demande", comprendre_demande),
                     ("charger_donnees", charger_donnees),
                     ("analyser_besoins", analyser_besoins),
                     ("controler_budget", controler_budget),
                     ("expliquer", expliquer),
                     ("validation_humaine", validation_humaine),
                     ("enregistrer", enregistrer)]:
        b.add_node(name, fn)

    b.add_edge(START, "comprendre_demande")
    b.add_edge("comprendre_demande", "charger_donnees")
    b.add_edge("charger_donnees", "analyser_besoins")
    b.add_edge("analyser_besoins", "controler_budget")
    b.add_edge("controler_budget", "expliquer")
    b.add_conditional_edges("expliquer", _apres_explication, ["validation_humaine", END])
    b.add_edge("validation_humaine", "enregistrer")
    b.add_edge("enregistrer", END)
    return b.compile(checkpointer=checkpointer or MemorySaver())


# One shared graph for the API and the CLI (state kept in RAM, per thread_id).
graph = build_graph()
