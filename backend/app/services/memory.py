"""Business memory, learning from the manager's decisions, orders in progress, sales trend.

Learning is simple on purpose, and the manager keeps the last word:
  1. we read his past decisions (approvals) and the real deliveries (receptions);
  2. after SEUIL identical corrections in a row, the app SUGGESTS a rule;
  3. the rule is used in the next plans only if the manager accepts it.
No model is trained: these are counts anybody can check in the history.
"""

import re
from statistics import median

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models.approval import Approval
from app.models.order import Order
from app.models.product import Product
from app.models.supplier import Supplier
from app.models.v2 import BusinessRule, DataIssue, LearnedRule, OrderDetail, Reception, WeeklySale

SEUIL = 2  # identical corrections needed before a suggestion
TVA = 0.20
REPORTE = "Reporté"  # comment written by the frontend when a line is postponed for the budget

# Default rules. Only the budget cap is active, so the quantities stay the ones of version 1.
DEFAULT_RULES = [
    ("budget_max", "Plafond budgétaire (DH HT)", "Au-dessus, l'app signale le dépassement et propose quoi reporter.", 50000, True),
    ("tresorerie", "Trésorerie disponible (DH)", "Solde saisi par le gérant. Les commandes approuvées ensuite sont déduites (TTC).", None, False),
    ("delai_max", "Délai de livraison maximal (jours)", "Un fournisseur plus lent n'est pris que s'il n'y a pas d'autre choix.", 3, False),
    ("bonus_prioritaire", "Fournisseur prioritaire : surcoût accepté (%)", "Garder le fournisseur prioritaire s'il coûte au maximum ce pourcentage en plus.", 3, False),
    ("jours_securite", "Marge de sécurité (jours de ventes)", "Jours de ventes ajoutés au stock de sécurité (Ramadan, Aïd, rentrée).", 2, False),
    ("tendance", "Tenir compte de la tendance des ventes", "Ventes des 2 dernières semaines comparées aux précédentes, limité à ±30 %.", None, False),
]


def ensure_default_rules(db: Session) -> None:
    if db.scalar(select(BusinessRule.id).limit(1)) is None:
        for kind, title, desc, value, active in DEFAULT_RULES:
            db.add(BusinessRule(kind=kind, title=title, description=desc, value=value, active=active))
        db.commit()


# ---------- Orders in progress ----------
def commandes_en_cours(db: Session) -> dict[int, int]:
    """product_id -> quantity approved and not delivered yet."""
    livrees = select(Reception.order_id)
    en_cours: dict[int, int] = {}
    for o in db.scalars(select(Order).where(Order.status == "approuve", Order.id.not_in(livrees))):
        en_cours[o.product_id] = en_cours.get(o.product_id, 0) + o.quantity
    return en_cours


# ---------- Sales trend ----------
def tendances(db: Session) -> dict[str, dict]:
    """sku -> {"pct": change of the last 2 weeks vs the weeks before, "semaines": [...]}."""
    par_sku: dict[str, list] = {}
    for s in db.scalars(select(WeeklySale).order_by(WeeklySale.sku, WeeklySale.week)):
        par_sku.setdefault(s.sku, []).append({"week": s.week, "quantity": s.quantity})
    out = {}
    for sku, semaines in par_sku.items():
        if len(semaines) < 4:
            continue
        q = [w["quantity"] for w in semaines]
        avant = sum(q[:-2]) / len(q[:-2])
        recent = sum(q[-2:]) / 2
        out[sku] = {"pct": round(100 * (recent - avant) / avant, 1) if avant else None, "semaines": semaines}
    return out


# ---------- Learning ----------
_FOURNISSEUR = re.compile(r"Fournisseur : (.+?) -> (.+)$")
_QUANTITE = re.compile(r"Quantité : (\d+) -> (\d+)$")


