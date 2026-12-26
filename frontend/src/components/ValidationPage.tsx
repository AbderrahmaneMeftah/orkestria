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
import { computeAvailableStock, computePoTotal, formatDH, formatPriceDH } from '../utils/orchestrator';
import { GroupedOrders } from './GroupedOrders';
import { CardHeader, Facts, Pill, StatusPill } from './ui';

interface ValidationPageProps {
  currentUser: UserAccount;
  products: ProductItem[];
  purchaseOrders: PurchaseOrder[];
  selectedPoId: string;
  suppliers: Supplier[];
  businessMemory: BusinessRule[];
  budgetCap: number;
  backendMode: boolean;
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
  budgetCap,
  backendMode,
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
      <div className="ork-card p-10 text-center space-y-2">
        <p className="text-sm font-medium text-[#132238] dark:text-white">
          Aucun bon de commande en attente de validation.
        </p>
        <p className="ork-card-sub">
          Utilisez l'Assistant IA pour préparer un nouveau plan d'achat.
        </p>
      </div>
    );
  }

  const netTotal = computePoTotal(activePo.lines);
  const tva = netTotal * 0.2;
  const grossTotal = netTotal + tva;
  const budgetCapActive = businessMemory.some((r) => r.id === 'MEM-01' && r.active);
  const exceedsBudgetCap = budgetCapActive && netTotal > budgetCap;
  const maxDeliveryDays = Math.max(0, ...activePo.lines.map((l) => l.deliveryDays));
  const isLocked = activePo.status === 'Approuvé' || activePo.status === 'Refusé';

  const toPostpone = activePo.lines.filter((l) => l.postponable && l.finalQty > 0);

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
                <span className="font-mono font-semibold">{po.reference}</span>
                {isSelected ? (
                  <span className="rounded-full px-2 py-0.5 text-[11px] bg-white/15 text-white whitespace-nowrap">
                    {po.status}
                  </span>
                ) : (
                  <StatusPill status={po.status} />
                )}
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

      {backendMode && activePo.status === 'Approuvé' && activePo.workflowId && (
        <GroupedOrders workflowId={activePo.workflowId} company={currentUser.company} />
      )}

      {/* Main Purchase Order Sheet + Right Control Panel (Inspired by PO #119 UI) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Center Document Sheet */}
        <div className="lg:col-span-8 xl:col-span-9 ork-card overflow-hidden">
          {/* Document Header */}
          <div className="p-5 sm:p-6 border-b border-slate-200 dark:border-slate-800 bg-[#FAF6F2] dark:bg-[#162338] flex flex-wrap items-start justify-between gap-4">
            <div className="space-y-1.5 min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs font-medium text-[#78492A] dark:text-[#E0A978]">
                  Bon de Commande <span className="font-mono font-semibold">{activePo.reference}</span>
                </span>
                <StatusPill status={activePo.status} />
                {activePo.humanModified && (
                  <Pill tone="brand">Ajusté par le responsable</Pill>
                )}
              </div>
              <h2 className="font-display text-lg sm:text-xl font-semibold tracking-[-0.015em] text-[#132238] dark:text-white leading-snug">
                {activePo.title}
              </h2>
              <p className="text-xs text-slate-600 dark:text-slate-300">
                Préparé par : {activePo.createdBy} · {activePo.createdAt}
              </p>
            </div>

            <div className="grid grid-cols-[auto_auto] gap-x-5 gap-y-1.5 text-xs shrink-0">
              <div className="ork-label">Entité légale</div>
              <div className="font-medium text-[#132238] dark:text-white whitespace-nowrap">
                {currentUser.company}
              </div>
              <div className="ork-label">Dernière livraison prévue</div>
              <div className="font-medium tabular-nums text-[#132238] dark:text-white whitespace-nowrap">
                {activePo.deliveryExpectedDate} (max {maxDeliveryDays}j)
              </div>
            </div>
          </div>

          {/* Governance / Memory Warnings */}
          {exceedsBudgetCap && (
            <div className="mx-5 sm:mx-6 mt-5 p-3.5 rounded-lg bg-[#FAF6F2] dark:bg-[#241B15] border border-[#E5C9AC] dark:border-[#78492A] flex items-start gap-2.5 text-xs text-[#78492A] dark:text-[#E0A978] leading-relaxed">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <div>
                <strong>Alerte Mémoire Métier (Plafond {formatDH(budgetCap)}) :</strong> Le montant net (
                <span className="font-semibold tabular-nums whitespace-nowrap">{formatDH(netTotal)}</span>) dépasse le seuil autonome de {formatDH(budgetCap)}.
                Une validation explicite du Gérant ou Administrateur est obligatoire.
                {toPostpone.length > 0 && !isLocked && (
                  <div className="mt-2 flex flex-wrap items-center gap-2">
                    <span>OrkestrIA propose de reporter : {toPostpone.map((l) => l.productName).join(', ')}.</span>
                    <button
                      type="button"
                      onClick={() => toPostpone.forEach((l) => onUpdatePoLine(activePo.id, l.productId, { finalQty: 0 }))}
                      className="px-2.5 py-1 rounded-md bg-[#5C3A21] hover:bg-[#492D19] text-white font-medium transition-colors cursor-pointer"
                    >
                      Reporter ces {toPostpone.length} produits
                    </button>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Editable Line Items Table */}
          <div className="p-4 sm:p-5 overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 dark:border-slate-700 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                <tr>
                  <th className="pb-3 pr-3 font-semibold">Produit & Justification IA</th>
                  <th className="pb-3 px-2 font-semibold whitespace-nowrap">Fournisseur (modifiable)</th>
                  <th className="pb-3 px-2 font-semibold text-center whitespace-nowrap">Qté IA</th>
                  <th className="pb-3 px-2 font-semibold text-center whitespace-nowrap">Qté Finale</th>
                  <th className="pb-3 px-2 font-semibold text-right whitespace-nowrap">P.U.</th>
                  <th className="pb-3 pl-2 font-semibold text-right whitespace-nowrap">Sous-total</th>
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
                    <tr
                      key={line.productId}
                      className="align-top hover:bg-slate-50/70 dark:hover:bg-[#17243A]/60 transition-colors"
                    >
                      <td className="py-4 pr-3 min-w-[155px] max-w-[240px] space-y-1.5">
                        <div className="text-[13px] font-semibold text-[#132238] dark:text-white flex flex-wrap items-center gap-2 leading-snug">
                          <span>{line.productName}</span>
                          {line.urgent && <Pill tone="danger">Urgent</Pill>}
                          {line.postponable && line.finalQty === 0 && <Pill tone="warning">Reporté</Pill>}
                          {(qtyChanged || supChanged) && (
                            <Pill tone="brand">
                              <Edit3 className="w-3 h-3" />
                              Modifié
                            </Pill>
                          )}
                        </div>
                        <div className="ork-meta font-mono">
                          {line.sku} · {line.unit}
                        </div>
                        {productInfo && (
                          <Facts
                            items={[
                              { label: 'Stock', value: productInfo.currentStock },
                              { label: 'Réservé', value: productInfo.reservedQty },
                              { label: 'Dispo', value: computeAvailableStock(productInfo) },
                              { label: 'En cours', value: productInfo.inTransitQty },
                              { label: 'Cible', value: productInfo.targetStock },
                            ]}
                          />
                        )}
                        <p className="text-[11px] text-slate-600 dark:text-slate-300 leading-relaxed">
                          {line.rationale}
                        </p>
                        {line.learned?.map((t) => (
                          <p key={t} className="text-[11px] font-medium text-[#1E40AF] dark:text-[#93C5FD] leading-relaxed">
                            {t}
                          </p>
                        ))}
                      </td>

                      <td className="py-4 px-2">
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
                          className="ork-input w-[248px] max-w-full px-2 py-1.5 text-[11.5px]"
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
                        <div className="ork-meta tabular-nums mt-1.5">
                          Livraison : {line.deliveryDays} jour(s)
                        </div>
                      </td>

                      <td className="py-4 px-2 text-center text-slate-500 dark:text-slate-400 tabular-nums whitespace-nowrap">
                        {line.aiRecommendedQty}
                      </td>

                      <td className="py-4 px-2">
                        <div className="flex items-center justify-center gap-1 whitespace-nowrap">
                          <button
                            type="button"
                            disabled={isLocked || line.finalQty <= 0}
                            onClick={() =>
                              onUpdatePoLine(activePo.id, line.productId, {
                                finalQty: Math.max(0, line.finalQty - 5),
                              })
                            }
                            className="w-7 h-7 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#19263C] text-slate-700 dark:text-slate-200 flex items-center justify-center hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40 transition-colors cursor-pointer"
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
                            className="ork-input w-13 h-7 text-center bg-white dark:bg-[#19263C] font-semibold tabular-nums"
                          />
                          <button
                            type="button"
                            disabled={isLocked}
                            onClick={() =>
                              onUpdatePoLine(activePo.id, line.productId, {
                                finalQty: line.finalQty + 5,
                              })
                            }
                            className="w-7 h-7 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#19263C] text-slate-700 dark:text-slate-200 flex items-center justify-center hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40 transition-colors cursor-pointer"
                            aria-label="Augmenter quantité"
                          >
                            <Plus className="w-3 h-3" />
                          </button>
                        </div>
                      </td>

                      <td className="py-4 px-2 text-right tabular-nums whitespace-nowrap text-slate-700 dark:text-slate-200">
                        {formatPriceDH(line.unitPrice)}
                      </td>

                      <td className="py-4 pl-2 text-right font-semibold tabular-nums whitespace-nowrap text-[#132238] dark:text-white">
                        {formatDH(subtotal)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Financial Totals Footer */}
          <div className="px-5 sm:px-6 py-5 bg-[#F8FAFC] dark:bg-[#101A2B] border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-4">
            <div className="text-xs text-slate-500 dark:text-slate-400">
              Devise : Dirham Marocain (MAD / DH) · L’app n’envoie jamais de commande toute seule.
            </div>
            <div className="flex flex-wrap items-baseline gap-6 sm:gap-8 text-xs">
              <div className="space-y-0.5">
                <div className="ork-label">Total Net HT</div>
                <div className="text-base font-display font-bold tabular-nums whitespace-nowrap text-[#132238] dark:text-white">
                  {formatDH(netTotal)}
                </div>
              </div>
              <div className="space-y-0.5">
                <div className="ork-label">TVA (20%)</div>
                <div className="text-base font-display font-semibold tabular-nums whitespace-nowrap text-slate-600 dark:text-slate-300">
                  {formatDH(tva)}
                </div>
              </div>
              <div className="space-y-0.5">
                <div className="text-xs font-medium text-[#5C3A21] dark:text-[#E0A978]">Total TTC</div>
                <div className="text-xl font-display font-bold tabular-nums whitespace-nowrap text-[#1E40AF] dark:text-[#93C5FD]">
                  {formatDH(grossTotal)}
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Right Human Decision & Export Sidebar (Matches PO #119 reference) */}
        <div className="lg:col-span-4 xl:col-span-3 space-y-5">
          <div className="ork-card p-5 space-y-4">
            <CardHeader as="h3" title="Décision du Responsable" />

            {!canApprove && (
              <div className="p-3 rounded-lg bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-900 text-xs text-[#B45309] dark:text-amber-300 flex items-start gap-2 leading-relaxed">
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
                className="ork-input w-full px-3 py-2 text-xs leading-relaxed"
              />
            </div>

            <div className="space-y-2.5">
              <button
                type="button"
                disabled={!canApprove || isLocked}
                onClick={() => handleDecision('Approuvé')}
                className="w-full py-2.5 px-4 rounded-lg bg-[#1E40AF] hover:bg-[#1E3A8A] text-white text-xs font-semibold transition-colors flex items-center justify-center gap-2 cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
              >
                <CheckCircle2 className="w-4 h-4" />
                <span>Approuver</span>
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

          <div className="ork-card p-5 space-y-4">
            <CardHeader as="h3" title="Exports & Pièces Jointes" />
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => window.print()}
                className="py-2 px-3 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:border-[#1E40AF] hover:bg-slate-50 dark:hover:bg-[#19263C] transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5" />
                <span>PDF</span>
              </button>
              <button
                type="button"
                onClick={handleExportCsv}
                className="py-2 px-3 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:border-[#8B5A2B] hover:bg-slate-50 dark:hover:bg-[#19263C] transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>CSV</span>
              </button>
            </div>
            <div className="pt-3 border-t border-slate-100 dark:border-slate-800 ork-meta space-y-1.5">
              <div className="flex items-center gap-2">
                <FileSpreadsheet className="w-3.5 h-3.5 text-[#1E40AF] dark:text-[#60A5FA] shrink-0" />
                <span>produits.xlsx</span>
              </div>
              <div className="flex items-center gap-2">
                <FileSpreadsheet className="w-3.5 h-3.5 text-[#8B5A2B] dark:text-[#E0A978] shrink-0" />
                <span>fournisseurs.xlsx</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
