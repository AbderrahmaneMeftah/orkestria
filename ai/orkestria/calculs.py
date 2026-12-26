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

Version 2: an optional `memoire` dict (business rules of the manager + corrections
he accepted to reuse, see backend/app/services/memory.py) adjusts the same formulas:
  delai_max           -> suppliers slower than this are used only if there is no other choice
  bonus_prioritaire   -> a priority supplier is kept if it costs at most x % more
  jours_securite      -> extra days of sales added to the safety stock
  appliquer_tendance  -> ventes_jour * (1 + trend), the trend is limited to +/- 30 %
  appris              -> learned rules: preferred supplier, quantity factor, real delay, often refused
Without `memoire`, the results are exactly the ones of version 1.
"""

import math
from datetime import datetime

PRIORITE_ORDRE = {"urgent": 0, "moyenne": 1, "normale": 2}


def _r(x: float) -> float:
    return round(x, 2)


TENDANCE_MAX = 0.30


def ventes_par_jour(p: dict, memoire: dict | None = None) -> float:
    ventes_jour = p["ventes_30j"] / 30
    if memoire and memoire.get("appliquer_tendance") and p.get("tendance_pct"):
        ventes_jour *= 1 + max(-TENDANCE_MAX, min(TENDANCE_MAX, p["tendance_pct"] / 100))
    return ventes_jour


def _regles_apprises(memoire: dict | None, p: dict) -> list[dict]:
    return [r for r in (memoire or {}).get("appris", []) if r.get("produit_id") in (None, p["produit_id"])]


def quantite_a_commander(p: dict, horizon: int, memoire: dict | None = None) -> int:
    ventes_jour = ventes_par_jour(p, memoire)
    horizon += (memoire or {}).get("jours_securite") or 0
    besoin = ventes_jour * horizon + p["stock_securite"] - p["stock_actuel"] - p["commandes_en_cours"]
    return max(0, math.ceil(round(besoin, 6)))


def _offre(f: dict, qte: int, couverture) -> dict:
    return {
        "fournisseur": f["fournisseur"],
        "prix_unitaire": f["prix_unitaire"],
        "delai_jours": f["delai_jours"],
        "prioritaire": bool(f.get("prioritaire")),
        "total": _r(qte * f["prix_unitaire"]),
        "rupture_avant_livraison": couverture is not None and couverture < f["delai_jours"],
    }


def _choix_standard(offres: list[dict], memoire: dict) -> tuple[dict, str]:
    """offres is sorted by price. Same rule as version 1, plus delai_max and bonus_prioritaire."""
    if len(offres) == 1:
        return offres[0], "seul_fournisseur"
    a_temps = [o for o in offres if not o["rupture_avant_livraison"]]
    if not a_temps:
        return min(offres, key=lambda o: (o["delai_jours"], o["prix_unitaire"])), "plus_rapide_rupture_inevitable"
    raison_delai = False
    if memoire.get("delai_max"):
        rapides = [o for o in a_temps if o["delai_jours"] <= memoire["delai_max"]]
        if rapides:
            raison_delai = rapides[0] is not a_temps[0]
            a_temps = rapides
    choix = a_temps[0]
    if memoire.get("bonus_prioritaire"):
        plafond = choix["prix_unitaire"] * (1 + memoire["bonus_prioritaire"] / 100)
        prio = next((o for o in a_temps if o["prioritaire"] and o["prix_unitaire"] <= plafond), None)
        if prio and prio is not choix:
            return prio, "fournisseur_prioritaire"
    if raison_delai:
        return choix, "delai_max_respecte"
    return choix, "moins_cher" if choix is offres[0] else "plus_rapide_evite_rupture"


def analyser_produit(p: dict, offres_produit: list[dict], horizon: int,
                     memoire: dict | None = None) -> dict | None:
    """Return one purchase proposition for this product, or None if nothing to order."""
    if not offres_produit:
        return None

    memoire = memoire or {}
    appris = _regles_apprises(memoire, p)
    explications: list[str] = []  # the rules really used for this line, shown to the manager
    delais = {r["fournisseur"]: r for r in appris if r["type"] == "delai"}
    offres_produit = [{**f, "delai_jours": delais[f["fournisseur"]]["delai"]}
                      if f["fournisseur"] in delais else f for f in offres_produit]

    ventes_jour = ventes_par_jour(p, memoire)
    stock_dispo = p["stock_actuel"] + p["commandes_en_cours"]
    couverture = stock_dispo / ventes_jour if ventes_jour > 0 else None

    qte = quantite_a_commander(p, horizon, memoire)
    if qte == 0:
        return None
    qte_base = qte
    regle_qte = next((r for r in appris if r["type"] == "quantite"), None)
    if regle_qte:
        qte = max(1, math.ceil(round(qte * regle_qte["facteur"], 6)))
        explications.append(regle_qte["texte"])

    offres = [_offre(f, qte, couverture) for f in offres_produit]
    offres.sort(key=lambda o: (o["prix_unitaire"], o["delai_jours"]))

    choix, raison = _choix_standard(offres, memoire)
    fournisseur_base = choix["fournisseur"]
    regle_f = next((r for r in appris if r["type"] == "fournisseur"), None)
    if regle_f:
        prefere = next((o for o in offres if o["fournisseur"] == regle_f["fournisseur"]), None)
        # A learned habit never creates a stockout that the normal rule avoids.
        if prefere and prefere is not choix and (
                not prefere["rupture_avant_livraison"] or choix["rupture_avant_livraison"]):
            choix, raison = prefere, "prefere_par_le_gerant"
            explications.append(regle_f["texte"])
    if choix["fournisseur"] in delais:
        explications.append(delais[choix["fournisseur"]]["texte"])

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
        "qte_base": qte_base,                  # before the learned quantity factor
        "fournisseur_base": fournisseur_base,  # before the learned preference
        "appris": explications,
        "tendance_pct": p.get("tendance_pct"),
        "fournisseur": choix["fournisseur"],
        "prix_unitaire": choix["prix_unitaire"],
        "delai_jours": choix["delai_jours"],
        "total": choix["total"],
        "raison_choix": raison,
        "alternatives": offres,  # every supplier, for the comparison table
    }


def _souvent_refuse(prop: dict, memoire: dict | None) -> bool:
    return any(r["type"] == "refus" and r.get("produit_id") == prop["produit_id"]
               for r in (memoire or {}).get("appris", []))


def analyser_besoins(produits: list[dict], fournisseurs: list[dict], horizon: int,
                     memoire: dict | None = None) -> list[dict]:
    """Propositions for all products, most urgent first.
    A product the manager often refuses (learned rule) is proposed only when it is urgent."""
    propositions = []
    for p in produits:
        offres_produit = [f for f in fournisseurs if f["produit_id"] == p["produit_id"]]
        prop = analyser_produit(p, offres_produit, horizon, memoire)
        if prop and not (_souvent_refuse(prop, memoire) and prop["priorite"] != "urgent"):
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


TVA = 0.20


def controler_tresorerie(total_ht: float, tresorerie: dict | None) -> dict | None:
    """Cash position after the plan. tresorerie = {"solde": DH typed by the manager,
    "engage": approved orders (TTC) since he typed it}. None if he did not give it."""
    if not tresorerie or tresorerie.get("solde") is None:
        return None
    disponible = _r(tresorerie["solde"] - tresorerie.get("engage", 0))
    apres = _r(disponible - total_ht * (1 + TVA))
    return {"solde": tresorerie["solde"], "engage": _r(tresorerie.get("engage", 0)),
            "disponible": disponible, "apres_plan": apres, "insuffisante": apres < 0}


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