def _corrections(db: Session) -> dict[str, list[dict]]:
    """sku -> the manager's decisions, oldest first."""
    details = {d.order_id: d for d in db.scalars(select(OrderDetail))}
    rows = db.execute(
        select(Approval, Product).join(Order, Order.id == Approval.order_id)
        .join(Product, Product.id == Order.product_id).order_by(Approval.decided_at, Approval.id)
    ).all()
    out: dict[str, list[dict]] = {}
    for a, p in rows:
        if a.decision == "refuse" and (a.comment or "").startswith(REPORTE):
            continue  # postponed for the budget: says nothing about the product
        d = {"decision": a.decision, "date": a.decided_at, "commentaire": a.comment, "produit": p.name}
        detail = details.get(a.order_id)
        for part in (a.modifications or "").split(" | "):
            if m := _FOURNISSEUR.search(part):
                d["de"], d["vers"] = m.group(1), m.group(2)
            if m := _QUANTITE.search(part):
                # compare with the plain formula, not with a quantity already adapted by a learned rule
                d["qte_ia"] = detail.base_qty if detail else int(m.group(1))
                d["qte_finale"] = int(m.group(2))
        out.setdefault(p.sku, []).append(d)
    return out


def _fin_de_serie(items: list, garder) -> list:
    """The last items in a row for which garder(item) is true."""
    serie = []
    for x in reversed(items):
        if not garder(x):
            break
        serie.append(x)
    return serie[::-1]


def _abandonnee(decisions: list[dict], serie: list[dict]) -> bool:
    """He accepted the plain proposal SEUIL times since his last correction: the habit is over."""
    apres = decisions[decisions.index(serie[-1]) + 1:]
    return sum(d["decision"] == "approuve" for d in apres) >= SEUIL


def _pct(f: float) -> str:
    return f"{'+' if f >= 1 else '−'}{abs(round((f - 1) * 100))} %"


def regles_apprises(db: Session) -> list[dict]:
    """Every rule the decisions support today, with its proof and the manager's answer."""
    regles = []
    for sku, decisions in _corrections(db).items():
        nom = decisions[-1]["produit"]

        changements = [d for d in decisions if d.get("vers")]
        if changements:
            cible = changements[-1]["vers"]
            serie = _fin_de_serie(changements, lambda d: d["vers"] == cible)
            if len(serie) >= SEUIL:
                regles.append({"key": f"fournisseur|{sku}|{cible}", "type": "fournisseur", "produit_id": sku,
                               "fournisseur": cible, "produit": nom, "preuves": serie,
                               "abandonnee": _abandonnee(decisions, serie),
                               "texte": f"Appris : vous avez choisi {cible} {len(serie)} fois pour ce produit"})

        quantites = [d for d in decisions if d.get("qte_ia")]
        if quantites:
            hausse = quantites[-1]["qte_finale"] > quantites[-1]["qte_ia"]
            serie = _fin_de_serie(quantites, lambda d: d["qte_finale"] != d["qte_ia"]
                                  and (d["qte_finale"] > d["qte_ia"]) == hausse)
            if len(serie) >= SEUIL:
                facteur = max(0.5, min(2.0, median(d["qte_finale"] / d["qte_ia"] for d in serie)))
                regles.append({"key": f"quantite|{sku}|{'hausse' if hausse else 'baisse'}", "type": "quantite",
                               "produit_id": sku, "facteur": round(facteur, 3), "produit": nom, "preuves": serie,
                               "abandonnee": _abandonnee(decisions, serie),
                               "texte": f"Appris : quantité ajustée de {_pct(facteur)} comme vos {len(serie)} dernières corrections"})

        refus = _fin_de_serie(decisions, lambda d: d["decision"] == "refuse")
        if len(refus) >= SEUIL:
            regles.append({"key": f"refus|{sku}", "type": "refus", "produit_id": sku, "produit": nom, "preuves": refus,
                           "texte": f"Appris : refusé {len(refus)} fois de suite, proposé seulement si c'est urgent"})

    livraisons: dict[str, list] = {}
    for r in db.scalars(select(Reception).order_by(Reception.received_at, Reception.id)):
        livraisons.setdefault(r.supplier_name, []).append(r)
    for nom, recs in livraisons.items():
        retards = _fin_de_serie(recs, lambda r: r.actual_days > r.promised_days)
        if len(retards) >= SEUIL:
            delai = round(median(r.actual_days for r in retards))
            regles.append({"key": f"delai|{nom}|{delai}", "type": "delai", "produit_id": None, "fournisseur": nom,
                           "delai": delai, "produit": None,
                           "preuves": [{"date": r.received_at, "decision": "livraison",
                                        "commentaire": f"{r.sku} : promis {r.promised_days} j, livré en {r.actual_days} j"}
                                       for r in retards],
                           "texte": f"Appris : {nom} livre en {delai} j en réalité ({len(retards)} retards de suite)"})

    reponses = {r.key: r for r in db.scalars(select(LearnedRule))}
    for r in regles:
        rep = reponses.get(r["key"])
        r["statut"] = "a_decider" if rep is None else "acceptee" if rep.active else "ignoree"
    # An accepted rule stays until the manager switches it off or corrects the other way.
    return [r for r in regles if r["statut"] == "acceptee" or not r.pop("abandonnee", False)]


