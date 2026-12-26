"""Version 2 endpoints: business memory, learning, deliveries, simulator, grouped orders,
WhatsApp / photo / PDF import, data problems."""

from typing import Literal

from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile
from pydantic import BaseModel, Field
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.database import get_db
from app.dependencies import get_current_user, require_roles
from app.models.order import Order
from app.models.product import Product
from app.models.supplier import Supplier
from app.models.user import User
from app.models.v2 import BusinessRule, DataIssue, LearnedRule, Reception
from app.models.workflow import Workflow
from app.services import ai_orchestrator  # noqa: F401  (adds the ai/ folder to sys.path)
from app.services.memory import (TVA, donnees_ia, ensure_default_rules, memoire_pour_ia,
                                 problemes_ouverts, regles_apprises, tendances, tresorerie)

router = APIRouter(tags=["Version 2"])
gerant = require_roles("admin", "manager")


# ---------- Mémoire métier ----------
class RuleIn(BaseModel):
    kind: Literal["budget_max", "delai_max", "bonus_prioritaire", "jours_securite", "tendance", "tresorerie", "note"] = "note"
    title: str = Field(min_length=2, max_length=150)
    description: str = Field(default="", max_length=500)
    value: float | None = Field(default=None, ge=0, le=1e9)


class RulePatch(BaseModel):
    active: bool | None = None
    value: float | None = Field(default=None, ge=0, le=1e9)


def _regle(r: BusinessRule) -> dict:
    return {"id": r.id, "kind": r.kind, "title": r.title, "description": r.description,
            "value": r.value, "active": r.active}


