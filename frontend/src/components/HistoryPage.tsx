import React, { useState } from 'react';
import { CheckCircle2, Clock, Edit3, Eye, X, XCircle } from 'lucide-react';
import { HistoryEntry } from '../types';
import { formatDH } from '../utils/orchestrator';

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

  const totalMinutesSaved = history.reduce((sum, h) => sum + h.timeSavedMinutes, 0);
  const totalSavingsDH = history.reduce((sum, h) => sum + h.estimatedSavingsDH, 0);
  const modifiedCount = history.filter((h) => h.outcome === 'Modifiée & Approuvée').length;
  const modificationRate =
    history.length > 0 ? Math.round((modifiedCount / history.length) * 100) : 0;

  return (
    <div className="space-y-6">
      {/* Audit Summary KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="rounded-xl bg-white dark:bg-[#131F33] border border-slate-200 dark:border-slate-800 p-5 space-y-1">
          <div className="text-xs text-slate-500 dark:text-slate-400">Décisions tracées</div>
          <div className="text-2xl font-display font-bold font-mono tabular-nums text-[#132238] dark:text-white">
            {history.length}
          </div>
          <div className="text-[11px] text-slate-500">Journal d'audit inaltérable</div>
        </div>

        <div className="rounded-xl bg-white dark:bg-[#131F33] border border-slate-200 dark:border-slate-800 p-5 space-y-1">
          <div className="text-xs text-slate-500 dark:text-slate-400">Taux d'ajustement humain</div>
          <div className="text-2xl font-display font-bold font-mono tabular-nums text-[#1E40AF] dark:text-[#93C5FD]">
            {modificationRate}%
          </div>
          <div className="text-[11px] text-slate-500">Preuve du contrôle Human Advantage</div>
        </div>

        <div className="rounded-xl bg-white dark:bg-[#131F33] border border-slate-200 dark:border-slate-800 p-5 space-y-1">
          <div className="text-xs text-slate-500 dark:text-slate-400">Temps opérationnel économisé</div>
          <div className="text-2xl font-display font-bold font-mono tabular-nums text-[#5C3A21] dark:text-[#E0A978]">
            {(totalMinutesSaved / 60).toFixed(1)} h
          </div>
          <div className="text-[11px] text-slate-500 font-mono">{totalMinutesSaved} min mesurées</div>
        </div>

        <div className="rounded-xl bg-white dark:bg-[#131F33] border border-slate-200 dark:border-slate-800 p-5 space-y-1">
          <div className="text-xs text-slate-500 dark:text-slate-400">Économies estimées</div>
          <div className="text-2xl font-display font-bold font-mono tabular-nums text-[#15803D] dark:text-emerald-400">
            {formatDH(totalSavingsDH)}
          </div>
          <div className="text-[11px] text-slate-500">Optimisation prix & ruptures évitées</div>
        </div>
      </div>

      {/* Filter Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1 p-1 rounded-lg bg-white dark:bg-[#131F33] border border-slate-200 dark:border-slate-800">
          {(['Toutes', 'Approuvée telle quelle', 'Modifiée & Approuvée', 'Refusée'] as const).map(
            (tab) => (
              <button
                key={tab}
                type="button"
                onClick={() => setOutcomeFilter(tab)}
                className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                  outcomeFilter === tab
                    ? 'bg-[#132238] dark:bg-[#1E40AF] text-white'
                    : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                {tab}
              </button>
            )
          )}
        </div>
      </div>

      {/* Audit Table */}
      <div className="rounded-xl bg-white dark:bg-[#131F33] border border-slate-200 dark:border-slate-800 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-[#F6F7F9] dark:bg-[#101A2B] text-slate-500 dark:text-slate-400 border-b border-slate-200 dark:border-slate-800">
              <tr>
                <th className="py-3.5 px-4 font-medium">Référence & Date</th>
                <th className="py-3.5 px-4 font-medium">Opération</th>
                <th className="py-3.5 px-4 font-medium">Décision</th>
                <th className="py-3.5 px-4 font-medium">Valideur</th>
                <th className="py-3.5 px-4 font-medium text-right">Montant</th>
                <th className="py-3.5 px-4 font-medium text-right">Gain Temps</th>
                <th className="py-3.5 px-4 font-medium text-right">Détails</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {filtered.map((entry) => (
                <tr key={entry.id} className="hover:bg-slate-50 dark:hover:bg-[#18253A]">
                  <td className="py-3.5 px-4 whitespace-nowrap">
                    <div className="font-mono font-semibold text-[#132238] dark:text-white">
                      {entry.reference}
                    </div>
                    <div className="text-[11px] font-mono text-slate-400">{entry.date}</div>
                  </td>
                  <td className="py-3.5 px-4 max-w-sm">
                    <div className="font-semibold text-[#132238] dark:text-white">
                      {entry.actionTitle}
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                      {entry.humanDecisionSummary}
                    </div>
                  </td>
                  <td className="py-3.5 px-4 whitespace-nowrap">
                    <span
                      className={`inline-flex items-center gap-1.5 font-medium ${
                        entry.outcome === 'Approuvée telle quelle'
                          ? 'text-[#15803D] dark:text-emerald-400'
                          : entry.outcome === 'Modifiée & Approuvée'
                          ? 'text-[#1E40AF] dark:text-[#93C5FD]'
                          : 'text-[#B91C1C] dark:text-red-400'
                      }`}
                    >
                      {entry.outcome === 'Approuvée telle quelle' && (
                        <CheckCircle2 className="w-3.5 h-3.5" />
                      )}
                      {entry.outcome === 'Modifiée & Approuvée' && <Edit3 className="w-3.5 h-3.5" />}
                      {entry.outcome === 'Refusée' && <XCircle className="w-3.5 h-3.5" />}
                      <span>{entry.outcome}</span>
                    </span>
                  </td>
                  <td className="py-3.5 px-4 whitespace-nowrap">
                    <div className="text-[#132238] dark:text-white font-medium">
                      {entry.validatorName}
                    </div>
                    <div className="text-[11px] text-[#8B5A2B] dark:text-[#D49A6A]">
                      {entry.validatorRole}
                    </div>
                  </td>
                  <td className="py-3.5 px-4 text-right font-mono font-semibold tabular-nums whitespace-nowrap">
                    {formatDH(entry.totalAmountDH)}
                  </td>
                  <td className="py-3.5 px-4 text-right font-mono tabular-nums text-slate-600 dark:text-slate-300 whitespace-nowrap">
                    <span className="inline-flex items-center gap-1">
                      <Clock className="w-3 h-3 text-[#8B5A2B]" />
                      {entry.timeSavedMinutes} min
                    </span>
                  </td>
                  <td className="py-3.5 px-4 text-right whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => setSelectedEntry(entry)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:border-[#1E40AF] text-xs font-medium cursor-pointer"
                    >
                      <Eye className="w-3.5 h-3.5" />
                      <span>Audit</span>
                    </button>
                  </td>
                </tr>
              ))}
              {filtered.length === 0 && (
                <tr>
                  <td colSpan={7} className="py-8 text-center text-slate-500">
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
          <div className="w-full max-w-xl rounded-xl bg-white dark:bg-[#131F33] border border-slate-200 dark:border-slate-700 p-6 space-y-5 shadow-xl">
            <div className="flex items-start justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-4">
              <div>
                <div className="text-xs font-mono text-[#8B5A2B] dark:text-[#E0A978]">
                  Audit {selectedEntry.reference} · {selectedEntry.date}
                </div>
                <h3 className="font-display text-lg font-semibold text-[#132238] dark:text-white">
                  {selectedEntry.actionTitle}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setSelectedEntry(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white cursor-pointer"
                aria-label="Fermer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <div className="p-3 rounded-lg bg-[#F6F7F9] dark:bg-[#19263C]">
                <div className="font-semibold text-slate-500 dark:text-slate-400 mb-1">
                  Demande initiale en langage naturel
                </div>
                <p className="text-[#132238] dark:text-white">« {selectedEntry.initialPrompt} »</p>
              </div>

              <div className="p-3 rounded-lg bg-[#EFF6FF] dark:bg-[#172845]">
                <div className="font-semibold text-[#1E40AF] dark:text-[#93C5FD] mb-1">
                  Proposition initiale de l'IA
                </div>
                <p className="text-[#132238] dark:text-slate-100">{selectedEntry.aiProposalSummary}</p>
              </div>

              <div className="p-3 rounded-lg bg-[#FAF6F2] dark:bg-[#241B15] border border-[#E5D5C3] dark:border-[#6B4226]">
                <div className="font-semibold text-[#5C3A21] dark:text-[#E0A978] mb-1">
                  Décision humaine finale ({selectedEntry.validatorName} · {selectedEntry.validatorRole})
                </div>
                <p className="text-[#132238] dark:text-slate-100">{selectedEntry.humanDecisionSummary}</p>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-2 text-slate-500 dark:text-slate-400">
                <span>Sources : {selectedEntry.sourcesUsed.join(', ')}</span>
                <span className="font-mono font-semibold text-[#132238] dark:text-white">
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