# ---------- Everything the graph needs ----------
def tresorerie(db: Session) -> dict | None:
    rule = db.scalar(select(BusinessRule).where(BusinessRule.kind == "tresorerie", BusinessRule.active))
    if rule is None or rule.value is None:
        return None
    # Dates compared in Python: SQLite compares them as text and misses the same second.
    engage = sum(o.total_amount for a, o in db.execute(
        select(Approval, Order).join(Order, Order.id == Approval.order_id).where(Approval.decision != "refuse"))
        if a.decided_at >= rule.updated_at) * (1 + TVA)
    return {"solde": rule.value, "engage": round(engage, 2)}


def memoire_pour_ia(db: Session) -> dict:
    ensure_default_rules(db)
    memoire: dict = {"notes": []}
    for r in db.scalars(select(BusinessRule).where(BusinessRule.active)):
        if r.kind == "note":
            memoire["notes"].append(f"{r.title} : {r.description}".strip(" :"))
        elif r.kind == "tendance":
            memoire["appliquer_tendance"] = True
        elif r.kind != "tresorerie" and r.value is not None:
            memoire[r.kind] = r.value if r.kind in ("budget_max", "bonus_prioritaire") else int(r.value)
    memoire["tresorerie"] = tresorerie(db)
    memoire["appris"] = [
        {k: v for k, v in r.items() if k not in ("preuves", "statut", "abandonnee")}
        for r in regles_apprises(db) if r["statut"] == "acceptee"
    ]
    return memoire


def donnees_ia(db: Session) -> tuple[list[dict], list[dict], dict, dict]:
    """Products and offers of the database in the format of the AI module."""
    products = db.scalars(select(Product).order_by(Product.sku)).all()
    suppliers = db.scalars(select(Supplier)).all()
    by_id = {p.id: p for p in products}
    en_cours, tend = commandes_en_cours(db), tendances(db)

    produits = [{
        "produit_id": p.sku,
        "produit": p.name,
        "categorie": "",           # no category in the DB: the AI matches on the name
        "unite": "unité",
        "stock_actuel": p.current_stock,
        "commandes_en_cours": en_cours.get(p.id, 0),
        "ventes_30j": p.avg_weekly_sales * 30 / 7,
        "stock_securite": p.safety_stock,
        "tendance_pct": (tend.get(p.sku) or {}).get("pct"),
    } for p in products]
    fournisseurs = [{
        "produit_id": by_id[s.product_id].sku,
        "fournisseur": s.name,
        "prix_unitaire": s.unit_price,
        "delai_jours": s.delivery_days,
        "prioritaire": s.is_priority,
    } for s in suppliers if s.product_id in by_id]
    return (produits, fournisseurs, {p.sku: p for p in products},
            {(by_id[s.product_id].sku, s.name): s for s in suppliers if s.product_id in by_id})


def problemes_ouverts(db: Session) -> list[DataIssue]:
    return list(db.scalars(select(DataIssue).where(~DataIssue.resolved).order_by(DataIssue.id.desc())))
