"""All the math of OrkestrIA, in plain Python (no AI here, ever).

Formulas (explainable to the jury):
  ventes_jour      = ventes_30j / 30
  couverture_jours = (stock_actuel + commandes_en_cours) / ventes_jour
                     -> in how many days we run out of stock
  qte              = ceil(ventes_jour * horizon + stock_securite
                          - stock_actuel - commandes_en_cours), minimum 0
                     -> enough to sell during the horizon and keep the safety stock
                        (same quantity for every supplier, so totals are comparable)
  rupture          = couverture_jours < delai_s
                     -> we run out before this supplier delivers

Supplier choice: the cheapest unit price among suppliers that deliver BEFORE
the stock runs out. If they all deliver too late, the fastest one.
"""

import math
from datetime import datetime

PRIORITE_ORDRE = {"urgent": 0, "moyenne": 1, "normale": 2}


def _r(x: float) -> float:
    return round(x, 2)


def quantite_a_commander(p: dict, horizon: int) -> int:
    ventes_jour = p["ventes_30j"] / 30
    besoin = ventes_jour * horizon + p["stock_securite"] - p["stock_actuel"] - p["commandes_en_cours"]
    return max(0, math.ceil(round(besoin, 6)))


def _offre(f: dict, qte: int, couverture) -> dict:
    return {
        "fournisseur": f["fournisseur"],
        "prix_unitaire": f["prix_unitaire"],
        "delai_jours": f["delai_jours"],
        "total": _r(qte * f["prix_unitaire"]),
        "rupture_avant_livraison": couverture is not None and couverture < f["delai_jours"],
    }


def analyser_produit(p: dict, offres_produit: list[dict], horizon: int) -> dict | None:
    """Return one purchase proposition for this product, or None if nothing to order."""
    if not offres_produit:
        return None

    ventes_jour = p["ventes_30j"] / 30
    stock_dispo = p["stock_actuel"] + p["commandes_en_cours"]
    couverture = stock_dispo / ventes_jour if ventes_jour > 0 else None

    qte = quantite_a_commander(p, horizon)
    if qte == 0:
        return None

    offres = [_offre(f, qte, couverture) for f in offres_produit]
    offres.sort(key=lambda o: (o["prix_unitaire"], o["delai_jours"]))

    a_temps = [o for o in offres if not o["rupture_avant_livraison"]]
    if len(offres) == 1:
        choix, raison = offres[0], "seul_fournisseur"
    elif a_temps:
        choix = a_temps[0]
        raison = "moins_cher" if choix is offres[0] else "plus_rapide_evite_rupture"
    else:
        choix = min(offres, key=lambda o: (o["delai_jours"], o["prix_unitaire"]))
        raison = "plus_rapide_rupture_inevitable"

    if couverture is not None and couverture <= choix["delai_jours"] + 1:
        priorite = "urgent"
    elif couverture is not None and couverture < horizon:
        priorite = "moyenne"
    else:
        priorite = "normale"

    return {
        "produit_id": p["produit_id"],
        "produit": p["produit"],
        "categorie": p["categorie"],
        "unite": p["unite"],
        "stock_actuel": p["stock_actuel"],
        "commandes_en_cours": p["commandes_en_cours"],
        "ventes_jour": _r(ventes_jour),
        "couverture_jours": None if couverture is None else round(couverture, 1),
        "priorite": priorite,
        "qte": qte,
        "fournisseur": choix["fournisseur"],
        "prix_unitaire": choix["prix_unitaire"],
        "delai_jours": choix["delai_jours"],
        "total": choix["total"],
        "raison_choix": raison,
        "alternatives": offres,  # every supplier, for the comparison table
    }


def analyser_besoins(produits: list[dict], fournisseurs: list[dict], horizon: int) -> list[dict]:
    """Propositions for all products, most urgent first."""
    propositions = []
    for p in produits:
        offres_produit = [f for f in fournisseurs if f["produit_id"] == p["produit_id"]]
        prop = analyser_produit(p, offres_produit, horizon)
        if prop:
            propositions.append(prop)
    propositions.sort(key=lambda x: (PRIORITE_ORDRE[x["priorite"]], x["couverture_jours"] or 1e9))
    return propositions


