"""Terminal demo of the full workflow (backup for the live demo).

    python -m orkestria.cli
    python -m orkestria.cli "Bghit plan d'achat dyal zit w sokkar l simana, budget 10000"
    python -m orkestria.cli --offline      (no Gemini: rule-based fallback)
"""

import os
import sys
import uuid

from langgraph.types import Command

if "--offline" in sys.argv:
    os.environ["ORKESTRIA_OFFLINE"] = "1"
    sys.argv.remove("--offline")

from .graph import graph  # noqa: E402 (import after setting the env variable)

sys.stdout.reconfigure(encoding="utf-8")

DEMANDE_PAR_DEFAUT = "Prépare le plan d'achat de la semaine prochaine, budget max 15000 DH"


def afficher_propositions(props: list[dict], budget: dict) -> None:
    print(f"\n{'Produit':<27}{'Prio':<9}{'Couv.':>6}{'Qté':>6}  {'Fournisseur':<26}{'P.U.':>7}{'Délai':>6}{'Total':>11}")
    for p in props:
        couv = "-" if p["couverture_jours"] is None else f"{p['couverture_jours']}j"
        print(f"{p['produit']:<27}{p['priorite']:<9}{couv:>6}{p['qte']:>6}  {p['fournisseur']:<26}"
              f"{p['prix_unitaire']:>7}{p['delai_jours']:>5}j{p['total']:>11,.2f}")
        for o in p["alternatives"]:
            if o["fournisseur"] != p["fournisseur"]:
                flag = "  RUPTURE avant livraison" if o["rupture_avant_livraison"] else ""
                print(f"{'':<42}  ou {o['fournisseur']:<23}{o['prix_unitaire']:>7}{o['delai_jours']:>5}j"
                      f"{o['total']:>11,.2f}{flag}")
    print(f"\nTOTAL: {budget['total']:,.2f} DH", end="")
    if budget["budget_max"] is not None:
        print(f"  (budget {budget['budget_max']:,.0f} DH)", end="")
        if budget["depasse"]:
            print(f"  -> DÉPASSÉ de {budget['depassement']:,.2f} DH; à reporter: {', '.join(budget['a_reporter'])}", end="")
    print()


def demander_decision(p: dict) -> dict:
    while True:
        c = input(f"  {p['produit']} ({p['qte']} chez {p['fournisseur']}) ? [a]ccepter/[m]odifier/[r]ejeter : ").strip().lower()
        if c == "a":
            return {"produit_id": p["produit_id"], "decision": "accepte"}
        if c == "r":
            return {"produit_id": p["produit_id"], "decision": "rejete"}
        if c == "m":
            noms = [o["fournisseur"] for o in p["alternatives"]]
            f = input(f"    Fournisseur {noms} (Entrée = garder) : ").strip() or p["fournisseur"]
            if f not in noms:
                print("    -> fournisseur inconnu.")
                continue
            q = input("    Quantité (Entrée = calcul auto) : ").strip()
            if q and not q.isdigit():
                print("    -> nombre entier positif.")
                continue
            return {"produit_id": p["produit_id"], "decision": "modifie",
                    "fournisseur": f, "qte": int(q) if q else None}


def main() -> None:
    demande = " ".join(sys.argv[1:]) or DEMANDE_PAR_DEFAUT
    config = {"configurable": {"thread_id": str(uuid.uuid4())}}
    print(f"> {demande}")

    state = graph.invoke({"demande": demande}, config)
    print(f"\nIntent ({state['source_intent']}): {state['intent']}")
    for a in state.get("avertissements", []):
        print(f"! {a}")

    afficher_propositions(state["propositions"], state["budget"])
    print(f"\nExplication ({state['source_explication']}):\n{state['explication']}")

    if "__interrupt__" not in state:
        return

    print("\n=== Votre validation ===")
    decisions = [demander_decision(p) for p in state["propositions"]]
    final = graph.invoke(Command(resume=decisions), config)

    print("\n=== Bons de commande (brouillons, rien n'est envoyé) ===")
    for bon in final["bons_de_commande"]:
        print(f"\n{bon['fournisseur']}  (livraison ~{bon['delai_jours']}j)  total {bon['total']:,.2f} DH")
        for l in bon["lignes"]:
            print(f"   {l['produit']:<27}{l['qte']:>6} x {l['prix_unitaire']:>7} = {l['total']:>10,.2f}")

    print("\n=== Journal ===")
    for j in final["journal"]:
        print(f"  {j['timestamp']}  {j['produit']:<27}{j['decision']:<9}"
              f"{j['qte_proposee']:>5} -> {j['qte_finale']:<5} {j['fournisseur_final'] or '-'}")

    s = final["statistiques"]
    print(f"\n=== Human Advantage ===\n  accepté {s['pct_accepte']}% · modifié {s['pct_modifie']}% · "
          f"rejeté {s['pct_rejete']}%   ({s['montant_propose']:,.2f} DH proposé -> {s['montant_final']:,.2f} DH final)")


if __name__ == "__main__":
    main()
