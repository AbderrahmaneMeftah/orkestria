import React, { useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Clock,
  FileText,
  GitBranch,
  Play,
  XCircle,
} from 'lucide-react';
import { PurchaseOrder, WorkflowItem, WorkflowStatus } from '../types';
import { computePoTotal, formatDH } from '../utils/orchestrator';
import { CardHeader, Pill, StatusPill } from './ui';

interface WorkflowsPageProps {
  workflows: WorkflowItem[];
  purchaseOrders: PurchaseOrder[];
  selectedWorkflowId: string;
  searchQuery: string;
  onSelectWorkflow: (id: string) => void;
  onAdvanceStep: (workflowId: string) => void;
  onOpenLinkedPo: (poId: string) => void;
}

export const WorkflowsPage: React.FC<WorkflowsPageProps> = ({
  workflows,
  purchaseOrders,
  selectedWorkflowId,
  searchQuery,
  onSelectWorkflow,
  onAdvanceStep,
  onOpenLinkedPo,
}) => {
  const [statusFilter, setStatusFilter] = useState<'Tous' | WorkflowStatus>('Tous');

  const filtered = workflows.filter((wf) => {
    const matchesStatus = statusFilter === 'Tous' || wf.status === statusFilter;
    const matchesSearch =
      !searchQuery.trim() ||
      wf.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
      wf.id.toLowerCase().includes(searchQuery.toLowerCase()) ||
      wf.objective.toLowerCase().includes(searchQuery.toLowerCase());
    return matchesStatus && matchesSearch;
  });

  const activeWorkflow =
    filtered.find((w) => w.id === selectedWorkflowId) ||
    workflows.find((w) => w.id === selectedWorkflowId) ||
    filtered[0] ||
    workflows[0];

  const linkedPo = activeWorkflow?.linkedPoId
    ? purchaseOrders.find((p) => p.id === activeWorkflow.linkedPoId)
    : undefined;
  const linkedPoTotal = linkedPo ? computePoTotal(linkedPo.lines) : null;

  const statusMeta = (status: WorkflowStatus) => {
    switch (status) {
      case 'Terminé':
        return {
          text: 'text-[#15803D] dark:text-emerald-400',
          icon: <CheckCircle2 className="w-3.5 h-3.5" />,
        };
      case 'À valider':
        return {
          text: 'text-[#B45309] dark:text-amber-400',
          icon: <Clock className="w-3.5 h-3.5" />,
        };
      case 'Refusé':
        return {
          text: 'text-[#B91C1C] dark:text-red-400',
          icon: <XCircle className="w-3.5 h-3.5" />,
        };
      default:
        return {
          text: 'text-[#1E40AF] dark:text-[#60A5FA]',
          icon: <GitBranch className="w-3.5 h-3.5" />,
        };
    }
  };

  return (
    <div className="space-y-5">
      {/* Status Filter Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="ork-card inline-flex flex-wrap items-center gap-1 p-1">
          {(['Tous', 'À valider', 'En cours', 'Terminé', 'Refusé'] as const).map((tab) => (
            <button
              key={tab}
              type="button"
              onClick={() => setStatusFilter(tab)}
              className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                statusFilter === tab
                  ? 'bg-[#132238] dark:bg-[#1E40AF] text-white'
                  : 'text-slate-600 dark:text-slate-300 hover:text-[#132238] dark:hover:text-white'
              }`}
            >
              {tab}
            </button>
          ))}
        </div>

        <div className="ork-meta tabular-nums">
          {filtered.length} processus affiché(s)
        </div>
      </div>

      {/* Master-Detail Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Left List of Workflows */}
        <div className="lg:col-span-4 space-y-3">
          {filtered.map((wf) => {
            const isSelected = activeWorkflow?.id === wf.id;
            const meta = statusMeta(wf.status);
            const completedCount = wf.steps.filter((s) => s.status === 'completed').length;
            return (
              <button
                key={wf.id}
                type="button"
                onClick={() => onSelectWorkflow(wf.id)}
                className={`w-full text-left rounded-xl p-4 border transition-colors cursor-pointer space-y-3 ${
                  isSelected
                    ? 'bg-[#132238] text-white border-[#132238] dark:bg-[#1A2D4A] dark:border-[#3B82F6]'
                    : 'bg-white dark:bg-[#131F33] border-slate-200 dark:border-slate-800 hover:border-[#8B5A2B] dark:hover:border-[#D49A6A]'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span
                    className={`text-[11px] font-mono font-medium ${
                      isSelected ? 'text-[#E0A978]' : 'text-[#8B5A2B] dark:text-[#E0A978]'
                    }`}
                  >
                    {wf.id}
                  </span>
                  {isSelected ? (
                    <span className="ork-pill bg-white/15 text-white">
                      {meta.icon}
                      <span>{wf.status}</span>
                    </span>
                  ) : (
                    <StatusPill status={wf.status} />
                  )}
                </div>

                <div
                  className={`font-display text-[15px] font-semibold leading-snug tracking-[-0.01em] ${
                    isSelected ? 'text-white' : 'text-[#132238] dark:text-white'
                  }`}
                >
                  {wf.title}
                </div>

                <div className="space-y-1.5">
                  <div
                    className={`flex items-center justify-between gap-2 text-[11px] ${
                      isSelected ? 'text-slate-300' : 'text-slate-500 dark:text-slate-400'
                    }`}
                  >
                    <span className="tabular-nums">
                      {completedCount} / {wf.steps.length} étapes
                    </span>
                    <span className="font-mono tabular-nums truncate">{wf.createdAt}</span>
                  </div>
                  <div
                    className={`h-1.5 rounded-full overflow-hidden ${
                      isSelected ? 'bg-white/20' : 'bg-slate-100 dark:bg-slate-800'
                    }`}
                  >
                    <div
                      className={`h-full rounded-full ${
                        isSelected ? 'bg-[#E0A978]' : 'bg-[#1E40AF] dark:bg-[#60A5FA]'
                      }`}
                      style={{ width: `${(completedCount / Math.max(1, wf.steps.length)) * 100}%` }}
                    />
                  </div>
                </div>
              </button>
            );
          })}

          {filtered.length === 0 && (
            <div className="ork-card p-6 text-center text-xs text-slate-500 dark:text-slate-400">
              Aucun workflow ne correspond à ce filtre.
            </div>
          )}
        </div>

        {/* Right Detailed Pipeline & Audit View */}
        {activeWorkflow && (
          <div className="lg:col-span-8 ork-card p-5 sm:p-6 space-y-6">
            {/* Header */}
            <div className="flex flex-wrap items-start justify-between gap-4 pb-5 border-b border-slate-200 dark:border-slate-800">
              <div className="space-y-1.5 min-w-0 max-w-2xl">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="ork-meta font-mono">{activeWorkflow.id}</span>
                  <StatusPill status={activeWorkflow.status} />
                  <span className="ork-meta">
                    Demandé par {activeWorkflow.requestedBy} · {activeWorkflow.createdAt}
                  </span>
                </div>
                <h2 className="font-display text-lg font-semibold tracking-[-0.015em] text-[#132238] dark:text-white leading-snug">
                  {activeWorkflow.title}
                </h2>
                <p className="text-[13.5px] text-slate-600 dark:text-slate-300 leading-relaxed">
                  {activeWorkflow.objective}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                {activeWorkflow.status === 'En cours' && (
                  <button
                    type="button"
                    onClick={() => onAdvanceStep(activeWorkflow.id)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#1E40AF] hover:bg-[#1E3A8A] text-white text-xs font-medium transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <Play className="w-3.5 h-3.5" />
                    <span>Exécuter l'étape suivante</span>
                  </button>
                )}
                {linkedPo && (
                  <button
                    type="button"
                    onClick={() => onOpenLinkedPo(linkedPo.id)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#5C3A21] hover:bg-[#492D19] text-white text-xs font-medium transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <span className="tabular-nums">
                      {linkedPo.reference} ({linkedPo.status} · {formatDH(linkedPoTotal ?? 0)})
                    </span>
                    <ArrowRight className="w-3.5 h-3.5 shrink-0" />
                  </button>
                )}
              </div>
            </div>

            {/* Step-by-Step Visual Pipeline */}
            <div className="space-y-3.5">
              <CardHeader
                as="h3"
                title={`Séquence d'orchestration (${activeWorkflow.steps.length} étapes)`}
              />
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                {activeWorkflow.steps.map((step) => {
                  const isDone = step.status === 'completed';
                  const isActive = step.status === 'active';
                  return (
                    <div
                      key={step.id}
                      className={`rounded-xl p-4 border transition-colors flex flex-col justify-between gap-2.5 ${
                        isActive
                          ? 'bg-[#FAF6F2] dark:bg-[#231B16] border-[#8B5A2B] dark:border-[#A97142]'
                          : isDone
                          ? 'bg-[#F8FAFC] dark:bg-[#162235] border-slate-200 dark:border-slate-700'
                          : 'bg-white dark:bg-[#111B2B] border-slate-200 dark:border-slate-800 opacity-65'
                      }`}
                    >
                      <div className="space-y-1.5">
                        <div className="flex items-start justify-between gap-2">
                          <span className="text-[13px] font-semibold text-[#132238] dark:text-white flex items-center gap-2 leading-snug">
                            <span
                              className={`w-5 h-5 rounded-full text-[11px] font-mono flex items-center justify-center shrink-0 ${
                                isDone
                                  ? 'bg-[#1E40AF] text-white'
                                  : isActive
                                  ? 'bg-[#8B5A2B] text-white'
                                  : 'bg-slate-200 dark:bg-slate-700 text-slate-600 dark:text-slate-300'
                              }`}
                            >
                              {step.index}
                            </span>
                            <span>{step.title}</span>
                          </span>
                          <span className="ork-meta font-mono shrink-0">{step.timestamp}</span>
                        </div>
                        <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                          {step.index === 5 && linkedPo
                            ? `Bon ${linkedPo.reference} (${linkedPo.lines.length} lignes · Total HT calculé : ${formatDH(
                                linkedPoTotal ?? 0
                              )}) — statut : ${linkedPo.status}.`
                            : step.detail}
                        </p>
                      </div>
                      <div className="text-[11px] font-mono text-[#1E40AF] dark:text-[#93C5FD]">
                        Source : {step.source}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Sources, Anomalies & Recommendation */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5 pt-5 border-t border-slate-200 dark:border-slate-800">
              <div className="space-y-4">
                <div className="space-y-2">
                  <div className="text-xs font-semibold text-[#132238] dark:text-white flex items-center gap-1.5">
                    <FileText className="w-3.5 h-3.5 text-[#1E40AF] dark:text-[#60A5FA] shrink-0" />
                    <span>Sources consultées</span>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {activeWorkflow.sourcesConsulted.map((src) => (
                      <Pill key={src} tone="neutral" className="font-mono">
                        {src}
                      </Pill>
                    ))}
                  </div>
                </div>

                <div className="space-y-1.5">
                  <div className="text-xs font-semibold text-[#132238] dark:text-white">
                    Recommandation de l'IA
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                    {activeWorkflow.recommendationSummary}
                  </p>
                </div>
              </div>

              <div className="space-y-4">
                <div className="space-y-2">
                  <div className="text-xs font-semibold text-[#B45309] dark:text-amber-400 flex items-center gap-1.5">
                    <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                    <span>Anomalies & Points de vigilance</span>
                  </div>
                  {activeWorkflow.anomalies.length > 0 ? (
                    <div className="space-y-2">
                      {activeWorkflow.anomalies.map((anom, idx) => (
                        <div
                          key={idx}
                          className="p-3 rounded-lg bg-[#FAF6F2] dark:bg-[#231B16] border border-[#E5D3C0] dark:border-[#6B4226] text-xs text-slate-700 dark:text-slate-200 leading-relaxed"
                        >
                          {anom}
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="ork-meta">Aucune anomalie critique signalée.</p>
                  )}
                </div>

                <div className="space-y-1">
                  <div className="text-xs font-semibold text-[#132238] dark:text-white">
                    Prochaine étape attendue
                  </div>
                  <p className="text-xs text-[#5C3A21] dark:text-[#E0A978] font-medium leading-relaxed">
                    {activeWorkflow.nextStep}
                  </p>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
