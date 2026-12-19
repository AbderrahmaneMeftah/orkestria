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

/** Plafond de la Mémoire Métier : au-dessus, validation explicite du gérant (même valeur que BUDGET_MAX du backend). */
export const BUDGET_CAP_DH = 50000;

// 'fr-FR' and not 'fr-MA': fr-MA writes 36.821 (dot for thousands), which looks like a decimal.
// Here: 36 821 DH and 234,53 DH everywhere. The thin space (U+202F) of fr-FR is almost
// invisible in the Outfit font, so we use a normal non-breaking space (U+00A0).
const DH_INT = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 0 });
const DH_DEC = new Intl.NumberFormat('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export function formatDH(amount: number): string {
  return `${DH_INT.format(Math.round(amount)).replace(/\u202f/g, '\u00a0')} DH`;
}

/** Unit prices: always 2 decimals with a comma (234,53 DH). */
export function formatPriceDH(amount: number): string {
  return `${DH_DEC.format(amount).replace(/\u202f/g, '\u00a0')} DH`;
}

/** Category guessed from the product name (the database has no category column yet). */
export function guessCategory(name: string): 'Alimentaire' | 'Entretien' | 'Matériaux' {
  const n = name.toLowerCase();
  if (/(détergent|detergent|javel|vaisselle|savon|lessive|papier toilette|couche|shampo|dentifrice|nettoyant)/.test(n)) {
    return 'Entretien';
  }
  if (/(ciment|plâtre|platre|carrelage|peinture|brique|fer à béton)/.test(n)) {
    return 'Matériaux';
  }
  return 'Alimentaire';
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
