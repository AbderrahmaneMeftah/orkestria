import React, { useState } from 'react';
import { CheckCircle2, Edit3, Eye, X, XCircle } from 'lucide-react';
import { HistoryEntry } from '../types';
import { formatDH } from '../utils/orchestrator';
import { Pill } from './ui';

interface HistoryPageProps {
  history: HistoryEntry[];
  searchQuery: string;
}

export const HistoryPage: React.FC<HistoryPageProps> = ({ history, searchQuery }) => {
  const [outcomeFilter, setOutcomeFilter] = useState<
    'Toutes' | HistoryEntry['outcome']
  >('Toutes');
  const [selectedEntry, setSelectedEntry] = useState<HistoryEntry | null>(null);

  const filtered = history.filter((item) => {
    const matchesFilter = outcomeFilter === 'Toutes' || item.outcome === outcomeFilter;
    const matchesSearch =
      !searchQuery.trim() ||
      item.reference.toLowerCase().includes(searchQuery.toLowerCase()) ||
      item.actionTitle.toLowerCase().includes(searchQuery.toLowerCase()) ||
      item.validatorName.toLowerCase().includes(searchQuery.toLowerCase());
    return matchesFilter && matchesSearch;
  });

  // Postponed for the budget = neither accepted nor refused: not in the percentages.
  const postponed = history.filter((h) => h.outcome === 'Reportée').length;
  const decided = history.length - postponed;
  const share = (outcome: HistoryEntry['outcome']) => {
    const n = history.filter((h) => h.outcome === outcome).length;
    return { n, pct: decided ? Math.round((n / decided) * 100) : 0 };
  };
  const kpis = [
    { label: 'Décisions du gérant', value: String(history.length), note: postponed ? `dont ${postponed} reportée(s) pour le budget` : 'Chaque décision est enregistrée', color: 'text-[#132238] dark:text-white' },
    { label: '% accepté', value: `${share('Approuvée telle quelle').pct}%`, note: `${share('Approuvée telle quelle').n} propositions gardées`, color: 'text-[#15803D] dark:text-emerald-400' },
    { label: '% modifié', value: `${share('Modifiée & Approuvée').pct}%`, note: `${share('Modifiée & Approuvée').n} propositions corrigées`, color: 'text-[#1E40AF] dark:text-[#93C5FD]' },
    { label: '% rejeté', value: `${share('Refusée').pct}%`, note: `${share('Refusée').n} propositions refusées`, color: 'text-[#B91C1C] dark:text-red-400' },
  ];

  return (
    <div className="space-y-6">
      {/* Audit Summary KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-5">
        {kpis.map((k) => (
          <div key={k.label} className="ork-card p-5 flex flex-col justify-between gap-3">
            <div className="ork-label">{k.label}</div>
            <div className={`text-[26px] leading-none font-display font-bold tabular-nums whitespace-nowrap ${k.color}`}>
              {k.value}
            </div>
            <div className="pt-3 border-t border-slate-100 dark:border-slate-800/80 ork-meta">{k.note}</div>
          </div>
        ))}
      </div>

      {/* Filter Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="ork-card inline-flex flex-wrap items-center gap-1 p-1">
          {(['Toutes', 'Approuvée telle quelle', 'Modifiée & Approuvée', 'Refusée', 'Reportée'] as const).map(
            (tab) => (
              <button
                key={tab}
                type="button"
                onClick={() => setOutcomeFilter(tab)}
                className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                  outcomeFilter === tab
                    ? 'bg-[#132238] dark:bg-[#1E40AF] text-white'
                    : 'text-slate-600 dark:text-slate-300 hover:text-[#132238] dark:hover:text-white'
                }`}
              >
                {tab}
              </button>
            )
          )}
        </div>
      </div>

      {/* Audit Table */}
      <div className="ork-card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-[#F6F7F9] dark:bg-[#101A2B] text-[11px] font-semibold text-slate-500 dark:text-slate-400 border-b border-slate-200 dark:border-slate-800">
              <tr>
                <th className="py-3.5 px-4 font-semibold whitespace-nowrap">Référence & Date</th>
                <th className="py-3.5 px-4 font-semibold whitespace-nowrap">Opération</th>
                <th className="py-3.5 px-4 font-semibold whitespace-nowrap">Décision</th>
                <th className="py-3.5 px-4 font-semibold whitespace-nowrap">Valideur</th>
                <th className="py-3.5 px-4 font-semibold text-right whitespace-nowrap">Montant</th>
                <th className="py-3.5 px-4 font-semibold text-right whitespace-nowrap">Détails</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {filtered.map((entry) => {
                const outcomeTone =
                  entry.outcome === 'Approuvée telle quelle'
                    ? 'success'
                    : entry.outcome === 'Modifiée & Approuvée'
                    ? 'brand'
                    : entry.outcome === 'Reportée'
                    ? 'warning'
                    : 'danger';
                return (
                  <tr
                    key={entry.id}
                    className="align-middle hover:bg-slate-50/80 dark:hover:bg-[#18253A] transition-colors"
                  >
                    <td className="py-3.5 px-4 whitespace-nowrap">
                      <div className="font-mono font-semibold text-[#132238] dark:text-white">
                        {entry.reference}
                      </div>
                      <div className="ork-meta font-mono">{entry.date}</div>
                    </td>
                    <td className="py-3.5 px-4 max-w-xs">
                      <div className="text-[13px] font-semibold text-[#132238] dark:text-white truncate">
                        {entry.actionTitle}
                      </div>
                      <div className="ork-meta truncate">{entry.humanDecisionSummary}</div>
                    </td>
                    <td className="py-3.5 px-4 whitespace-nowrap">
                      <Pill tone={outcomeTone}>
                        {entry.outcome === 'Approuvée telle quelle' && (
                          <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                        )}
                        {entry.outcome === 'Modifiée & Approuvée' && (
                          <Edit3 className="w-3.5 h-3.5 shrink-0" />
                        )}
                        {entry.outcome === 'Refusée' && <XCircle className="w-3.5 h-3.5 shrink-0" />}
                        <span>{entry.outcome}</span>
                      </Pill>
                    </td>
                    <td className="py-3.5 px-4 whitespace-nowrap">
                      <div className="text-[#132238] dark:text-white font-medium">
                        {entry.validatorName}
                      </div>
                      <div className="text-[11px] text-[#8B5A2B] dark:text-[#E0A978]">
                        {entry.validatorRole}
                      </div>
                    </td>
                    <td className="py-3.5 px-4 text-right font-semibold tabular-nums whitespace-nowrap text-[#132238] dark:text-white">
                      {formatDH(entry.totalAmountDH)}
                    </td>
                    <td className="py-3.5 px-4 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => setSelectedEntry(entry)}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:border-[#1E40AF] dark:hover:border-[#60A5FA] hover:bg-slate-50 dark:hover:bg-[#19263C] text-xs font-medium transition-colors cursor-pointer"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        <span>Audit</span>
                      </button>
                    </td>
                  </tr>
                );
              })}
              {filtered.length === 0 && (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-slate-500 dark:text-slate-400">
                    Aucune décision trouvée dans l'historique.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Audit Detail Modal */}
      {selectedEntry && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="ork-card w-full max-w-xl dark:border-slate-700 p-6 space-y-5 shadow-xl">
            <div className="flex items-start justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-4">
              <div className="space-y-1 min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="ork-meta font-mono text-[#8B5A2B] dark:text-[#E0A978]">
                    Audit {selectedEntry.reference} · {selectedEntry.date}
                  </span>
                  <Pill
                    tone={
                      selectedEntry.outcome === 'Approuvée telle quelle'
                        ? 'success'
                        : selectedEntry.outcome === 'Modifiée & Approuvée'
                        ? 'brand'
                        : selectedEntry.outcome === 'Reportée'
                        ? 'warning'
                        : 'danger'
                    }
                  >
                    {selectedEntry.outcome}
                  </Pill>
                </div>
                <h3 className="font-display text-lg font-semibold tracking-[-0.015em] text-[#132238] dark:text-white">
                  {selectedEntry.actionTitle}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setSelectedEntry(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer shrink-0"
                aria-label="Fermer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <div className="p-3.5 rounded-lg bg-[#F6F7F9] dark:bg-[#19263C] border border-slate-200/80 dark:border-slate-700/80 space-y-1">
                <div className="font-semibold text-slate-500 dark:text-slate-400">
                  Demande initiale en langage naturel
                </div>
                <p className="text-[#132238] dark:text-white leading-relaxed">
                  « {selectedEntry.initialPrompt} »
                </p>
              </div>

              <div className="p-3.5 rounded-lg bg-[#EFF6FF] dark:bg-[#172845] border border-[#BFDBFE] dark:border-[#1E3A8A] space-y-1">
                <div className="font-semibold text-[#1E40AF] dark:text-[#93C5FD]">
                  Proposition initiale de l'IA
                </div>
                <p className="text-[#132238] dark:text-slate-100 leading-relaxed">
                  {selectedEntry.aiProposalSummary}
                </p>
              </div>

              <div className="p-3.5 rounded-lg bg-[#FAF6F2] dark:bg-[#241B15] border border-[#E5D5C3] dark:border-[#6B4226] space-y-1">
                <div className="font-semibold text-[#5C3A21] dark:text-[#E0A978]">
                  Décision humaine finale ({selectedEntry.validatorName} · {selectedEntry.validatorRole})
                </div>
                <p className="text-[#132238] dark:text-slate-100 leading-relaxed">
                  {selectedEntry.humanDecisionSummary}
                </p>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-slate-100 dark:border-slate-800 ork-meta">
                <span>Sources : {selectedEntry.sourcesUsed.join(', ')}</span>
                <span className="font-display text-sm font-bold tabular-nums whitespace-nowrap text-[#132238] dark:text-white">
                  {formatDH(selectedEntry.totalAmountDH)}
                </span>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
