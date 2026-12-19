import React, { useState } from 'react';
import { Check, Clock, ShieldCheck, Truck, AlertTriangle, ArrowRight } from 'lucide-react';
import { PageId, ProductItem, PurchaseOrder, Supplier } from '../types';
import {
  computeAvailableStock,
  computeRecommendedQty,
  formatDH,
  formatPriceDH,
  getBestSupplierForProduct,
  getProductCoverageStatus,
} from '../utils/orchestrator';
import { CardHeader, Facts, Pill } from './ui';

interface SuppliersPageProps {
  products: ProductItem[];
  suppliers: Supplier[];
  purchaseOrders: PurchaseOrder[];
  searchQuery: string;
  onAssignSupplierToPo: (productId: string, supplierId: string, unitPrice: number, deliveryDays: number) => void;
  onNavigate: (page: PageId) => void;
}

export const SuppliersPage: React.FC<SuppliersPageProps> = ({
  products,
  suppliers,
  purchaseOrders,
  searchQuery,
  onAssignSupplierToPo,
  onNavigate,
}) => {
  const filteredProducts = products.filter(
    (p) =>
      !searchQuery.trim() ||
      p.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      p.sku.toLowerCase().includes(searchQuery.toLowerCase())
  );

  const [selectedProductId, setSelectedProductId] = useState<string>(products[0]?.id || '');
  const [priority, setPriority] = useState<'balanced' | 'fastest' | 'cheapest'>('balanced');
  const [confirmationMsg, setConfirmationMsg] = useState<string>('');

  const activeProduct =
    filteredProducts.find((p) => p.id === selectedProductId) ||
    products.find((p) => p.id === selectedProductId) ||
    filteredProducts[0] ||
    products[0];

  const qtyNeeded = activeProduct ? Math.max(computeRecommendedQty(activeProduct), 20) : 0;

  const matchingSuppliers = suppliers
    .map((sup) => {
      const quote = sup.quotes.find((q) => q.productId === activeProduct?.id);
      if (!quote) return null;
      return { supplier: sup, quote };
    })
    .filter((x): x is NonNullable<typeof x> => x !== null);

  const recommended = activeProduct
    ? getBestSupplierForProduct(activeProduct, suppliers, priority)
    : null;

  const pendingPo = purchaseOrders.find((po) => po.status === 'En attente');
  const currentPoSupplierId = pendingPo?.lines.find(
    (l) => l.productId === activeProduct?.id
  )?.selectedSupplierId;

  const handleSelectSupplier = (supId: string, price: number, days: number, supName: string) => {
    if (!activeProduct) return;
    onAssignSupplierToPo(activeProduct.id, supId, price, days);
    setConfirmationMsg(
      `${supName} affecté pour ${activeProduct.name} dans le bon de commande en attente.`
    );
  };

  return (
    <div className="space-y-5">
      {/* Top Product Selector & Priority Strategy */}
      <div className="ork-card p-5 space-y-4">
        <CardHeader
          title="Sélectionner un produit à comparer"
          subtitle="Arbitrage automatique entre coût unitaire, délai de livraison et couverture de stock"
          aside={
            <div className="flex items-center gap-1 p-1 rounded-lg bg-[#F6F7F9] dark:bg-[#101A2B] border border-slate-200 dark:border-slate-800">
              {[
                { id: 'balanced', label: 'Équilibré (IA)' },
                { id: 'fastest', label: 'Délai minimal' },
                { id: 'cheapest', label: 'Prix minimal' },
              ].map((mode) => (
                <button
                  key={mode.id}
                  type="button"
                  onClick={() => setPriority(mode.id as typeof priority)}
                  className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                    priority === mode.id
                      ? 'bg-[#132238] dark:bg-[#1E40AF] text-white'
                      : 'text-slate-600 dark:text-slate-300 hover:text-[#132238] dark:hover:text-white'
                  }`}
                >
                  {mode.label}
                </button>
              ))}
            </div>
          }
        />

        <div className="flex flex-wrap items-center gap-3 pt-1">
          <label className="ork-label" htmlFor="product-select">
            Produit
          </label>
          <select
            id="product-select"
            value={activeProduct?.id ?? ''}
            onChange={(e) => {
              setSelectedProductId(e.target.value);
              setConfirmationMsg('');
            }}
            className="ork-input min-w-[280px] max-w-full px-3 py-2 text-xs"
          >
            {[...filteredProducts]
              .sort((a, b) => a.daysUntilStockout - b.daysUntilStockout)
              .map((prod) => (
                <option key={prod.id} value={prod.id}>
                  {prod.name} · couverture {prod.daysUntilStockout.toFixed(1).replace('.', ',')} j
                </option>
              ))}
          </select>
          <span className="ork-meta">Les plus urgents :</span>
        </div>

        <div className="flex flex-wrap gap-2">
          {[...filteredProducts]
            .sort((a, b) => a.daysUntilStockout - b.daysUntilStockout)
            .slice(0, 6)
            .map((prod) => {
              const isActive = prod.id === activeProduct?.id;
              const urgent = getProductCoverageStatus(prod) === 'critique';
              return (
                <button
                  key={prod.id}
                  type="button"
                  onClick={() => {
                    setSelectedProductId(prod.id);
                    setConfirmationMsg('');
                  }}
                  className={`px-3.5 py-2 rounded-lg text-xs font-medium border transition-colors cursor-pointer flex items-center gap-2 ${
                    isActive
                      ? 'bg-[#1E40AF] text-white border-[#1E40AF]'
                      : 'bg-[#F8FAFC] dark:bg-[#18253A] text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:border-[#8B5A2B]'
                  }`}
                >
                  <span>{prod.name}</span>
                  {urgent && (
                    <span
                      className={`tabular-nums text-[11px] font-semibold ${
                        isActive ? 'text-[#E0A978]' : 'text-[#B91C1C] dark:text-red-400'
                      }`}
                    >
                      {prod.daysUntilStockout.toFixed(1).replace('.', ',')} j
                    </span>
                  )}
                </button>
              );
            })}
        </div>
      </div>

      {/* Active Product Need & AI Recommendation Context */}
      {activeProduct && (
        <div className="rounded-xl bg-[#FAF6F2] dark:bg-[#182234] border border-[#E5D5C3] dark:border-slate-700 p-5 flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-2 max-w-2xl">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <span className="text-xs font-mono font-semibold text-[#78492A] dark:text-[#E0A978]">
                {activeProduct.sku}
              </span>
              <Pill tone="bronze">{activeProduct.category}</Pill>
              <Facts
                items={[
                  { label: 'Stock', value: activeProduct.currentStock },
                  { label: 'Réservé', value: activeProduct.reservedQty },
                  { label: 'Disponible', value: computeAvailableStock(activeProduct) },
                  { label: 'En cours', value: activeProduct.inTransitQty },
                  { label: 'Cible', value: activeProduct.targetStock },
                ]}
              />
            </div>
            <h3 className="font-display text-base font-semibold tracking-[-0.01em] text-[#132238] dark:text-white">
              Besoin net calculé : {computeRecommendedQty(activeProduct)} {activeProduct.unit} (réf. comparée :{' '}
              {qtyNeeded})
            </h3>
            {recommended && (
              <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
                Recommandation OrkestrIA : <strong>{recommended.supplier.name}</strong> à{' '}
                <strong className="tabular-nums whitespace-nowrap">{formatPriceDH(recommended.unitPrice)}/u</strong>{' '}
                (livraison en <strong className="tabular-nums">{recommended.deliveryDays} jours</strong>) —{' '}
                {getProductCoverageStatus(activeProduct) === 'critique'
                  ? `couverture restante de ${activeProduct.daysUntilStockout
                      .toFixed(1)
                      .replace('.', ',')} j, un délai supérieur à 3j provoquerait une rupture.`
                  : 'meilleur équilibre fiabilité / coût total.'}
              </p>
            )}
          </div>

          <button
            type="button"
            onClick={() => onNavigate('validation')}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#5C3A21] hover:bg-[#492D19] text-white text-xs font-medium transition-colors cursor-pointer whitespace-nowrap"
          >
            <span>Voir dans Validation</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      )}

      {confirmationMsg && (
        <div className="rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900 px-4 py-3 text-xs text-[#15803D] dark:text-emerald-300 flex flex-wrap items-center justify-between gap-2">
          <span>{confirmationMsg}</span>
          <button
            type="button"
            onClick={() => onNavigate('validation')}
            className="font-semibold underline cursor-pointer whitespace-nowrap"
          >
            Ouvrir le Bon de Commande
          </button>
        </div>
      )}

      {/* Supplier Comparison Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5 items-stretch">
        {matchingSuppliers.map(({ supplier, quote }) => {
          const isRecommended = recommended?.supplier.id === supplier.id;
          const isInDraftPo = currentPoSupplierId === supplier.id;
          const totalCost = quote.unitPrice * qtyNeeded;
          const riskDelivery =
            activeProduct && quote.deliveryDays > activeProduct.daysUntilStockout;
          const moqWarning = qtyNeeded < quote.minOrderQty;

          return (
            <div
              key={supplier.id}
              className={`ork-card p-5 h-full flex flex-col gap-4 ${
                isRecommended
                  ? '!border-[#1E40AF] dark:!border-[#3B82F6] ring-1 ring-[#1E40AF]/20 dark:ring-[#3B82F6]/30'
                  : ''
              }`}
            >
              <div className="space-y-4">
                <div className="space-y-1">
                  <h4 className="ork-card-title text-base leading-snug">{supplier.name}</h4>
                  <div className="min-h-[22px] flex items-center justify-between gap-2">
                    <span className="ork-meta">{supplier.city}</span>
                    {isRecommended && <Pill tone="brand">Option IA recommandée</Pill>}
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-4 py-3.5 border-y border-slate-100 dark:border-slate-800">
                  <div className="space-y-0.5">
                    <div className="ork-meta">Prix unitaire</div>
                    <div className="text-lg font-display font-bold text-[#132238] dark:text-white tabular-nums whitespace-nowrap">
                      {formatPriceDH(quote.unitPrice)}
                    </div>
                  </div>
                  <div className="space-y-0.5">
                    <div className="ork-meta">Total ({qtyNeeded} u.)</div>
                    <div className="text-lg font-display font-bold text-[#5C3A21] dark:text-[#E0A978] tabular-nums whitespace-nowrap">
                      {formatDH(totalCost)}
                    </div>
                  </div>
                </div>

                <div className="space-y-2.5 text-xs text-slate-600 dark:text-slate-300">
                  <div className="flex items-center justify-between gap-2">
                    <span className="flex items-center gap-2">
                      <Truck className="w-3.5 h-3.5 text-[#1E40AF] dark:text-[#60A5FA] shrink-0" />
                      <span>Délai de livraison</span>
                    </span>
                    <span
                      className={`font-semibold tabular-nums whitespace-nowrap ${
                        riskDelivery ? 'text-[#B91C1C] dark:text-red-400' : 'text-[#132238] dark:text-white'
                      }`}
                    >
                      {quote.deliveryDays} jour(s)
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="flex items-center gap-2">
                      <ShieldCheck className="w-3.5 h-3.5 text-[#15803D] dark:text-emerald-400 shrink-0" />
                      <span>Ponctualité historique</span>
                    </span>
                    {supplier.performanceMeasured === false ? (
                      <span className="text-slate-400 dark:text-slate-500 italic whitespace-nowrap">
                        Non mesurée
                      </span>
                    ) : (
                      <span className="font-semibold tabular-nums whitespace-nowrap">
                        {supplier.onTimeRate}%
                      </span>
                    )}
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="flex items-center gap-2">
                      <Clock className="w-3.5 h-3.5 text-[#8B5A2B] dark:text-[#E0A978] shrink-0" />
                      <span>Conditions & MOQ</span>
                    </span>
                    <span className="tabular-nums text-right text-[#132238] dark:text-slate-200">
                      {supplier.performanceMeasured === false
                        ? quote.minOrderQty > 0
                          ? `min ${quote.minOrderQty}`
                          : 'Sans minimum'
                        : `${supplier.paymentTerms} · min ${quote.minOrderQty}`}
                    </span>
                  </div>
                </div>
              </div>

              <div className="mt-auto space-y-3 pt-1">
                {riskDelivery && (
                  <div className="p-2.5 rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 text-[11px] leading-snug text-[#B91C1C] dark:text-red-300 flex items-start gap-2">
                    <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                    <span>
                      Risque de rupture : délai ({quote.deliveryDays}j) supérieur à la couverture (
                      {activeProduct.daysUntilStockout.toFixed(1).replace('.', ',')} j).
                    </span>
                  </div>
                )}

                {moqWarning && (
                  <div className="p-2.5 rounded-lg bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-900 text-[11px] leading-snug text-[#B45309] dark:text-amber-300">
                    Quantité minimale exigée : {quote.minOrderQty} unités.
                  </div>
                )}

                <button
                  type="button"
                  onClick={() =>
                    handleSelectSupplier(
                      supplier.id,
                      quote.unitPrice,
                      quote.deliveryDays,
                      supplier.name
                    )
                  }
                  className={`w-full py-2.5 px-3 rounded-lg text-xs font-medium transition-colors cursor-pointer flex items-center justify-center gap-1.5 ${
                    isInDraftPo
                      ? 'bg-[#15803D] text-white'
                      : isRecommended
                      ? 'bg-[#1E40AF] hover:bg-[#1E3A8A] text-white'
                      : 'bg-[#F6F7F9] dark:bg-[#1A2840] hover:bg-[#132238] dark:hover:bg-[#243754] hover:text-white text-[#132238] dark:text-white border border-slate-200 dark:border-slate-700'
                  }`}
                >
                  {isInDraftPo && <Check className="w-3.5 h-3.5 shrink-0" />}
                  <span>
                    {isInDraftPo
                      ? 'Sélectionné dans le Bon de Commande'
                      : 'Choisir ce fournisseur'}
                  </span>
                </button>
              </div>
            </div>
          );
        })}
      </div>

      {/* Full Comparative Matrix Table */}
      <div className="ork-card overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800">
          <CardHeader as="h3" title="Tableau Comparatif Global des Partenaires" />
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-[#F6F7F9] dark:bg-[#101A2B] text-[11px] font-semibold text-slate-500 dark:text-slate-400 border-b border-slate-200 dark:border-slate-800">
              <tr>
                <th className="py-3 px-5 font-semibold whitespace-nowrap">Fournisseur</th>
                <th className="py-3 px-4 font-semibold whitespace-nowrap">Ville</th>
                <th className="py-3 px-4 font-semibold text-right whitespace-nowrap">Ponctualité</th>
                <th className="py-3 px-4 font-semibold text-right whitespace-nowrap">Qualité</th>
                <th className="py-3 px-4 font-semibold text-right whitespace-nowrap">Délai moyen</th>
                <th className="py-3 px-4 font-semibold whitespace-nowrap">Paiement</th>
                <th className="py-3 px-5 font-semibold whitespace-nowrap">Statut Mémoire</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {suppliers.map((sup) => (
                <tr key={sup.id} className="align-middle hover:bg-slate-50/80 dark:hover:bg-[#18253A] transition-colors">
                  <td className="py-3.5 px-5 text-[13px] font-semibold text-[#132238] dark:text-white whitespace-nowrap">
                    {sup.name}
                  </td>
                  <td className="py-3.5 px-4 text-slate-600 dark:text-slate-300 whitespace-nowrap">
                    {sup.city}
                  </td>
                  <td className="py-3.5 px-4 text-right tabular-nums whitespace-nowrap">
                    {sup.performanceMeasured === false ? (
                      <span className="text-slate-400 italic">Non mesurée</span>
                    ) : (
                      `${sup.onTimeRate}%`
                    )}
                  </td>
                  <td className="py-3.5 px-4 text-right tabular-nums whitespace-nowrap">
                    {sup.performanceMeasured === false ? (
                      <span className="text-slate-400 italic">Non mesurée</span>
                    ) : (
                      `${sup.qualityScore}/100`
                    )}
                  </td>
                  <td className="py-3.5 px-4 text-right font-medium tabular-nums whitespace-nowrap text-[#132238] dark:text-white">
                    {String(sup.avgDeliveryDays).replace('.', ',')} j
                  </td>
                  <td className="py-3.5 px-4 text-slate-600 dark:text-slate-300 whitespace-nowrap">
                    {sup.performanceMeasured === false ? (
                      <span className="text-slate-400 italic">À renseigner</span>
                    ) : (
                      sup.paymentTerms
                    )}
                  </td>
                  <td className="py-3.5 px-5 whitespace-nowrap">
                    {sup.isPreferred ? (
                      <Pill tone="brand">Prioritaire · Mémoire Métier</Pill>
                    ) : (
                      <Pill tone="neutral">Standard</Pill>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
