import React, { useRef, useState } from 'react';
import * as XLSX from 'xlsx';
import {
  AlertTriangle,
  ArrowUpRight,
  CheckCircle2,
  Clock,
  FileSpreadsheet,
  Package,
  TrendingUp,
  Upload,
  ChevronRight,
  Sparkles,
  RefreshCw,
} from 'lucide-react';
import { WEEKLY_FORECAST_SERIES } from '../data/mockData';
import {
  DataSource,
  HistoryEntry,
  PageId,
  ProductItem,
  PurchaseOrder,
  Supplier,
  WorkflowItem,
} from '../types';
import {
  CURRENT_WEEK_LABEL,
  computeAvailableStock,
  computePoTotal,
  computeRecommendedQty,
  formatDH,
  getCriticalProducts,
  getProductCoverageStatus,
} from '../utils/orchestrator';

interface DashboardPageProps {
  products: ProductItem[];
  suppliers: Supplier[];
  history: HistoryEntry[];
  dataSources: DataSource[];
  workflows: WorkflowItem[];
  purchaseOrders: PurchaseOrder[];
  searchQuery: string;
  onImportProducts: (newProducts: ProductItem[], fileName: string) => void;
  /** Connected to the backend: the file is imported into the database. Returns a message. */
  onImportFileToBackend?: (file: File) => Promise<string>;
  onSyncSource: (sourceId: string) => void;
  onNavigate: (page: PageId) => void;
  onOpenPo: (poId: string) => void;
  onLaunchAssistantPrompt: (prompt: string) => void;
}

