from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models.order import Order
from app.models.product import Product
from app.models.supplier import Supplier
from app.models.user import User
from app.models.v2 import OrderDetail
from app.models.workflow import Workflow

# Règles métier provisoires (viendront de la Business Memory plus tard)
BUDGET_MAX = 50000  # same cap as the frontend (src/utils/orchestrator.ts BUDGET_CAP_DH)
MAX_DELIVERY_DAYS = 3
WEEKS_TO_COVER = 1


def _step(name: str, detail: str) -> dict:
    return {"name": name, "status": "termine", "detail": detail}


def order_to_dict(db: Session, order: Order) -> dict:
    product = db.get(Product, order.product_id)
    supplier = db.get(Supplier, order.supplier_id)
    detail = db.get(OrderDetail, order.id)
    return {
        "id": order.id,
        "workflow_id": order.workflow_id,
        "product_sku": product.sku,
        "product_name": product.name,
        "supplier_name": supplier.name,
        "quantity": order.quantity,
        "unit_price": order.unit_price,
        "total_amount": order.total_amount,
        "delivery_days": order.delivery_days,
        "status": order.status,
        "proposed_quantity": detail.proposed_qty if detail else None,
        "proposed_supplier": detail.proposed_supplier if detail else None,
        "priority": detail.priority if detail else None,
        "rationale": detail.rationale if detail else None,
        "learned": detail.learned if detail else [],
        "postponable": detail.postponable if detail else False,
    }


def run_mock_orchestrator(db: Session, user: User, message: str) -> tuple[Workflow, list[Order]]:
    """SIMULATION : sera remplacée par l'orchestrateur LangGraph du Membre 3."""
    workflow = Workflow(user_id=user.id, objective=message, status="en_cours", steps=[])
    db.add(workflow)
    db.flush()

    products = db.scalars(select(Product).order_by(Product.sku)).all()
    low_stock = [p for p in products if p.current_stock < p.safety_stock]

    orders: list[Order] = []
    anomalies: list[str] = []

    for p in low_stock:
        qty = round(p.avg_weekly_sales * WEEKS_TO_COVER + p.safety_stock - p.current_stock)
        if qty <= 0:
            continue

        offers = db.scalars(select(Supplier).where(Supplier.product_id == p.id)).all()
        if not offers:
            anomalies.append(f"Aucun fournisseur pour {p.name}")
            continue

        fast_offers = [s for s in offers if s.delivery_days <= MAX_DELIVERY_DAYS]
        if fast_offers:
            best = min(fast_offers, key=lambda s: s.unit_price)
        else:
            best = min(offers, key=lambda s: s.delivery_days)
            anomalies.append(f"{p.name} : aucun fournisseur sous {MAX_DELIVERY_DAYS} jours")

        order = Order(
            workflow_id=workflow.id,
            product_id=p.id,
            supplier_id=best.id,
            quantity=qty,
            unit_price=best.unit_price,
            total_amount=qty * best.unit_price,
            delivery_days=best.delivery_days,
            status="a_valider",
        )
        db.add(order)
        orders.append(order)

    total = sum(o.total_amount for o in orders)
    if total > BUDGET_MAX:
        anomalies.append(f"Budget dépassé : {total:.0f} DH > {BUDGET_MAX} DH (accord direction requis)")

    workflow.steps = [
        _step("Collecte des stocks", f"{len(products)} produits analysés"),
        _step("Analyse des ventes", "Ventes moyennes hebdomadaires lues"),
        _step("Identification des besoins", f"{len(low_stock)} produit(s) sous le stock de sécurité"),
        _step("Comparaison fournisseurs", f"Délai max {MAX_DELIVERY_DAYS} jours, prix le plus bas retenu"),
        _step("Préparation du bon de commande", f"{len(orders)} ligne(s) pour {total:.0f} DH"),
    ]

    if orders:
        workflow.status = "a_valider"
        workflow.recommendation = (
            f"Commander {len(orders)} produit(s) pour un total de {total:.0f} DH. "
            "Fournisseurs retenus : livraison rapide au meilleur prix."
        )
    else:
        workflow.status = "termine"
        workflow.recommendation = "Aucun besoin détecté : tous les stocks sont au-dessus du seuil de sécurité."

    workflow.anomalies = " | ".join(anomalies) if anomalies else None

    db.commit()
    db.refresh(workflow)
    for o in orders:
        db.refresh(o)
    return workflow, orders