def controler_budget(propositions: list[dict], budget_max: float | None) -> dict:
    """Total of the plan and, if it is over budget, which products to postpone first."""
    total = _r(sum(p["total"] for p in propositions))
    resultat = {
        "total": total,
        "budget_max": budget_max,
        "depasse": False,
        "depassement": 0.0,
        "a_reporter": [],
        "total_apres_report": total,
    }
    if budget_max is None or total <= budget_max:
        return resultat

    # Postpone the least urgent first; inside a priority, the most expensive first.
    ordre = sorted(propositions, key=lambda p: (-PRIORITE_ORDRE[p["priorite"]], -p["total"]))
    reste = total
    a_reporter = []
    for p in ordre:
        if reste <= budget_max:
            break
        a_reporter.append(p["produit_id"])
        reste = _r(reste - p["total"])

    resultat.update(depasse=True, depassement=_r(total - budget_max),
                    a_reporter=a_reporter, total_apres_report=reste)
    return resultat


def appliquer_decisions(propositions: list[dict], decisions: list[dict]) -> tuple[list[dict], list[dict]]:
    """Apply the manager's decisions. Return (lignes_finales, journal).

    decision = {"produit_id", "decision": accepte|modifie|rejete,
                "qte" (optional), "fournisseur" (optional), "commentaire" (optional)}
    """
    par_id = {d["produit_id"]: d for d in decisions}
    maintenant = datetime.now().isoformat(timespec="seconds")
    lignes, journal = [], []

    for p in propositions:
        d = par_id.get(p["produit_id"], {"decision": "rejete", "commentaire": "aucune décision"})
        decision = d["decision"]
        fournisseur, prix, delai, qte = p["fournisseur"], p["prix_unitaire"], p["delai_jours"], p["qte"]

        if decision == "modifie":
            if d.get("fournisseur") and d["fournisseur"] != p["fournisseur"]:
                offre = next((o for o in p["alternatives"] if o["fournisseur"] == d["fournisseur"]), None)
                if offre is None:
                    raise ValueError(f"{p['produit_id']}: fournisseur inconnu {d['fournisseur']!r}")
                fournisseur, prix, delai = offre["fournisseur"], offre["prix_unitaire"], offre["delai_jours"]
            if d.get("qte") is not None:
                qte = int(d["qte"])
        elif decision == "rejete":
            qte = 0
        elif decision != "accepte":
            raise ValueError(f"{p['produit_id']}: décision inconnue {decision!r}")

        total = _r(qte * prix)
        if qte > 0:
            lignes.append({"produit_id": p["produit_id"], "produit": p["produit"], "unite": p["unite"],
                           "qte": qte, "fournisseur": fournisseur, "prix_unitaire": prix,
                           "delai_jours": delai, "total": total})
        journal.append({
            "timestamp": maintenant,
            "produit_id": p["produit_id"],
            "produit": p["produit"],
            "decision": decision,
            "qte_proposee": p["qte"],
            "qte_finale": qte,
            "fournisseur_propose": p["fournisseur"],
            "fournisseur_final": fournisseur if qte > 0 else None,
            "total_propose": p["total"],
            "total_final": total,
            "commentaire": d.get("commentaire") or "",
        })
    return lignes, journal


def bons_de_commande(lignes: list[dict]) -> list[dict]:
    """Group the final lines by supplier = draft purchase orders (never sent automatically)."""
    bons: dict[str, dict] = {}
    for l in lignes:
        bon = bons.setdefault(l["fournisseur"], {"fournisseur": l["fournisseur"], "lignes": [],
                                                 "total": 0.0, "delai_jours": 0,
                                                 "statut": "brouillon_a_envoyer_par_le_gerant"})
        bon["lignes"].append({k: l[k] for k in ("produit_id", "produit", "unite", "qte", "prix_unitaire", "total")})
        bon["total"] = _r(bon["total"] + l["total"])
        bon["delai_jours"] = max(bon["delai_jours"], l["delai_jours"])
    return list(bons.values())


def statistiques(journal: list[dict]) -> dict:
    """Human Advantage metric: % of proposals accepted / modified / rejected."""
    n = len(journal)
    stats = {"total_propositions": n}
    for dec in ("accepte", "modifie", "rejete"):
        k = sum(1 for j in journal if j["decision"] == dec)
        stats[dec] = k
        stats[f"pct_{dec}"] = round(100 * k / n, 1) if n else 0.0
    stats["montant_propose"] = _r(sum(j["total_propose"] for j in journal))
    stats["montant_final"] = _r(sum(j["total_final"] for j in journal))
    return stats