export const DashboardPage: React.FC<DashboardPageProps> = ({
  products,
  suppliers,
  history,
  dataSources,
  workflows,
  purchaseOrders,
  searchQuery,
  onImportProducts,
  onImportFileToBackend,
  onSyncSource,
  onNavigate,
  onOpenPo,
  onLaunchAssistantPrompt,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [importNotice, setImportNotice] = useState<string>('');
  const [forecastScenario, setForecastScenario] = useState<'base' | 'optimiste'>('base');

  const filteredProducts = products.filter(
    (p) =>
      !searchQuery.trim() ||
      p.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      p.sku.toLowerCase().includes(searchQuery.toLowerCase()) ||
      p.category.toLowerCase().includes(searchQuery.toLowerCase())
  );

  const totalStockValue = products.reduce((sum, p) => sum + p.currentStock * p.unitCostEstimate, 0);
  const pendingOrders = purchaseOrders.filter((po) => po.status === 'En attente');
  const pendingAmount = pendingOrders.reduce((sum, po) => sum + computePoTotal(po.lines), 0);
  const criticalAlerts = getCriticalProducts(filteredProducts);
  const nominalCount = products.filter((p) => getProductCoverageStatus(p) === 'sain').length;
  const lowCount = products.filter((p) => getProductCoverageStatus(p) === 'surveiller').length;
  const criticalCount = products.filter((p) => getProductCoverageStatus(p) === 'critique').length;
  const totalCount = Math.max(1, products.length);

  const performanceMeasured = suppliers.some((s) => s.performanceMeasured !== false);
  const avgOnTimeRate =
    suppliers.length > 0
      ? (suppliers.reduce((sum, s) => sum + s.onTimeRate, 0) / suppliers.length).toFixed(1).replace('.', ',')
      : '0,0';
  const avgDeliveryDays =
    suppliers.length > 0
      ? (suppliers.reduce((sum, s) => sum + s.avgDeliveryDays, 0) / suppliers.length).toFixed(1).replace('.', ',')
      : '0,0';
  // Supplier widget: 6 suppliers max, so the card keeps the height of its neighbours.
  const SUPPLIER_WIDGET_MAX = 6;
  const supplierRanking = [...suppliers].sort((a, b) =>
    performanceMeasured ? b.onTimeRate - a.onTimeRate : a.avgDeliveryDays - b.avgDeliveryDays
  );
  const slowestDelay = Math.max(1, ...suppliers.map((s) => s.avgDeliveryDays));
  const totalSavingsDH = history.reduce((sum, h) => sum + h.estimatedSavingsDH, 0);
  const totalHoursSaved = (
    history.reduce((sum, h) => sum + h.timeSavedMinutes, 0) / 60
  )
    .toFixed(1)
    .replace('.', ',');
  const nextPendingPo = pendingOrders[0];
  const activeWorkflow = workflows.find(
    (w) => w.status === 'À valider' || w.status === 'En cours'
  );

  // Donut stroke math (circumference = 2 * pi * 54 ≈ 339.29)
  const C = 339.29;
  const nominalFrac = nominalCount / totalCount;
  const lowFrac = lowCount / totalCount;
  const critFrac = criticalCount / totalCount;

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (onImportFileToBackend) {
      try {
        setImportNotice(await onImportFileToBackend(file));
      } catch (err) {
        setImportNotice(err instanceof Error ? err.message : 'Import impossible.');
      } finally {
        if (fileInputRef.current) fileInputRef.current.value = '';
      }
      return;
    }
    try {
      const buffer = await file.arrayBuffer();
      const wb = XLSX.read(buffer, { type: 'array' });
      const firstSheet = wb.Sheets[wb.SheetNames[0]];
      const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(firstSheet);

      if (rows.length === 0) {
        setImportNotice('Le fichier importé est vide.');
        return;
      }

      const parsed: ProductItem[] = rows.slice(0, 20).map((row, idx) => {
        const name = String(row.Produit || row.produit || row.Name || row.name || `Article ${idx + 1}`);
        const sku = String(row.SKU || row.sku || `IMP-${100 + idx}`);
        const rawCategory = String(row.Categorie || row.category || 'Alimentaire');
        const category: ProductItem['category'] =
          rawCategory.includes('Mat') ? 'Matériaux' : rawCategory.includes('Ent') ? 'Entretien' : 'Alimentaire';
        const currentStock = Number(row.Stock || row.stock || row.currentStock || 30);
        const reservedQty = Number(row.Reserve || row.reservedQty || 5);
        const targetStock = Number(row.Cible || row.targetStock || 100);
        const inTransitQty = Number(row.EnCours || row.inTransitQty || 0);
        const weeklySales = Number(row.VentesSemaine || row.weeklySales || 40);
        const unitCostEstimate = Number(row.PrixUnitaire || row.unitCost || 60);
        const dailySales = Math.max(1, weeklySales / 7);
        const daysUntilStockout = Math.max(0.5, (currentStock - reservedQty) / dailySales);

        return {
          id: `PRD-IMP-${idx + 1}`,
          sku,
          name,
          category,
          unit: String(row.Unite || row.unit || 'Unité'),
          currentStock,
          reservedQty,
          targetStock,
          inTransitQty,
          weeklySales,
          unitCostEstimate,
          daysUntilStockout,
          sourceFile: file.name,
        };
      });

      onImportProducts(parsed, file.name);
      setImportNotice(`${parsed.length} références importées depuis ${file.name}.`);
    } catch {
      setImportNotice('Format invalide. Utilisez un fichier Excel (.xlsx) ou CSV structuré.');
    } finally {
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  // Forecast SVG geometry
  const chartW = 420;
  const chartH = 150;
  const minVal = 80000;
  const maxVal = 220000;
  const toX = (i: number) => 20 + (i * (chartW - 40)) / (WEEKLY_FORECAST_SERIES.length - 1);
  const toY = (v: number) => chartH - 22 - ((v - minVal) / (maxVal - minVal)) * (chartH - 38);

  const histPoints = WEEKLY_FORECAST_SERIES.filter((d) => d.historical !== null)
    .map((d, i) => `${toX(i)},${toY(d.historical!)}`)
    .join(' ');
  const fcPoints = WEEKLY_FORECAST_SERIES.map((d, i) =>
    d.forecast !== null ? `${toX(i)},${toY(d.forecast)}` : null
  )
    .filter(Boolean)
    .join(' ');
  const highPoints = WEEKLY_FORECAST_SERIES.map((d, i) =>
    d.high !== null ? `${toX(i)},${toY(d.high)}` : null
  )
    .filter(Boolean)
    .join(' ');

  return (
    <div className="space-y-6">
      {/* Top 4 KPI Cards (Reference UI Structure + Blue & Brown Executive Palette) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="rounded-xl bg-white dark:bg-[#131F33] border border-slate-200 dark:border-slate-800 p-5 space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Valeur Stock Actuel
            </span>
            <div className="w-8 h-8 rounded-lg bg-[#EFF6FF] dark:bg-[#1E3A8A]/40 text-[#1E40AF] dark:text-[#93C5FD] flex items-center justify-center">
              <Package className="w-4 h-4" />
            </div>
          </div>
          <div className="flex items-baseline gap-2.5">
            <span className="text-2xl font-display font-bold text-[#132238] dark:text-white font-mono tabular-nums">
              {formatDH(totalStockValue)}
            </span>
            <span className="text-xs font-medium text-[#15803D] dark:text-emerald-400">+8,4%</span>
          </div>
          <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
            <span>{products.length} références suivies</span>
            <svg width="72" height="20" viewBox="0 0 72 20" aria-hidden="true">
              <polyline
                fill="none"
                stroke="#1E40AF"
                strokeWidth="2"
                strokeLinecap="round"
                points="2,16 14,13 26,15 38,9 50,11 62,5 70,4"
              />
            </svg>
          </div>
        </div>

        <div className="rounded-xl bg-white dark:bg-[#131F33] border border-slate-200 dark:border-slate-800 p-5 space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Commandes à Valider
            </span>
            <div className="w-8 h-8 rounded-lg bg-[#FAF6F2] dark:bg-[#5C3A21]/40 text-[#78492A] dark:text-[#E0A978] flex items-center justify-center">
              <Clock className="w-4 h-4" />
            </div>
          </div>
          <div className="flex items-baseline gap-2.5">
            <span className="text-2xl font-display font-bold text-[#132238] dark:text-white font-mono tabular-nums">
              {formatDH(pendingAmount)}
            </span>
            <span className="text-xs font-medium text-[#B45309] dark:text-amber-400">
              {pendingOrders.length} en attente
            </span>
          </div>
          <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
            <span>Validation humaine requise</span>
            <svg width="72" height="20" viewBox="0 0 72 20" aria-hidden="true">
              <polyline
                fill="none"
                stroke="#8B5A2B"
                strokeWidth="2"
                strokeLinecap="round"
                points="2,14 14,15 26,10 38,12 50,7 62,9 70,6"
              />
            </svg>
          </div>
        </div>

        <div className="rounded-xl bg-white dark:bg-[#131F33] border border-slate-200 dark:border-slate-800 p-5 space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
              {performanceMeasured ? 'Livraison à Temps (Fournisseurs)' : 'Délai moyen Fournisseurs'}
            </span>
            <div className="w-8 h-8 rounded-lg bg-[#EFF6FF] dark:bg-[#1E3A8A]/40 text-[#1E40AF] dark:text-[#93C5FD] flex items-center justify-center">
              <CheckCircle2 className="w-4 h-4" />
            </div>
          </div>
          <div className="flex items-baseline gap-2.5">
            <span className="text-2xl font-display font-bold text-[#132238] dark:text-white font-mono tabular-nums">
              {performanceMeasured ? `${avgOnTimeRate}%` : `${avgDeliveryDays} j`}
            </span>
            <span className="text-xs font-medium text-[#15803D] dark:text-emerald-400">
              Moyenne réseau
            </span>
          </div>
          <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
            <span>{suppliers.length} partenaires actifs au Maroc</span>
            <svg width="72" height="20" viewBox="0 0 72 20" aria-hidden="true">
              <polyline
                fill="none"
                stroke="#2563EB"
                strokeWidth="2"
                strokeDasharray="3 3"
                strokeLinecap="round"
                points="2,13 14,11 26,12 38,8 50,9 62,6 70,5"
              />
            </svg>
          </div>
        </div>

        <div className="rounded-xl bg-white dark:bg-[#131F33] border border-slate-200 dark:border-slate-800 p-5 space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Économies & Temps Gagné (estimés)
            </span>
            <div className="w-8 h-8 rounded-lg bg-[#FAF6F2] dark:bg-[#5C3A21]/40 text-[#78492A] dark:text-[#E0A978] flex items-center justify-center">
              <TrendingUp className="w-4 h-4" />
            </div>
          </div>
          <div className="flex items-baseline gap-2.5">
            <span className="text-2xl font-display font-bold text-[#132238] dark:text-white font-mono tabular-nums">
              {formatDH(totalSavingsDH)}
            </span>
            <span className="text-xs font-medium text-[#5C3A21] dark:text-[#D49A6A]">
              ~{totalHoursSaved}h gagnées
            </span>
          </div>
          <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
            <span>
              {history.length} décisions · {workflows.length} workflows
            </span>
            <svg width="72" height="20" viewBox="0 0 72 20" aria-hidden="true">
              <polyline
                fill="none"
                stroke="#5C3A21"
                strokeWidth="2"
                strokeLinecap="round"
                points="2,17 14,14 26,12 38,10 50,7 62,6 70,3"
              />
            </svg>
          </div>
        </div>
      </div>

      {/* Middle 3-Column Analytics Row (Matching Screenshot Grid) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Stock Distribution Donut */}
        <div className="lg:col-span-4 rounded-xl bg-white dark:bg-[#131F33] border border-slate-200 dark:border-slate-800 p-5 flex flex-col justify-between space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-sm font-semibold text-[#132238] dark:text-white">
              État de Couverture des Stocks
            </h2>
            <span className="text-xs text-slate-500 dark:text-slate-400">
              Semaine {CURRENT_WEEK_LABEL} · Déc. 2026
            </span>
          </div>

          <div className="flex items-center gap-6">
            <div className="relative w-32 h-32 shrink-0 flex items-center justify-center">
              <svg viewBox="0 0 128 128" className="w-32 h-32 -rotate-90">
                <circle cx="64" cy="64" r="54" fill="none" stroke="#E2E8F0" strokeWidth="14" className="dark:stroke-slate-800" />
                <circle
                  cx="64"
                  cy="64"
                  r="54"
                  fill="none"
                  stroke="#1E40AF"
                  strokeWidth="14"
                  strokeDasharray={`${nominalFrac * C} ${C}`}
                  strokeDashoffset="0"
                />
                <circle
                  cx="64"
                  cy="64"
                  r="54"
                  fill="none"
                  stroke="#8B5A2B"
                  strokeWidth="14"
                  strokeDasharray={`${lowFrac * C} ${C}`}
                  strokeDashoffset={`${-(nominalFrac * C)}`}
                />
                <circle
                  cx="64"
                  cy="64"
                  r="54"
                  fill="none"
                  stroke="#B91C1C"
                  strokeWidth="14"
                  strokeDasharray={`${critFrac * C} ${C}`}
                  strokeDashoffset={`${-((nominalFrac + lowFrac) * C)}`}
                />
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
                <span className="text-lg font-display font-bold text-[#132238] dark:text-white font-mono tabular-nums">
                  {products.length}
                </span>
                <span className="text-[11px] text-slate-500 dark:text-slate-400">Références</span>
              </div>
            </div>

            <div className="flex-1 space-y-2.5 text-xs">
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-2 text-slate-700 dark:text-slate-300">
                  <span className="w-2.5 h-2.5 rounded-sm bg-[#1E40AF]" />
                  <span>Couverture saine</span>
                </span>
                <span className="font-mono font-semibold tabular-nums">{nominalCount}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-2 text-slate-700 dark:text-slate-300">
                  <span className="w-2.5 h-2.5 rounded-sm bg-[#8B5A2B]" />
                  <span>À surveiller (&lt;7j)</span>
                </span>
                <span className="font-mono font-semibold tabular-nums">{lowCount}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-2 text-slate-700 dark:text-slate-300">
                  <span className="w-2.5 h-2.5 rounded-sm bg-[#B91C1C]" />
                  <span>Rupture critique</span>
                </span>
                <span className="font-mono font-semibold tabular-nums">{criticalCount}</span>
              </div>
            </div>
          </div>

          <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span>Données consolidées Excel + Transit</span>
            <button
              type="button"
              onClick={() => onNavigate('suppliers')}
              className="text-[#1E40AF] dark:text-[#93C5FD] font-medium hover:underline cursor-pointer"
            >
              Comparer offres
            </button>
          </div>
        </div>

        {/* Demand & Procurement Forecast SVG Line Chart */}
        <div className="lg:col-span-5 rounded-xl bg-white dark:bg-[#131F33] border border-slate-200 dark:border-slate-800 p-5 flex flex-col justify-between space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-sm font-semibold text-[#132238] dark:text-white">
                Prévision Achats & Demande (DH)
              </h2>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Historique S45–S50 et projection S51–S53
              </p>
            </div>
            <div className="flex items-center gap-1 p-1 rounded-lg bg-[#F6F7F9] dark:bg-[#1A2840]">
              <button
                type="button"
                onClick={() => setForecastScenario('base')}
                className={`px-2.5 py-1 rounded text-xs font-medium transition-colors cursor-pointer ${
                  forecastScenario === 'base'
                    ? 'bg-white dark:bg-[#1E40AF] text-[#132238] dark:text-white shadow-xs'
                    : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                Standard
              </button>
              <button
                type="button"
                onClick={() => setForecastScenario('optimiste')}
                className={`px-2.5 py-1 rounded text-xs font-medium transition-colors cursor-pointer ${
                  forecastScenario === 'optimiste'
                    ? 'bg-white dark:bg-[#1E40AF] text-[#132238] dark:text-white shadow-xs'
                    : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                Pic Saison
              </button>
            </div>
          </div>

          <div className="w-full overflow-hidden">
            <svg viewBox={`0 0 ${chartW} ${chartH}`} className="w-full h-40">
              {/* Grid lines */}
              {[100000, 140000, 180000].map((val) => (
                <g key={val}>
                  <line
                    x1="20"
                    y1={toY(val)}
                    x2={chartW - 20}
                    y2={toY(val)}
                    stroke="currentColor"
                    className="text-slate-200 dark:text-slate-800"
                    strokeDasharray="2 3"
                  />
                  <text
                    x="2"
                    y={toY(val) - 3}
                    fontSize="9"
                    fill="currentColor"
                    className="text-slate-400 font-mono"
                  >
                    {val / 1000}k
                  </text>
                </g>
              ))}

              {/* Historical Solid Royal Blue */}
              <polyline
                fill="none"
                stroke="#1E40AF"
                strokeWidth="2.5"
                strokeLinecap="round"
                strokeLinejoin="round"
                points={histPoints}
              />

              {/* Base Forecast Dashed Warm Brown */}
              <polyline
                fill="none"
                stroke="#8B5A2B"
                strokeWidth="2.5"
                strokeDasharray="5 4"
                strokeLinecap="round"
                points={fcPoints}
              />

              {/* High Scenario if toggled */}
              {forecastScenario === 'optimiste' && (
                <polyline
                  fill="none"
                  stroke="#15803D"
                  strokeWidth="2"
                  strokeDasharray="3 3"
                  strokeLinecap="round"
                  points={highPoints}
                />
              )}

              {/* X labels */}
              {WEEKLY_FORECAST_SERIES.map((d, i) => (
                <text
                  key={d.week}
                  x={toX(i)}
                  y={chartH - 4}
                  textAnchor="middle"
                  fontSize="9.5"
                  fill="currentColor"
                  className="text-slate-400 font-mono"
                >
                  {d.week}
                </text>
              ))}
            </svg>
          </div>

          <div className="flex items-center gap-5 text-[11px] text-slate-600 dark:text-slate-400">
            <span className="flex items-center gap-1.5">
              <span className="w-3 h-0.5 bg-[#1E40AF] inline-block" /> Réalisé
            </span>
            <span className="flex items-center gap-1.5">
              <span className="w-3 h-0.5 bg-[#8B5A2B] inline-block" /> Prévision Standard
            </span>
            {forecastScenario === 'optimiste' && (
              <span className="flex items-center gap-1.5">
                <span className="w-3 h-0.5 bg-[#15803D] inline-block" /> Scénario Pic
              </span>
            )}
          </div>
        </div>

        {/* Supplier Punctuality Breakdown */}
        <div className="lg:col-span-3 rounded-xl bg-white dark:bg-[#131F33] border border-slate-200 dark:border-slate-800 p-5 flex flex-col justify-between space-y-4">
          <div className="flex items-baseline justify-between gap-2">
            <h2 className="font-display text-sm font-semibold text-[#132238] dark:text-white">
              {performanceMeasured ? 'Fiabilité Fournisseurs' : 'Fournisseurs les plus rapides'}
            </h2>
            {suppliers.length > SUPPLIER_WIDGET_MAX && (
              <span className="text-[11px] text-slate-500 dark:text-slate-400 shrink-0">
                {SUPPLIER_WIDGET_MAX} / {suppliers.length}
              </span>
            )}
          </div>

          <div className="space-y-3">
            {supplierRanking
              .slice(0, SUPPLIER_WIDGET_MAX)
              .map((s, idx) => {
                // bar = on-time rate, or speed when punctuality is not measured (fastest = longest bar)
                const barWidth = performanceMeasured
                  ? s.onTimeRate
                  : Math.max(8, Math.round((1 - s.avgDeliveryDays / (slowestDelay + 1)) * 100));
                const barColors = ['bg-[#1E40AF]', 'bg-[#3B82F6]', 'bg-[#8B5A2B]', 'bg-[#B45309]'];
                return (
                  <div key={s.id} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium text-slate-700 dark:text-slate-200 truncate">
                        {s.name}
                      </span>
                      <span className="font-mono text-slate-500 dark:text-slate-400 tabular-nums shrink-0 ml-2">
                        {performanceMeasured ? `${s.onTimeRate}% · ` : ''}
                        {String(s.avgDeliveryDays).replace('.', ',')} j
                      </span>
                    </div>
                    <div className="h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                      <div
                        className={`h-full rounded-full ${barColors[idx % barColors.length]}`}
                        style={{ width: `${barWidth}%` }}
                      />
                    </div>
                  </div>
                );
              })}
          </div>

          <button
            type="button"
            onClick={() => onNavigate('suppliers')}
            className="w-full py-2 px-3 rounded-lg bg-[#FAF6F2] dark:bg-[#1D283A] border border-[#E6DACD] dark:border-slate-700 text-xs font-medium text-[#5C3A21] dark:text-[#E0A978] hover:border-[#8B5A2B] transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <span>
              {suppliers.length > SUPPLIER_WIDGET_MAX ? `Voir les ${suppliers.length} fournisseurs` : 'Matrice de comparaison'}
            </span>
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Bottom Operational Section: Critical Alerts + Excel/CSV Data Sources + Recommended Actions */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Critical Stock Alerts */}
        <div className="lg:col-span-5 rounded-xl bg-white dark:bg-[#131F33] border border-slate-200 dark:border-slate-800 p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-sm font-semibold text-[#132238] dark:text-white">
              Alertes Stock & Risques de Rupture
            </h2>
            <span className="text-xs font-mono text-[#B91C1C] dark:text-red-400">
              {criticalAlerts.length} produit(s) critique(s)
            </span>
          </div>

          <div className="space-y-2.5">
            {criticalAlerts.map((prod) => {
              const qtyNeeded = computeRecommendedQty(prod);
              return (
                <div
                  key={prod.id}
                  className="p-3 rounded-lg bg-[#F9FAFB] dark:bg-[#19263C] border border-slate-200 dark:border-slate-700 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex items-center gap-2">
                      <AlertTriangle
                        className={`w-3.5 h-3.5 shrink-0 ${
                          prod.daysUntilStockout < 2.5 ? 'text-[#B91C1C]' : 'text-[#B45309]'
                        }`}
                      />
                      <span className="text-xs font-semibold text-[#132238] dark:text-white truncate">
                        {prod.name}
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                      Stock: {prod.currentStock} · Réservé: {prod.reservedQty} · Dispo: {computeAvailableStock(prod)} · En cours: {prod.inTransitQty} · Cible: {prod.targetStock} → À commander: {qtyNeeded}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      onLaunchAssistantPrompt(
                        `Analyse le besoin urgent pour ${prod.name} (stock actuel ${prod.currentStock}, cible ${prod.targetStock}), compare les fournisseurs disponibles et prépare la commande recommandée.`
                      )
                    }
                    className="shrink-0 px-2.5 py-1.5 rounded-lg bg-[#1E40AF] hover:bg-[#1E3A8A] text-white text-xs font-medium transition-colors cursor-pointer whitespace-nowrap"
                  >
                    Réapprovisionner
                  </button>
                </div>
              );
            })}
            {criticalAlerts.length === 0 && (
              <p className="text-xs text-slate-500 py-4 text-center">
                Aucune alerte critique correspondant au filtre.
              </p>
            )}
          </div>
        </div>

        {/* Data Sources & Real Excel/CSV Import */}
        <div className="lg:col-span-4 rounded-xl bg-white dark:bg-[#131F33] border border-slate-200 dark:border-slate-800 p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-display text-sm font-semibold text-[#132238] dark:text-white">
              Sources Connectées (Excel / CSV)
            </h2>
            <input
              ref={fileInputRef}
              type="file"
              accept=".xlsx,.xls,.csv"
              onChange={handleFileUpload}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#5C3A21] hover:bg-[#492D19] text-white text-xs font-medium transition-colors cursor-pointer whitespace-nowrap"
            >
              <Upload className="w-3.5 h-3.5" />
              <span>Importer Excel/CSV</span>
            </button>
          </div>

          {importNotice && (
            <div className="text-xs text-[#15803D] dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900 rounded-lg px-3 py-2">
              {importNotice}
            </div>
          )}

          <div className="space-y-2">
            {dataSources.map((src) => (
              <div
                key={src.id}
                className="p-2.5 rounded-lg border border-slate-200 dark:border-slate-700 flex items-center justify-between gap-2 text-xs"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <FileSpreadsheet
                    className={`w-4 h-4 shrink-0 ${
                      src.status === 'Alerte fraîcheur' ? 'text-[#B45309]' : 'text-[#1E40AF] dark:text-[#60A5FA]'
                    }`}
                  />
                  <div className="min-w-0">
                    <div className="font-medium text-[#132238] dark:text-white truncate">{src.name}</div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400">
                      {src.type} · {src.lastSync} · {src.accessLevel}
                    </div>
                  </div>
                </div>
                {src.status === 'Alerte fraîcheur' ? (
                  <button
                    type="button"
                    onClick={() => onSyncSource(src.id)}
                    className="shrink-0 inline-flex items-center gap-1 px-2 py-1 rounded bg-amber-50 dark:bg-amber-950/50 text-[#B45309] dark:text-amber-300 border border-amber-200 dark:border-amber-800 text-[11px] font-medium cursor-pointer"
                  >
                    <RefreshCw className="w-3 h-3" />
                    <span>Synchro</span>
                  </button>
                ) : (
                  <span className="shrink-0 text-[11px] font-medium text-[#15803D] dark:text-emerald-400">
                    Actif
                  </span>
                )}
              </div>
            ))}
          </div>
        </div>

        {/* Recommended Next Actions (Dynamic from shared state) */}
        <div className="lg:col-span-3 rounded-xl bg-[#132238] dark:bg-[#15243C] text-white p-5 flex flex-col justify-between space-y-4">
          <div className="space-y-2">
            <div className="flex items-center gap-2 text-xs font-medium text-[#E0A978]">
              <Sparkles className="w-4 h-4" />
              <span>Recommandations OrkestrIA</span>
            </div>
            {nextPendingPo ? (
              <p className="text-xs text-slate-300 leading-relaxed">
                {activeWorkflow ? (
                  <>
                    Le workflow <strong className="text-white">{activeWorkflow.id}</strong> a préparé le bon{' '}
                    <strong className="text-white">{nextPendingPo.reference}</strong> (
                    <span className="font-mono text-white">
                      {formatDH(computePoTotal(nextPendingPo.lines))}
                    </span>
                    ).
                  </>
                ) : (
                  <>
                    Le bon <strong className="text-white">{nextPendingPo.reference}</strong> est prêt pour
                    votre validation.
                  </>
                )}
              </p>
            ) : (
              <p className="text-xs text-slate-300 leading-relaxed">
                Tous les bons de commande en attente ont été traités. Consultez l'historique ou lancez une
                nouvelle analyse.
              </p>
            )}
          </div>

          <div className="space-y-2">
            {nextPendingPo ? (
              <button
                type="button"
                onClick={() => onOpenPo(nextPendingPo.id)}
                className="w-full p-2.5 rounded-lg bg-[#1E40AF] hover:bg-[#1D4ED8] text-white text-xs font-medium flex items-center justify-between transition-colors cursor-pointer"
              >
                <span>
                  Valider {nextPendingPo.reference} ({pendingOrders.length})
                </span>
                <ArrowUpRight className="w-4 h-4" />
              </button>
            ) : (
              <button
                type="button"
                onClick={() => onNavigate('history')}
                className="w-full p-2.5 rounded-lg bg-[#1E40AF] hover:bg-[#1D4ED8] text-white text-xs font-medium flex items-center justify-between transition-colors cursor-pointer"
              >
                <span>Consulter l’historique</span>
                <ArrowUpRight className="w-4 h-4" />
              </button>
            )}
            <button
              type="button"
              onClick={() => onNavigate('workflows')}
              className="w-full p-2.5 rounded-lg bg-[#1C3150] hover:bg-[#233E64] text-slate-100 text-xs font-medium flex items-center justify-between transition-colors cursor-pointer"
            >
              <span>Voir les étapes Workflows</span>
              <ChevronRight className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() =>
                onLaunchAssistantPrompt(
                  'Prépare-moi le plan d’achat de la semaine prochaine. Identifie les produits à réapprovisionner, vérifie les commandes en cours et compare les fournisseurs.'
                )
              }
              className="w-full p-2.5 rounded-lg bg-[#5C3A21] hover:bg-[#6E472A] text-white text-xs font-medium flex items-center justify-between transition-colors cursor-pointer"
            >
              <span>Lancer analyse hebdo (IA)</span>
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