@router.get("/memory")
def get_memory(db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    ensure_default_rules(db)
    return {"rules": [_regle(r) for r in db.scalars(select(BusinessRule).order_by(BusinessRule.id))],
            "learned": regles_apprises(db), "treasury": tresorerie(db)}


@router.post("/memory/rules", status_code=201)
def add_rule(data: RuleIn, db: Session = Depends(get_db), user: User = Depends(gerant)):
    if data.kind != "note":
        raise HTTPException(400, "Cette règle existe déjà : modifiez sa valeur.")
    rule = BusinessRule(kind="note", title=data.title.strip(), description=data.description.strip(), active=True)
    db.add(rule)
    db.commit()
    return _regle(rule)


@router.patch("/memory/rules/{rule_id}")
def patch_rule(rule_id: int, data: RulePatch, db: Session = Depends(get_db), user: User = Depends(gerant)):
    rule = db.get(BusinessRule, rule_id)
    if not rule:
        raise HTTPException(404, "Règle introuvable")
    if data.value is not None and data.value != rule.value:
        rule.value = data.value
        rule.updated_at = func.now()  # the treasury is counted from this moment
    if data.active is not None:
        if data.active and rule.value is None and rule.kind not in ("note", "tendance"):
            raise HTTPException(400, "Donnez d'abord une valeur à cette règle.")
        rule.active = data.active
    db.commit()
    db.refresh(rule)
    return _regle(rule)


@router.delete("/memory/rules/{rule_id}", status_code=204)
def delete_rule(rule_id: int, db: Session = Depends(get_db), user: User = Depends(gerant)):
    rule = db.get(BusinessRule, rule_id)
    if not rule or rule.kind != "note":
        raise HTTPException(400, "Seules vos notes peuvent être supprimées. Désactivez les autres règles.")
    db.delete(rule)
    db.commit()


# ---------- Apprentissage ----------
class LearnedAnswer(BaseModel):
    key: str
    active: bool | None  # None = back to "not decided"


@router.post("/memory/learned")
def answer_learned(data: LearnedAnswer, db: Session = Depends(get_db), user: User = Depends(gerant)):
    if data.key not in {r["key"] for r in regles_apprises(db)}:
        raise HTTPException(404, "Cette suggestion n'est plus d'actualité.")
    rep = db.get(LearnedRule, data.key)
    if data.active is None:
        if rep:
            db.delete(rep)
    elif rep:
        rep.active, rep.decided_by, rep.decided_at = data.active, user.full_name, func.now()
    else:
        db.add(LearnedRule(key=data.key, active=data.active, decided_by=user.full_name))
    db.commit()
    return regles_apprises(db)


# ---------- Réception des livraisons (magasinier) ----------
class ReceptionIn(BaseModel):
    received_qty: int = Field(ge=0, le=1_000_000)
    actual_days: int = Field(ge=0, le=365)
    note: str | None = Field(default=None, max_length=500)


@router.get("/receptions")
def list_receptions(db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    recues = {r.order_id: r for r in db.scalars(select(Reception))}
    rows = db.execute(select(Order, Product, Supplier).join(Product, Product.id == Order.product_id)
                      .join(Supplier, Supplier.id == Order.supplier_id)
                      .where(Order.status == "approuve").order_by(Order.id.desc())).all()
    out = []
    for o, p, s in rows:
        r = recues.get(o.id)
        out.append({"order_id": o.id, "workflow_id": o.workflow_id, "sku": p.sku, "product_name": p.name,
                    "supplier_name": s.name, "ordered_qty": o.quantity, "promised_days": o.delivery_days,
                    "current_stock": p.current_stock, "received": r is not None,
                    "received_qty": r.received_qty if r else None, "actual_days": r.actual_days if r else None,
                    "note": r.note if r else None, "received_by": r.received_by if r else None,
                    "received_at": r.received_at if r else None})
    return out


@router.post("/receptions/{order_id}", status_code=201)
def receive(order_id: int, data: ReceptionIn, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    """The stock goes up by what really arrived, not by what was ordered."""
    order = db.scalar(select(Order).where(Order.id == order_id).with_for_update())
    if not order or order.status != "approuve":
        raise HTTPException(404, "Commande approuvée introuvable")
    if db.scalar(select(Reception).where(Reception.order_id == order_id)):
        raise HTTPException(400, "Cette livraison est déjà enregistrée")
    product, supplier = db.get(Product, order.product_id), db.get(Supplier, order.supplier_id)
    db.add(Reception(order_id=order.id, sku=product.sku, supplier_name=supplier.name, ordered_qty=order.quantity,
                     received_qty=data.received_qty, promised_days=order.delivery_days,
                     actual_days=data.actual_days, note=(data.note or "").strip() or None,
                     received_by=user.full_name))
    product.current_stock += data.received_qty
    db.commit()
    return {"sku": product.sku, "current_stock": product.current_stock,
            "missing": max(0, order.quantity - data.received_qty),
            "late_days": max(0, data.actual_days - order.delivery_days)}


# ---------- Bons de commande groupés ----------
@router.get("/workflows/{workflow_id}/purchase-orders")
def purchase_orders(workflow_id: int, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    """One purchase order per supplier with the approved lines. Nothing is sent automatically."""
    from orkestria.calculs import bons_de_commande

    workflow = db.get(Workflow, workflow_id)
    if not workflow or (user.role == "employee" and workflow.user_id != user.id):
        raise HTTPException(404, "Workflow introuvable")
    rows = db.execute(select(Order, Product, Supplier).join(Product, Product.id == Order.product_id)
                      .join(Supplier, Supplier.id == Order.supplier_id)
                      .where(Order.workflow_id == workflow_id, Order.status == "approuve")
                      .order_by(Supplier.name, Product.sku)).all()
    bons = bons_de_commande([{"produit_id": p.sku, "produit": p.name, "unite": "unité", "qte": o.quantity,
                              "fournisseur": s.name, "prix_unitaire": o.unit_price, "delai_jours": o.delivery_days,
                              "total": o.total_amount} for o, p, s in rows])
    for i, b in enumerate(bons, 1):
        b["reference"] = f"BC-2026-{workflow_id:03d}-{i}"
        b["total_ttc"] = round(b["total"] * (1 + TVA), 2)
        b["message"] = "\n".join(
            [f"Bonjour {b['fournisseur']},", f"Bon de commande {b['reference']} :"]
            + [f"- {l['qte']} x {l['produit']}" for l in b["lignes"]]
            + [f"Total : {b['total']:,.2f} DH HT".replace(",", " ").replace(".", ","),
               f"Livraison souhaitée sous {b['delai_jours']} jour(s). Merci de confirmer."])
    return bons


# ---------- Simulateur ----------
class ScenarioIn(BaseModel):
    horizon_jours: int = Field(default=7, ge=1, le=60)
    ventes_pct: float = Field(default=0, ge=-90, le=300)
    prix_pct: float = Field(default=0, ge=-50, le=200)
    fournisseur: str | None = None
    fournisseur_retard: int = Field(default=0, ge=0, le=60)
    fournisseur_absent: bool = False
    budget_max: float | None = Field(default=None, ge=0)


@router.post("/simulate")
def simulate(data: ScenarioIn, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    """Same formulas as the real plan, other inputs. Nothing is written in the database."""
    from orkestria import calculs

    produits, offres, _, _ = donnees_ia(db)
    memoire = memoire_pour_ia(db)

    def resume(ps, os_, horizon, budget_max):
        props = calculs.analyser_besoins(ps, os_, horizon, memoire)
        budget = calculs.controler_budget(props, budget_max)
        return {
            "nb_produits": len(props),
            "nb_urgents": sum(p["priorite"] == "urgent" for p in props),
            "nb_ruptures": sum(p["couverture_jours"] is not None and p["couverture_jours"] < p["delai_jours"] for p in props),
            "total_ht": budget["total"], "total_ttc": round(budget["total"] * (1 + TVA), 2),
            "depassement": budget["depassement"], "nb_a_reporter": len(budget["a_reporter"]),
            "budget_max": budget_max,
            "tresorerie": calculs.controler_tresorerie(budget["total"], memoire.get("tresorerie")),
        }, props

    base, props_base = resume(produits, offres, 7, memoire.get("budget_max"))

    ps = [{**p, "ventes_30j": p["ventes_30j"] * (1 + data.ventes_pct / 100)} for p in produits]
    os_ = [{**o, "prix_unitaire": round(o["prix_unitaire"] * (1 + data.prix_pct / 100), 2)} for o in offres]
    if data.fournisseur:
        if data.fournisseur_absent:
            os_ = [o for o in os_ if o["fournisseur"] != data.fournisseur]
        else:
            os_ = [{**o, "delai_jours": o["delai_jours"] + data.fournisseur_retard}
                   if o["fournisseur"] == data.fournisseur else o for o in os_]
    budget_max = data.budget_max if data.budget_max is not None else memoire.get("budget_max")
    scenario, props = resume(ps, os_, data.horizon_jours, budget_max)

    # Three ways to buy for the same scenario. Learned preferences would hide the difference.
    par_produit: dict[str, list] = {}
    for o in os_:
        par_produit.setdefault(o["produit_id"], []).append(o)
    moins_cher = [min(l, key=lambda o: (o["prix_unitaire"], o["delai_jours"])) for l in par_produit.values()]
    plus_rapide = [min(l, key=lambda o: (o["delai_jours"], o["prix_unitaire"])) for l in par_produit.values()]
    strategies = [
        {"nom": "OrkestrIA", "description": "Le moins cher qui livre avant la rupture", **scenario},
        {"nom": "Toujours le moins cher", "description": "Sans regarder le délai",
         **resume(ps, moins_cher, data.horizon_jours, budget_max)[0]},
        {"nom": "Toujours le plus rapide", "description": "Sans regarder le prix",
         **resume(ps, plus_rapide, data.horizon_jours, budget_max)[0]},
    ]

    avant = {p["produit_id"]: p for p in props_base}
    apres = {p["produit_id"]: p for p in props}
    sans_offre = {p["produit_id"] for p in ps if p["ventes_30j"] > 0} - set(par_produit)
    changements = []
    for sku in sorted(set(avant) | set(apres)):
        a, b = avant.get(sku), apres.get(sku)
        if a and b and a["qte"] == b["qte"] and a["fournisseur"] == b["fournisseur"]:
            continue
        changements.append({
            "sku": sku, "produit": (b or a)["produit"],
            "avant": f"{a['qte']} chez {a['fournisseur']}" if a else "rien",
            "apres": f"{b['qte']} chez {b['fournisseur']}" if b
            else "aucun fournisseur" if sku in sans_offre else "rien",
        })
    return {"base": base, "scenario": scenario, "strategies": strategies, "changements": changements,
            "sans_fournisseur": sorted(p["produit"] for p in ps if p["produit_id"] in sans_offre)}


# ---------- Tendance des ventes ----------
@router.get("/sales/trends")
def sales_trends(db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    noms = {p.sku: p.name for p in db.scalars(select(Product))}
    return sorted(({"sku": k, "product_name": noms[k], **v} for k, v in tendances(db).items()
                   if k in noms and v["pct"] is not None), key=lambda t: -abs(t["pct"]))


# ---------- Problèmes de données ----------
class StockFix(BaseModel):
    field: Literal["current_stock", "safety_stock", "avg_weekly_sales"]
    value: float = Field(ge=0, le=1e9)


@router.get("/data-issues")
def data_issues(db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    return [{"id": i.id, "source": i.source, "sku": i.sku, "kind": i.kind, "field": i.field,
             "message": i.message} for i in problemes_ouverts(db)]


@router.post("/data-issues/{issue_id}/resolve")
def resolve_issue(issue_id: int, data: StockFix | None = None, db: Session = Depends(get_db),
                  user: User = Depends(gerant)):
    """With a value: correct the product. Without: the manager has seen it."""
    issue = db.get(DataIssue, issue_id)
    if not issue:
        raise HTTPException(404, "Problème introuvable")
    if data is not None:
        product = db.scalar(select(Product).where(Product.sku == issue.sku))
        if not product or data.field != issue.field:
            raise HTTPException(400, "Cette valeur ne correspond pas au problème.")
        setattr(product, data.field, data.value if data.field == "avg_weekly_sales" else int(data.value))
    issue.resolved = True
    db.commit()
    return {"ok": True}


# ---------- Import WhatsApp / photo / PDF ----------
class LigneConfirmee(BaseModel):
    type: Literal["offre", "stock"]
    sku: str
    fournisseur: str | None = Field(default=None, max_length=150)
    prix_unitaire: float | None = Field(default=None, gt=0, le=1e7)
    delai_jours: int | None = Field(default=None, ge=0, le=365)
    quantite: int | None = Field(default=None, ge=0, le=1_000_000)


class Confirmation(BaseModel):
    lignes: list[LigneConfirmee] = Field(min_length=1, max_length=500)


@router.post("/import/extract")
async def extract(text: str = Form(default=""), file: UploadFile | None = File(default=None),
                  db: Session = Depends(get_db), user: User = Depends(gerant)):
    """Read the document and return rows to check. Writes nothing."""
    from starlette.concurrency import run_in_threadpool

    from orkestria import extraction

    contenu, mime = None, ""
    if file is not None:
        contenu = await file.read(extraction.MAX_BYTES + 1)
        mime = file.content_type or ""
        if (file.filename or "").lower().endswith(".txt"):  # WhatsApp "Exporter la discussion"
            text, contenu = contenu.decode("utf-8", errors="replace"), None
    if not contenu and not text.strip():
        raise HTTPException(400, "Collez un message ou choisissez un fichier.")
    try:
        lignes, source = await run_in_threadpool(extraction.extraire, text[:50_000], contenu, mime)
    except extraction.ExtractionError as e:
        raise HTTPException(400, str(e))

    produits = db.scalars(select(Product)).all()
    catalogue = [{"sku": p.sku, "name": p.name} for p in produits]
    par_sku = {p.sku: p for p in produits}
    fournisseurs = sorted(set(db.scalars(select(Supplier.name))))
    out = []
    for l in lignes:
        sku, score = extraction.trouver_produit(l["produit"], catalogue)
        nom_f = extraction.trouver_fournisseur(l["fournisseur"], fournisseurs)
        offre = db.scalar(select(Supplier).where(Supplier.name == nom_f, Supplier.product_id == par_sku[sku].id)) \
            if sku and nom_f else None
        out.append({**l, "sku": sku, "score": score, "fournisseur": nom_f, "texte_lu": l["produit"],
                    "ancien_prix": offre.unit_price if offre else None,
                    "ancien_delai": offre.delivery_days if offre else None,
                    "ancien_stock": par_sku[sku].current_stock if sku else None})
    return {"source": source, "lignes": out}


@router.post("/import/confirm")
def confirm(data: Confirmation, db: Session = Depends(get_db), user: User = Depends(gerant)):
    """Write the rows the user checked. All or nothing."""
    offres, stocks = 0, 0
    for l in data.lignes:
        product = db.scalar(select(Product).where(Product.sku == l.sku))
        if not product:
            raise HTTPException(400, f"Produit inconnu : {l.sku}")
        if l.type == "stock":
            if l.quantite is None:
                raise HTTPException(400, f"{product.name} : quantité manquante")
            product.current_stock = l.quantite
            stocks += 1
            continue
        nom = (l.fournisseur or "").strip()
        if not nom or l.prix_unitaire is None:
            raise HTTPException(400, f"{product.name} : fournisseur ou prix manquant")
        offre = db.scalar(select(Supplier).where(Supplier.name == nom, Supplier.product_id == product.id))
        if offre:
            offre.unit_price = l.prix_unitaire
            if l.delai_jours is not None:
                offre.delivery_days = l.delai_jours
        elif l.delai_jours is None:
            raise HTTPException(400, f"{product.name} : donnez le délai de {nom} (nouvelle offre)")
        else:
            db.add(Supplier(name=nom, product_id=product.id, unit_price=l.prix_unitaire,
                            delivery_days=l.delai_jours, is_priority=False))
            db.flush()
        offres += 1
    db.commit()
    return {"offres": offres, "stocks": stocks}
