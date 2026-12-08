"""LangGraph human-in-the-loop example for OrkestrIA.

Same graph as graph_demo.py, but after computing the quantities it PAUSES
and waits for a human to accept / modify / reject each proposition.
"""

import uuid
from datetime import datetime
from typing import TypedDict

from langgraph.checkpoint.memory import MemorySaver
from langgraph.graph import END, START, StateGraph
from langgraph.types import Command, interrupt

from intent_parser import parse_intent


# ---------- 1. STATE ----------
class State(TypedDict):
    demande: str        # the user's request (text)
    intent: dict        # what Gemini understood
    stock: list         # products fetched from the (fake) stock
    propositions: list  # quantities proposed by the calculation
    decisions: list     # what the human decided for each proposition
    journal: list       # audit log: one line per product, with timestamp


# ---------- 2. NODES ----------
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


def validation_humaine(state: State) -> dict:
    """PAUSE the graph and wait for a human.

    1st run : interrupt() saves the state and stops the graph here.
              The value we pass (the propositions) is sent to the caller.
    Resume  : LangGraph RE-RUNS this node from the top, and this time
              interrupt() returns the value given in Command(resume=...).
    => Never put side effects (DB writes, emails...) BEFORE interrupt():
       they would run twice.
    """
    decisions = interrupt({"propositions": state["propositions"]})
    return {"decisions": decisions}


def enregistrer(state: State) -> dict:
    """Plain Python, no AI: apply the human decisions and write the journal."""
    journal = list(state.get("journal", []))
    proposees = {p["nom"]: p["qte"] for p in state["propositions"]}

    for d in state["decisions"]:
        qte_finale = 0 if d["decision"] == "rejete" else d["qte"]
        journal.append({
            "produit": d["nom"],
            "qte_proposee": proposees.get(d["nom"], 0),
            "qte_finale": qte_finale,
            "decision": d["decision"],
            "timestamp": datetime.now().isoformat(timespec="seconds"),
        })
    return {"journal": journal}


# ---------- 3. GRAPH ----------
builder = StateGraph(State)
builder.add_node("fhem_demande", fhem_demande)
builder.add_node("jib_stock", jib_stock)
builder.add_node("calcul_quantites", calcul_quantites)
builder.add_node("validation_humaine", validation_humaine)
builder.add_node("enregistrer", enregistrer)

builder.add_edge(START, "fhem_demande")
builder.add_edge("fhem_demande", "jib_stock")
builder.add_edge("jib_stock", "calcul_quantites")
builder.add_edge("calcul_quantites", "validation_humaine")
builder.add_edge("validation_humaine", "enregistrer")
builder.add_edge("enregistrer", END)

# The checkpointer saves the state after every node -> required for interrupt(),
# otherwise there is nothing to resume from. MemorySaver = in RAM (lost on exit).
graph = builder.compile(checkpointer=MemorySaver())


# ---------- 4. TERMINAL HELPERS ----------
def demander_decision(prop: dict) -> dict:
    """Ask the human what to do with one proposition."""
    while True:
        choix = input(f"  {prop['nom']} -> {prop['qte']} ? [a]ccepter / [m]odifier / [r]ejeter : ").strip().lower()
        if choix == "a":
            return {"nom": prop["nom"], "decision": "accepte", "qte": prop["qte"]}
        if choix == "r":
            return {"nom": prop["nom"], "decision": "rejete", "qte": 0}
        if choix == "m":
            while True:
                saisie = input("    Nouvelle quantité : ").strip()
                if saisie.isdigit():
                    return {"nom": prop["nom"], "decision": "modifie", "qte": int(saisie)}
                print("    -> entrez un nombre entier positif.")
        print("  -> tapez a, m ou r.")


def afficher_resultat(journal: list) -> None:
    print("\n=== Commande finale ===")
    for j in journal:
        if j["qte_finale"] > 0:
            print(f"  {j['produit']:<25} {j['qte_finale']:>5}")

    print("\n=== Journal ===")
    for j in journal:
        print(f"  {j['timestamp']}  {j['produit']:<25} proposé={j['qte_proposee']:<5} "
              f"final={j['qte_finale']:<5} {j['decision']}")

    total = len(journal)
    print("\n=== Statistiques ===")
    if total == 0:
        print("  Aucune proposition.")
        return
    for dec in ("accepte", "modifie", "rejete"):
        n = sum(1 for j in journal if j["decision"] == dec)
        print(f"  {dec:<8} : {n}/{total} ({100 * n / total:.0f}%)")


if __name__ == "__main__":
    # thread_id = the "conversation id". The checkpointer stores one saved
    # state per thread_id; resuming with the same id continues THIS run.
    config = {"configurable": {"thread_id": str(uuid.uuid4())}}

    state = {
        "demande": "Prépare le plan d'achat de la semaine prochaine pour l'huile et le sucre",
        "intent": {},
        "stock": [],
        "propositions": [],
        "decisions": [],
        "journal": [],
    }

    # --- Run 1: goes until interrupt() and stops ---
    result = graph.invoke(state, config)
    pause = result["__interrupt__"][0].value   # what we passed to interrupt()
    print(f"Graph en pause avant : {graph.get_state(config).next}")

    propositions = pause["propositions"]
    print("\n=== Propositions ===")
    for p in propositions:
        print(f"  {p['nom']:<25} {p['qte']:>5}")

    print("\n=== Votre validation ===")
    mes_decisions = [demander_decision(p) for p in propositions]

    # --- Run 2: resume the SAME thread; interrupt() now returns mes_decisions ---
    final = graph.invoke(Command(resume=mes_decisions), config)
    afficher_resultat(final["journal"])
