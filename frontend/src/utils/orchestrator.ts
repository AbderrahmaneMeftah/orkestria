import { ProductItem, PurchaseOrderLine, Supplier } from '../types';

export const CURRENT_WEEK_LABEL = 'S50';
export const CURRENT_DATE_LABEL = '08/12/2026';
export const CRITICAL_DAYS_THRESHOLD = 4.5;
export const WATCH_DAYS_THRESHOLD = 7.0;

/**
 * Stock disponible = max(0, Stock physique - Quantités réservées)
 */
export function computeAvailableStock(product: ProductItem): number {
  return Math.max(0, product.currentStock - product.reservedQty);
}

/**
 * Formule métier du rapport NEXUS / OrkestrIA :
 * Q_à_commander = max(0, Stock_cible - Stock_disponible - Commandes_en_cours)
 */
export function computeRecommendedQty(product: ProductItem): number {
  const available = computeAvailableStock(product);
  return Math.max(0, product.targetStock - available - product.inTransitQty);
}

/**
 * Statut unifié utilisé par toutes les pages (Sidebar, Dashboard, Fournisseurs, Assistant).
 * Un produit n'est critique que s'il a moins de 4,5 jours de couverture ET un besoin net non couvert.
 */
export function getProductCoverageStatus(
  product: ProductItem
): 'critique' | 'surveiller' | 'sain' {
  const needed = computeRecommendedQty(product);
  if (product.daysUntilStockout < CRITICAL_DAYS_THRESHOLD && needed > 0) {
    return 'critique';
  }
  if (
    (product.daysUntilStockout < WATCH_DAYS_THRESHOLD && needed > 0) ||
    product.daysUntilStockout < CRITICAL_DAYS_THRESHOLD
  ) {
    return 'surveiller';
  }
  return 'sain';
}

export function getCriticalProducts(products: ProductItem[]): ProductItem[] {
  return products.filter((p) => getProductCoverageStatus(p) === 'critique');
}

export function formatDH(amount: number): string {
  return `${new Intl.NumberFormat('fr-MA', {
    maximumFractionDigits: 0,
  }).format(Math.round(amount))} DH`;
}

export function getBestSupplierForProduct(
  product: ProductItem,
  suppliers: Supplier[],
  priority: 'balanced' | 'fastest' | 'cheapest' = 'balanced'
): { supplier: Supplier; unitPrice: number; deliveryDays: number; minOrderQty: number } | null {
  const candidates = suppliers
    .map((sup) => {
      const q = sup.quotes.find((qt) => qt.productId === product.id);
      if (!q || !q.inStock) return null;
      return { supplier: sup, ...q };
    })
    .filter((c): c is NonNullable<typeof c> => c !== null);

  if (candidates.length === 0) return null;

  candidates.sort((a, b) => {
    if (priority === 'fastest') {
      if (a.deliveryDays !== b.deliveryDays) return a.deliveryDays - b.deliveryDays;
      return a.unitPrice - b.unitPrice;
    }
    if (priority === 'cheapest') {
      if (a.unitPrice !== b.unitPrice) return a.unitPrice - b.unitPrice;
      return a.deliveryDays - b.deliveryDays;
    }
    const urgent = getProductCoverageStatus(product) === 'critique';
    const scoreA =
      a.unitPrice +
      (urgent && a.deliveryDays > 3 ? 25 : 0) +
      a.deliveryDays * 2.5 -
      (a.supplier.isPreferred ? 4 : 0);
    const scoreB =
      b.unitPrice +
      (urgent && b.deliveryDays > 3 ? 25 : 0) +
      b.deliveryDays * 2.5 -
      (b.supplier.isPreferred ? 4 : 0);
    return scoreA - scoreB;
  });

  return candidates[0];
}

export function computePoTotal(lines: PurchaseOrderLine[]): number {
  return lines.reduce((sum, line) => sum + line.finalQty * line.unitPrice, 0);
}
