"""Very simple LangGraph learning example for OrkestrIA."""

import json
from typing import TypedDict

from langgraph.graph import END, START, StateGraph

from intent_parser import parse_intent


# ---------- 1. STATE: the shared "notebook" passed from node to node ----------
class State(TypedDict):
    demande: str        # the user's request (text)
    intent: dict        # what Gemini understood (UserIntent as dict)
    stock: list         # products fetched from the (fake) stock
    propositions: list  # quantities to order


# ---------- 2. NODES: each one reads the state and returns what it changes ----------
def fhem_demande(state: State) -> dict:
    """Understand the request with Gemini."""
    intent = parse_intent(state["demande"])
    return {"intent": intent.model_dump()}


FAKE_STOCK = [
    {"nom": "Huile de tournesol 5L", "categorie": "huile", "stock": 40, "stock_cible": 120, "commandes_en_cours": 30},
    {"nom": "Huile d'olive 1L",      "categorie": "huile", "stock": 60, "stock_cible": 50,  "commandes_en_cours": 0},
    {"nom": "Sucre en morceaux 1kg", "categorie": "sucre", "stock": 15, "stock_cible": 100, "commandes_en_cours": 20},
    {"nom": "Farine T55 25kg",       "categorie": "farine", "stock": 10, "stock_cible": 40, "commandes_en_cours": 0},
    {"nom": "Lait UHT 1L",           "categorie": "lait",  "stock": 200, "stock_cible": 300, "commandes_en_cours": 50},
]


def jib_stock(state: State) -> dict:
    """Fetch the stock, filtered by the categories Gemini found (if any)."""
    categories = [c.lower() for c in state["intent"].get("categories", [])]
    if categories:
        stock = [p for p in FAKE_STOCK if p["categorie"] in categories]
    else:
        stock = list(FAKE_STOCK)
    return {"stock": stock}


def calcul_quantites(state: State) -> dict:
    """Plain Python, no AI: how much to order for each product."""
    propositions = []
    for p in state["stock"]:
        qte = max(0, p["stock_cible"] - p["stock"] - p["commandes_en_cours"])
        if qte > 0:
            propositions.append({"nom": p["nom"], "qte": qte})
    return {"propositions": propositions}


# ---------- 3. EDGES + 4. GRAPH: wire the nodes in order, then compile ----------
builder = StateGraph(State)
builder.add_node("fhem_demande", fhem_demande)
builder.add_node("jib_stock", jib_stock)
builder.add_node("calcul_quantites", calcul_quantites)

builder.add_edge(START, "fhem_demande")
builder.add_edge("fhem_demande", "jib_stock")
builder.add_edge("jib_stock", "calcul_quantites")
builder.add_edge("calcul_quantites", END)

graph = builder.compile()


if __name__ == "__main__":
    state = {
        "demande": "Prépare le plan d'achat de la semaine prochaine pour l'huile et le sucre",
        "intent": {},
        "stock": [],
        "propositions": [],
    }
    print("=== Initial state ===")
    print(json.dumps(state, indent=2, ensure_ascii=False))

    # stream_mode="updates" gives, after each node, {node_name: what_it_returned}
    for step in graph.stream(state, stream_mode="updates"):
        for node_name, update in step.items():
            state.update(update)  # same merge LangGraph does internally
            print(f"\n=== After node '{node_name}' (changed: {', '.join(update)}) ===")
            print(json.dumps(state, indent=2, ensure_ascii=False))
