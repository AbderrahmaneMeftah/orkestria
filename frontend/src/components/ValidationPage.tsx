import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  Edit3,
  FileSpreadsheet,
  Minus,
  Plus,
  Printer,
  RotateCcw,
  ShieldAlert,
  XCircle,
} from 'lucide-react';
import { BusinessRule, ProductItem, PurchaseOrder, Supplier, UserAccount } from '../types';
import { BUDGET_CAP_DH, computeAvailableStock, computePoTotal, formatDH, formatPriceDH } from '../utils/orchestrator';

interface ValidationPageProps {
  currentUser: UserAccount;
  products: ProductItem[];
  purchaseOrders: PurchaseOrder[];
  selectedPoId: string;
  suppliers: Supplier[];
  businessMemory: BusinessRule[];
  onSelectPo: (id: string) => void;
  onUpdatePoLine: (
    poId: string,
    productId: string,
    updates: { finalQty?: number; selectedSupplierId?: string; unitPrice?: number; deliveryDays?: number }
  ) => void;
  onDecidePo: (
    poId: string,
    decision: 'Approuvé' | 'Révision demandée' | 'Refusé',
    note: string
  ) => void;
}

export const ValidationPage: React.FC<ValidationPageProps> = ({
  currentUser,
  products,
  purchaseOrders,
  selectedPoId,
  suppliers,
  businessMemory,
  onSelectPo,
  onUpdatePoLine,
  onDecidePo,
}) => {
  const activePo =
    purchaseOrders.find((p) => p.id === selectedPoId) || purchaseOrders[0];

  const [managerNote, setManagerNote] = useState<string>(activePo?.notes || '');
  const [actionBanner, setActionBanner] = useState<string>('');

  useEffect(() => {
    setManagerNote(activePo?.notes || '');
    setActionBanner('');
  }, [activePo?.id]);

  const canApprove =
    currentUser.role === 'Manager / Gérant' || currentUser.role === 'Administrateur';

  if (!activePo) {
    return (
      <div className="rounded-xl bg-white dark:bg-[#131F33] border border-slate-200 dark:border-slate-800 p-10 text-center space-y-2">
        <p className="text-sm font-medium text-[#132238] dark:text-white">
          Aucun bon de commande en attente de validation.
        </p>
        <p className="text-xs text-slate-500">
          Utilisez l'Assistant IA pour préparer un nouveau plan d'achat.
        </p>
      </div>
    );
  }

  const netTotal = computePoTotal(activePo.lines);
  const tva = netTotal * 0.2;
  const grossTotal = netTotal + tva;
  const budgetCapActive = businessMemory.some((r) => r.id === 'MEM-01' && r.active);
  const exceedsBudgetCap = budgetCapActive && netTotal > BUDGET_CAP_DH;
  const maxDeliveryDays = Math.max(0, ...activePo.lines.map((l) => l.deliveryDays));
  const isLocked = activePo.status === 'Approuvé' || activePo.status === 'Refusé';

  const handleExportCsv = () => {
    const headers = ['SKU', 'Produit', 'Fournisseur', 'Qte IA', 'Qte Finale', 'Prix Unitaire DH', 'Sous-Total DH'];
    const rows = activePo.lines.map((line) => {
      const supName = suppliers.find((s) => s.id === line.selectedSupplierId)?.name || line.selectedSupplierId;
      return [
        line.sku,
        `"${line.productName}"`,
        `"${supName}"`,
        line.aiRecommendedQty,
        line.finalQty,
        line.unitPrice,
        line.finalQty * line.unitPrice,
      ].join(',');
    });
    const csv = [headers.join(','), ...rows].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${activePo.reference}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleDecision = (decision: 'Approuvé' | 'Révision demandée' | 'Refusé') => {
    onDecidePo(activePo.id, decision, managerNote);
    setActionBanner(
      decision === 'Approuvé'
        ? `Bon ${activePo.reference} approuvé par ${currentUser.name} et enregistré dans l'historique d'audit.`
        : decision === 'Révision demandée'
        ? `Demande de révision enregistrée pour ${activePo.reference}.`
        : `Bon ${activePo.reference} refusé et archivé dans l'historique.`
    );
  };

  return (
    <div className="space-y-5">
      {/* Top Purchase Order Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          {purchaseOrders.map((po) => {
            const isSelected = po.id === activePo.id;
            return (
              <button
                key={po.id}
                type="button"
                onClick={() => {
                  onSelectPo(po.id);
                  setManagerNote(po.notes);
                  setActionBanner('');
                }}
                className={`px-3.5 py-2 rounded-lg text-xs font-medium border transition-colors cursor-pointer flex items-center gap-2 ${
                  isSelected
                    ? 'bg-[#132238] dark:bg-[#1E40AF] text-white border-[#132238] dark:border-[#1E40AF]'
                    : 'bg-white dark:bg-[#131F33] text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-800 hover:border-[#8B5A2B]'
                }`}
              >
                <span className="font-mono">{po.reference}</span>
                <span>·</span>
                <span>{po.status}</span>
              </button>
            );
          })}
        </div>

        <div className="text-xs text-[#5C3A21] dark:text-[#E0A978] font-medium">
          Human Advantage : modifiez quantités ou fournisseurs avant d’autoriser
        </div>
      </div>

      {actionBanner && (
        <div className="rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900 px-4 py-3 text-xs font-medium text-[#15803D] dark:text-emerald-300">
          {actionBanner}
        </div>
      )}

      {/* Main Purchase Order Sheet + Right Control Panel (Inspired by PO #119 UI) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Center Document Sheet */}
        <div className="lg:col-span-8 xl:col-span-9 rounded-xl bg-white dark:bg-[#131F33] border border-slate-200 dark:border-slate-800 overflow-hidden">
          {/* Document Header */}
          <div className="p-6 border-b border-slate-200 dark:border-slate-800 bg-[#FAF6F2] dark:bg-[#162338] flex flex-wrap items-start justify-between gap-4">
            <div className="space-y-1">
              <div className="flex items-center gap-2.5 text-xs font-mono text-[#78492A] dark:text-[#E0A978]">
                <span>Bon de Commande {activePo.reference}</span>
                <span>·</span>
                <span>{activePo.status}</span>
                {activePo.humanModified && (
                  <>
                    <span>·</span>
                    <span className="font-semibold text-[#1E40AF] dark:text-[#93C5FD]">
                      Ajusté par le responsable
                    </span>
                  </>
                )}
              </div>
              <h2 className="font-display text-xl font-semibold text-[#132238] dark:text-white">
                {activePo.title}
              </h2>
              <p className="text-xs text-slate-600 dark:text-slate-300">
                Préparé par : {activePo.createdBy} · {activePo.createdAt}
              </p>
            </div>

            <div className="grid grid-cols-2 gap-x-6 gap-y-1 text-xs">
              <div className="text-slate-500 dark:text-slate-400">Entité légale</div>
              <div className="font-medium text-[#132238] dark:text-white">{currentUser.company}</div>
              <div className="text-slate-500 dark:text-slate-400">Dernière livraison prévue</div>
              <div className="font-mono font-medium text-[#132238] dark:text-white">
                {activePo.deliveryExpectedDate} (max {maxDeliveryDays}j)
              </div>
            </div>
          </div>

          {/* Governance / Memory Warnings */}
          {exceedsBudgetCap && (
            <div className="mx-6 mt-5 p-3.5 rounded-lg bg-[#FAF6F2] dark:bg-[#241B15] border border-[#E5C9AC] dark:border-[#78492A] flex items-start gap-2.5 text-xs text-[#78492A] dark:text-[#E0A978]">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <div>
                <strong>Alerte Mémoire Métier (Plafond {formatDH(BUDGET_CAP_DH)}) :</strong> Le montant net (
                <span className="font-mono">{formatDH(netTotal)}</span>) dépasse le seuil autonome de {formatDH(BUDGET_CAP_DH)}.
                Une validation explicite du Gérant ou Administrateur est obligatoire.
              </div>
            </div>
          )}

          {/* Editable Line Items Table */}
          <div className="p-6 overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 dark:border-slate-700 text-slate-500 dark:text-slate-400">
                <tr>
                  <th className="pb-3 pr-3 font-medium">Produit & Justification IA</th>
                  <th className="pb-3 px-3 font-medium">Fournisseur (modifiable)</th>
                  <th className="pb-3 px-3 font-medium text-center">Qté IA</th>
                  <th className="pb-3 px-3 font-medium text-center">Qté Finale</th>
                  <th className="pb-3 px-3 font-medium text-right">P.U.</th>
                  <th className="pb-3 pl-3 font-medium text-right">Sous-total</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {activePo.lines.map((line) => {
                  const qtyChanged = line.finalQty !== line.aiRecommendedQty;
                  const supChanged = line.selectedSupplierId !== line.aiSupplierId;
                  const availableSuppliers = suppliers.filter((s) =>
                    s.quotes.some((q) => q.productId === line.productId)
                  );
                  const productInfo = products.find((p) => p.id === line.productId);
                  const subtotal = line.finalQty * line.unitPrice;

                  return (
                    <tr key={line.productId} className="align-top">
                      <td className="py-4 pr-3 max-w-xs space-y-1">
                        <div className="font-semibold text-[#132238] dark:text-white flex items-center gap-2">
                          <span>{line.productName}</span>
                          {(qtyChanged || supChanged) && (
                            <span className="inline-flex items-center gap-1 text-[10px] font-medium text-[#1E40AF] dark:text-[#93C5FD]">
                              <Edit3 className="w-3 h-3" />
                              Modifié
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] font-mono text-slate-400">
                          {line.sku} · {line.unit}
                        </div>
                        {productInfo && (
                          <div className="text-[11px] font-mono text-[#5C3A21] dark:text-[#E0A978]">
                            Stock: {productInfo.currentStock} · Réservé: {productInfo.reservedQty} · Dispo:{' '}
                            {computeAvailableStock(productInfo)} · En cours: {productInfo.inTransitQty} · Cible:{' '}
                            {productInfo.targetStock}
                          </div>
                        )}
                        <p className="text-[11px] text-slate-600 dark:text-slate-300 leading-relaxed">
                          {line.rationale}
                        </p>
                      </td>

                      <td className="py-4 px-3">
                        <select
                          disabled={isLocked}
                          value={line.selectedSupplierId}
                          onChange={(e) => {
                            const newSupId = e.target.value;
                            const sup = suppliers.find((s) => s.id === newSupId);
                            const quote = sup?.quotes.find((q) => q.productId === line.productId);
                            onUpdatePoLine(activePo.id, line.productId, {
                              selectedSupplierId: newSupId,
                              unitPrice: quote?.unitPrice ?? line.unitPrice,
                              deliveryDays: quote?.deliveryDays ?? line.deliveryDays,
                            });
                          }}
                          title={suppliers.find((s) => s.id === line.selectedSupplierId)?.name}
                          className="w-64 max-w-full px-2.5 py-1.5 rounded-lg bg-[#F6F7F9] dark:bg-[#19263C] border border-slate-200 dark:border-slate-700 text-xs text-[#132238] dark:text-white disabled:opacity-60"
                        >
                          {availableSuppliers.map((sup) => {
                            const q = sup.quotes.find((qt) => qt.productId === line.productId);
                            return (
                              <option key={sup.id} value={sup.id}>
                                {sup.name} ({q ? formatPriceDH(q.unitPrice) : '—'} · {q?.deliveryDays}j)
                              </option>
                            );
                          })}
                        </select>
                        <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400 mt-1">
                          Livraison : {line.deliveryDays} jour(s)
                        </div>
                      </td>

                      <td className="py-4 px-3 text-center font-mono text-slate-500 dark:text-slate-400 tabular-nums">
                        {line.aiRecommendedQty}
                      </td>

                      <td className="py-4 px-3">
                        <div className="flex items-center justify-center gap-1">
                          <button
                            type="button"
                            disabled={isLocked || line.finalQty <= 0}
                            onClick={() =>
                              onUpdatePoLine(activePo.id, line.productId, {
                                finalQty: Math.max(0, line.finalQty - 5),
                              })
                            }
                            className="w-7 h-7 rounded border border-slate-200 dark:border-slate-700 flex items-center justify-center hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40 cursor-pointer"
                            aria-label="Diminuer quantité"
                          >
                            <Minus className="w-3 h-3" />
                          </button>
                          <input
                            type="number"
                            min={0}
                            disabled={isLocked}
                            value={line.finalQty}
                            onChange={(e) =>
                              onUpdatePoLine(activePo.id, line.productId, {
                                finalQty: Math.max(0, Number(e.target.value) || 0),
                              })
                            }
                            className="w-16 text-center py-1 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#19263C] font-mono font-semibold tabular-nums"
                          />
                          <button
                            type="button"
                            disabled={isLocked}
                            onClick={() =>
                              onUpdatePoLine(activePo.id, line.productId, {
                                finalQty: line.finalQty + 5,
                              })
                            }
                            className="w-7 h-7 rounded border border-slate-200 dark:border-slate-700 flex items-center justify-center hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40 cursor-pointer"
                            aria-label="Augmenter quantité"
                          >
                            <Plus className="w-3 h-3" />
                          </button>
                        </div>
                      </td>

                      <td className="py-4 px-3 text-right font-mono tabular-nums text-slate-700 dark:text-slate-200">
                        {formatPriceDH(line.unitPrice)}
                      </td>

                      <td className="py-4 pl-3 text-right font-mono font-semibold tabular-nums text-[#132238] dark:text-white">
                        {formatDH(subtotal)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Financial Totals Footer */}
          <div className="px-6 py-5 bg-[#F8FAFC] dark:bg-[#101A2B] border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-4">
            <div className="text-xs text-slate-500 dark:text-slate-400">
              Devise : Dirham Marocain (MAD / DH) · Aucun envoi automatique sans clic d'approbation.
            </div>
            <div className="flex flex-wrap items-center gap-8 text-xs">
              <div>
                <div className="text-slate-500 dark:text-slate-400">Total Net HT</div>
                <div className="text-base font-display font-bold font-mono tabular-nums text-[#132238] dark:text-white">
                  {formatDH(netTotal)}
                </div>
              </div>
              <div>
                <div className="text-slate-500 dark:text-slate-400">TVA (20%)</div>
                <div className="text-base font-display font-semibold font-mono tabular-nums text-slate-600 dark:text-slate-300">
                  {formatDH(tva)}
                </div>
              </div>
              <div>
                <div className="text-[#5C3A21] dark:text-[#E0A978] font-medium">Total TTC</div>
                <div className="text-xl font-display font-bold font-mono tabular-nums text-[#1E40AF] dark:text-[#93C5FD]">
                  {formatDH(grossTotal)}
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Right Human Decision & Export Sidebar (Matches PO #119 reference) */}
        <div className="lg:col-span-4 xl:col-span-3 space-y-4">
          <div className="rounded-xl bg-white dark:bg-[#131F33] border border-slate-200 dark:border-slate-800 p-5 space-y-4">
            <h3 className="font-display text-sm font-semibold text-[#132238] dark:text-white">
              Décision du Responsable
            </h3>

            {!canApprove && (
              <div className="p-3 rounded-lg bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-900 text-xs text-[#B45309] dark:text-amber-300 flex items-start gap-2">
                <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
                <span>
                  Profil <strong>{currentUser.role}</strong> : vous pouvez ajuster et préparer ce bon,
                  mais l’approbation finale est réservée au Gérant ou à l’Administrateur.
                </span>
              </div>
            )}

            <div className="space-y-1.5">
              <label
                htmlFor="manager-note"
                className="block text-xs font-medium text-slate-600 dark:text-slate-300"
              >
                Note / Justification de décision
              </label>
              <textarea
                id="manager-note"
                rows={3}
                disabled={isLocked}
                value={managerNote}
                onChange={(e) => setManagerNote(e.target.value)}
                placeholder="Ex : Quantités ajustées selon prévision client Rabat..."
                className="w-full px-3 py-2 rounded-lg bg-[#F6F7F9] dark:bg-[#19263C] border border-slate-200 dark:border-slate-700 text-xs text-[#132238] dark:text-white disabled:opacity-60"
              />
            </div>

            <div className="space-y-2">
              <button
                type="button"
                disabled={!canApprove || isLocked}
                onClick={() => handleDecision('Approuvé')}
                className="w-full py-2.5 px-4 rounded-lg bg-[#1E40AF] hover:bg-[#1E3A8A] text-white text-xs font-semibold transition-colors flex items-center justify-center gap-2 cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
              >
                <CheckCircle2 className="w-4 h-4" />
                <span>Approuver et Envoyer</span>
              </button>

              <button
                type="button"
                disabled={!canApprove || isLocked}
                onClick={() => handleDecision('Révision demandée')}
                className="w-full py-2.5 px-4 rounded-lg bg-[#5C3A21] hover:bg-[#492D19] text-white text-xs font-medium transition-colors flex items-center justify-center gap-2 cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
              >
                <RotateCcw className="w-4 h-4" />
                <span>Demander Révision</span>
              </button>

              <button
                type="button"
                disabled={!canApprove || isLocked}
                onClick={() => handleDecision('Refusé')}
                className="w-full py-2.5 px-4 rounded-lg bg-white dark:bg-[#19263C] border border-red-200 dark:border-red-900 text-[#B91C1C] dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 text-xs font-medium transition-colors flex items-center justify-center gap-2 cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
              >
                <XCircle className="w-4 h-4" />
                <span>Refuser la commande</span>
              </button>
            </div>
          </div>

          <div className="rounded-xl bg-white dark:bg-[#131F33] border border-slate-200 dark:border-slate-800 p-5 space-y-3">
            <h3 className="font-display text-sm font-semibold text-[#132238] dark:text-white">
              Exports & Pièces Jointes
            </h3>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => window.print()}
                className="py-2 px-3 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:border-[#1E40AF] flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5" />
                <span>PDF</span>
              </button>
              <button
                type="button"
                onClick={handleExportCsv}
                className="py-2 px-3 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:border-[#8B5A2B] flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>CSV</span>
              </button>
            </div>
            <div className="pt-2 border-t border-slate-100 dark:border-slate-800 text-[11px] text-slate-500 dark:text-slate-400 space-y-1">
              <div className="flex items-center gap-1.5">
                <FileSpreadsheet className="w-3.5 h-3.5 text-[#1E40AF]" />
                <span>produits.xlsx</span>
              </div>
              <div className="flex items-center gap-1.5">
                <FileSpreadsheet className="w-3.5 h-3.5 text-[#8B5A2B]" />
                <span>fournisseurs.xlsx</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
