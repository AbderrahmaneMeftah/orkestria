import React, { useEffect, useRef, useState } from 'react';
import {
  Send,
  Bot,
  User,
  CheckCircle2,
  AlertTriangle,
  ArrowRight,
  BookOpen,
  Plus,
  Trash2,
  Loader2,
  GitBranch,
  ClipboardCheck,
} from 'lucide-react';
import {
  BusinessRule,
  ChatMessage,
  PageId,
  ProductItem,
  PurchaseOrder,
  Supplier,
  UserAccount,
  WorkflowItem,
} from '../types';
import { formatDH } from '../utils/orchestrator';
import { Pill, StatusPill } from './ui';

interface AssistantPageProps {
  currentUser: UserAccount;
  products: ProductItem[];
  suppliers: Supplier[];
  purchaseOrders: PurchaseOrder[];
  workflows: WorkflowItem[];
  businessMemory: BusinessRule[];
  messages: ChatMessage[];
  pendingPrompt: string | null;
  onConsumePendingPrompt: () => void;
  onAddMessage: (msg: ChatMessage) => void;
  onToggleRule: (ruleId: string) => void;
  onAddRule: (rule: BusinessRule) => void;
  onDeleteRule: (ruleId: string) => void;
  onCreateOrchestration: (workflow: WorkflowItem, po: PurchaseOrder) => void;
  /** When the app is connected to the backend: the AI orchestrator of the backend answers. */
  onBackendChat?: (
    message: string
  ) => Promise<{ reply: string; workflowId: string; poId?: string; anomalies: string[] }>;
  onSelectWorkflowAndNavigate: (wfId: string) => void;
  onSelectPoAndNavigate: (poId: string) => void;
  onNavigate: (page: PageId) => void;
}

interface AssistantApiResponse {
  reply: string;
  workflowTitle: string;
  steps: { title: string; detail: string; source: string; status: string }[];
  recommendedItems: {
    productId: string;
    productName: string;
    sku: string;
    currentStock: number;
    targetStock: number;
    inTransit: number;
    recommendedQty: number;
    supplierId: string;
    supplierName: string;
    unitPrice: number;
    deliveryDays: number;
    rationale: string;
  }[];
  anomalies: string[];
  error?: string;
}

const SUGGESTED_PROMPTS = [
  'Prépare le plan d’achat de la semaine prochaine.',
  'Prépare le plan d’achat de la semaine prochaine, budget max 50000 DH.',
  'Wjjed lia commande dyal had simana, ghir les produits li ghadi ysaliw.',
];

export const AssistantPage: React.FC<AssistantPageProps> = ({
  currentUser,
  products,
  suppliers,
  purchaseOrders,
  workflows,
  businessMemory,
  messages,
  pendingPrompt,
  onConsumePendingPrompt,
  onAddMessage,
  onToggleRule,
  onAddRule,
  onDeleteRule,
  onCreateOrchestration,
  onBackendChat,
  onSelectWorkflowAndNavigate,
  onSelectPoAndNavigate,
  onNavigate,
}) => {
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [rightTab, setRightTab] = useState<'orchestration' | 'memory'>('orchestration');
  const [newRuleTitle, setNewRuleTitle] = useState('');
  const [newRuleDesc, setNewRuleDesc] = useState('');
  const [newRuleValue, setNewRuleValue] = useState('');
  const [newRuleCategory, setNewRuleCategory] = useState<BusinessRule['category']>('Fournisseur');
  const chatEndRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, loading]);

  const sendMessage = async (textToSend: string) => {
    const trimmed = textToSend.trim();
    if (!trimmed || loading) return;

    const nowTime = new Date().toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
    const userMsg: ChatMessage = {
      id: `msg-${Date.now()}-u`,
      sender: 'user',
      text: trimmed,
      timestamp: nowTime,
    };
    onAddMessage(userMsg);
    setInput('');
    setLoading(true);

    if (onBackendChat) {
      try {
        const result = await onBackendChat(trimmed);
        onAddMessage({
          id: `msg-${Date.now()}-a`,
          sender: 'assistant',
          text: result.reply,
          timestamp: new Date().toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }),
          workflowId: result.workflowId,
          poId: result.poId,
          anomalies: result.anomalies,
        });
      } catch (err: unknown) {
        onAddMessage({
          id: `msg-${Date.now()}-err`,
          sender: 'assistant',
          text: err instanceof Error ? err.message : 'Le backend OrkestrIA ne répond pas.',
          timestamp: new Date().toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }),
          isError: true,
        });
      } finally {
        setLoading(false);
      }
      return;
    }

    try {
      const response = await fetch('/api/assistant', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: trimmed,
          userRole: currentUser.role,
          businessMemory: businessMemory.filter((r) => r.active),
          inventory: products,
          suppliers: suppliers.map((s) => ({
            id: s.id,
            name: s.name,
            city: s.city,
            onTimeRate: s.onTimeRate,
            avgDeliveryDays: s.avgDeliveryDays,
            paymentTerms: s.paymentTerms,
            isPreferred: s.isPreferred,
            quotes: s.quotes,
          })),
          pendingOrders: purchaseOrders.filter((po) => po.status === 'En attente'),
        }),
      });

      const data: AssistantApiResponse = await response.json();

      if (!response.ok || data.error) {
        onAddMessage({
          id: `msg-${Date.now()}-err`,
          sender: 'assistant',
          text:
            data.error ||
            "L'orchestrateur Gemini n'a pas pu traiter la demande. Vérifiez la configuration serveur.",
          timestamp: new Date().toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }),
          isError: true,
        });
        setLoading(false);
        return;
      }

      let createdWfId: string | undefined;
      let createdPoId: string | undefined;

      if (Array.isArray(data.steps) && data.steps.length > 0) {
        const numSuffix = Math.floor(105 + Math.random() * 890);
        createdWfId = `WF-2026-${numSuffix}`;
        const poRefNum = Math.floor(43 + Math.random() * 50);
        createdPoId = `PO-${poRefNum}`;
        const poRef = `BC-2026-0${poRefNum}`;

        const validLines = (data.recommendedItems || [])
          .filter((item) => item.recommendedQty > 0)
          .map((item) => {
            const matchedSup =
              suppliers.find((s) => s.id === item.supplierId) ||
              suppliers.find((s) => s.name.toLowerCase().includes(item.supplierName.toLowerCase())) ||
              suppliers[0];
            return {
              productId: item.productId,
              sku: item.sku,
              productName: item.productName,
              unit: products.find((p) => p.id === item.productId)?.unit || 'Unité',
              aiRecommendedQty: item.recommendedQty,
              finalQty: item.recommendedQty,
              aiSupplierId: matchedSup.id,
              selectedSupplierId: matchedSup.id,
              unitPrice: item.unitPrice,
              deliveryDays: item.deliveryDays,
              rationale: item.rationale,
            };
          });

        const newWorkflow: WorkflowItem = {
          id: createdWfId,
          title: data.workflowTitle || 'Orchestration Assistant IA',
          objective: trimmed,
          requestedBy: currentUser.name,
          createdAt: `Aujourd'hui · ${nowTime}`,
          status: validLines.length > 0 ? 'À valider' : 'Terminé',
          sourcesConsulted: [
            'stocks_ventes_atlas_S50.xlsx',
            'catalogue_fournisseurs_2026.csv',
            'Mémoire Métier',
          ],
          anomalies: data.anomalies || [],
          recommendationSummary: data.reply.slice(0, 260),
          nextStep:
            validLines.length > 0
              ? `Révision et validation humaine du bon ${poRef}.`
              : 'Analyse consultée, aucune commande nécessaire.',
          linkedPoId: validLines.length > 0 ? createdPoId : undefined,
          steps: [
            ...data.steps.map((st, idx) => ({
              id: `step-${idx + 1}`,
              index: idx + 1,
              title: st.title,
              detail: st.detail,
              source: st.source,
              status: 'completed' as const,
              timestamp: nowTime,
            })),
            {
              id: 'step-human',
              index: data.steps.length + 1,
              title: 'Validation humaine obligatoire',
              detail:
                validLines.length > 0
                  ? `Bon ${poRef} préparé pour approbation du Gérant.`
                  : 'Aucune action d’achat déclenchée.',
              source: 'Centre de Validation Humaine',
              status: validLines.length > 0 ? ('active' as const) : ('completed' as const),
              timestamp: validLines.length > 0 ? 'En attente' : nowTime,
            },
          ],
        };

        const newPo: PurchaseOrder = {
          id: createdPoId,
          reference: poRef,
          title: data.workflowTitle || 'Proposition d’achat OrkestrIA',
          createdAt: `08/12/2026 · ${nowTime}`,
          deliveryExpectedDate: '10/12/2026',
          createdBy: `OrkestrIA · Demandé par ${currentUser.name}`,
          status: 'En attente',
          workflowId: createdWfId,
          notes: `Généré depuis l'Assistant IA suite à : "${trimmed}"`,
          humanModified: false,
          lines: validLines,
        };

        if (validLines.length > 0) {
          onCreateOrchestration(newWorkflow, newPo);
        }
      }

      onAddMessage({
        id: `msg-${Date.now()}-a`,
        sender: 'assistant',
        text: data.reply,
        timestamp: new Date().toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }),
        workflowId: createdWfId,
        poId: createdPoId,
        anomalies: data.anomalies,
      });
    } catch (err: unknown) {
      onAddMessage({
        id: `msg-${Date.now()}-err`,
        sender: 'assistant',
        text:
          err instanceof Error
            ? `Erreur réseau : ${err.message}`
            : 'Impossible de joindre le serveur OrkestrIA.',
        timestamp: new Date().toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }),
        isError: true,
      });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (pendingPrompt) {
      const p = pendingPrompt;
      onConsumePendingPrompt();
      void sendMessage(p);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pendingPrompt]);

  const handleAddRule = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newRuleTitle.trim() || !newRuleDesc.trim()) return;
    onAddRule({
      id: `MEM-${Date.now()}`,
      title: newRuleTitle.trim(),
      category: newRuleCategory,
      description: newRuleDesc.trim(),
      valueLabel: newRuleValue.trim() || 'Règle active',
      active: true,
    });
    setNewRuleTitle('');
    setNewRuleDesc('');
    setNewRuleValue('');
  };

  const latestWorkflow = workflows[0];

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 lg:h-[calc(100vh-7rem)] 2xl:h-[calc(100vh-8rem)] lg:min-h-[540px] items-stretch">
      {/* Left / Center: Conversational Orchestrator */}
      <div className="lg:col-span-7 xl:col-span-8 ork-card flex flex-col h-full min-h-0 overflow-hidden">
        {/* Top Context Banner */}
        <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3 bg-[#FAF6F2] dark:bg-[#172338]">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-[#132238] text-[#E0A978] flex items-center justify-center shrink-0">
              <Bot className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h2 className="ork-card-title truncate">Orchestrateur Opérationnel OrkestrIA</h2>
              <p className="ork-meta truncate">
                Connecté à {products.length} produits · {suppliers.length} fournisseurs ·{' '}
                {businessMemory.filter((r) => r.active).length} règles métier actives
              </p>
            </div>
          </div>
          <Pill tone="bronze">Validation humaine requise avant envoi</Pill>
        </div>

        {/* Messages Feed */}
        <div className="flex-1 min-h-[280px] lg:min-h-0 p-5 space-y-4 overflow-y-auto max-h-[520px] lg:max-h-none">
          {messages.map((msg) => {
            const isUser = msg.sender === 'user';
            return (
              <div
                key={msg.id}
                className={`flex gap-3 ${isUser ? 'justify-end' : 'justify-start'}`}
              >
                {!isUser && (
                  <div className="w-8 h-8 rounded-lg bg-[#1E40AF] text-white flex items-center justify-center shrink-0 mt-0.5">
                    <Bot className="w-4 h-4" />
                  </div>
                )}

                <div
                  className={`max-w-[85%] rounded-xl px-4 py-3.5 text-sm space-y-3 ${
                    isUser
                      ? 'bg-[#132238] dark:bg-[#1E3A8A] text-white'
                      : msg.isError
                      ? 'bg-red-50 dark:bg-red-950/40 text-[#B91C1C] dark:text-red-300 border border-red-200 dark:border-red-900'
                      : 'bg-[#F6F7F9] dark:bg-[#19263C] text-[#132238] dark:text-slate-100 border border-slate-200 dark:border-slate-700'
                  }`}
                >
                  <div className="whitespace-pre-line leading-relaxed text-[13.5px]">{msg.text}</div>

                  {msg.anomalies && msg.anomalies.length > 0 && (
                    <div className="rounded-lg bg-[#FAF6F2] dark:bg-[#231B16] border border-[#E5D3C0] dark:border-[#6B4226] p-3 space-y-1.5">
                      <div className="text-[11px] font-semibold text-[#78492A] dark:text-[#E0A978] flex items-center gap-1.5">
                        <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                        <span>Points d'attention détectés</span>
                      </div>
                      {msg.anomalies.map((a, idx) => (
                        <div key={idx} className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
                          · {a}
                        </div>
                      ))}
                    </div>
                  )}

                  {(msg.workflowId || msg.poId) && (
                    <div className="pt-2.5 flex flex-wrap items-center gap-2 border-t border-slate-200/80 dark:border-slate-700">
                      {msg.workflowId && (
                        <button
                          type="button"
                          onClick={() => onSelectWorkflowAndNavigate(msg.workflowId!)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#1E40AF] hover:bg-[#1E3A8A] text-white text-xs font-medium transition-colors cursor-pointer"
                        >
                          <GitBranch className="w-3.5 h-3.5" />
                          <span>Voir Workflow ({msg.workflowId})</span>
                        </button>
                      )}
                      {msg.poId && (
                        <button
                          type="button"
                          onClick={() => onSelectPoAndNavigate(msg.poId!)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#5C3A21] hover:bg-[#4A2E1A] text-white text-xs font-medium transition-colors cursor-pointer"
                        >
                          <ClipboardCheck className="w-3.5 h-3.5" />
                          <span>Valider le Bon de Commande</span>
                          <ArrowRight className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  )}

                  <div
                    className={`text-[10px] font-mono tabular-nums ${
                      isUser ? 'text-slate-300 text-right' : 'text-slate-400'
                    }`}
                  >
                    {msg.timestamp}
                  </div>
                </div>

                {isUser && (
                  <div className="w-8 h-8 rounded-lg bg-[#5C3A21] text-white flex items-center justify-center shrink-0 mt-0.5">
                    <User className="w-4 h-4" />
                  </div>
                )}
              </div>
            );
          })}

          {loading && (
            <div className="flex items-start gap-3">
              <div className="w-8 h-8 rounded-lg bg-[#1E40AF] text-white flex items-center justify-center shrink-0">
                <Loader2 className="w-4 h-4 animate-spin" />
              </div>
              <div className="rounded-xl px-4 py-3 bg-[#F6F7F9] dark:bg-[#19263C] border border-slate-200 dark:border-slate-700 text-xs text-slate-600 dark:text-slate-300 space-y-1">
                <div className="font-semibold text-[#132238] dark:text-white">
                  Orchestration en cours...
                </div>
                <div>Collecte des stocks, calcul des besoins nets et arbitrage fournisseurs.</div>
              </div>
            </div>
          )}
          <div ref={chatEndRef} />
        </div>

        {/* Prompt Suggestions + Input Bar */}
        <div className="p-4 sm:px-5 border-t border-slate-200 dark:border-slate-800 space-y-3 bg-[#F9FAFB] dark:bg-[#101A2B]">
          <div className="flex flex-wrap gap-2">
            {SUGGESTED_PROMPTS.map((prompt, idx) => (
              <button
                key={idx}
                type="button"
                onClick={() => void sendMessage(prompt)}
                disabled={loading}
                className="text-left text-xs px-3 py-1.5 rounded-lg bg-white dark:bg-[#172338] border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:border-[#1E40AF] hover:text-[#132238] dark:hover:text-white transition-colors cursor-pointer disabled:opacity-50 truncate max-w-full"
              >
                {prompt}
              </button>
            ))}
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              void sendMessage(input);
            }}
            className="flex items-center gap-2.5"
          >
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              disabled={loading}
              placeholder="Exprimez un objectif métier (ex : Prépare les achats de la semaine prochaine)..."
              className="ork-input flex-1 px-4 py-2.5 bg-white dark:bg-[#152033] text-sm"
            />
            <button
              type="submit"
              disabled={loading || !input.trim()}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#1E40AF] hover:bg-[#1E3A8A] text-white text-sm font-medium transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed whitespace-nowrap"
            >
              <span>Orchestrer</span>
              <Send className="w-4 h-4" />
            </button>
          </form>
        </div>
      </div>

      {/* Right Panel: Live Workflow Steps & Business Memory */}
      <div className="lg:col-span-5 xl:col-span-4 ork-card flex flex-col h-full min-h-0 overflow-hidden">
        <div className="p-2 border-b border-slate-200 dark:border-slate-800 grid grid-cols-2 gap-1.5 bg-[#F6F7F9] dark:bg-[#101A2B]">
          <button
            type="button"
            onClick={() => setRightTab('orchestration')}
            className={`py-2 px-3 rounded-lg text-xs transition-colors cursor-pointer ${
              rightTab === 'orchestration'
                ? 'bg-white dark:bg-[#1E40AF] text-[#132238] dark:text-white font-semibold shadow-xs'
                : 'text-slate-600 dark:text-slate-400 font-medium hover:text-[#132238] dark:hover:text-white'
            }`}
          >
            Étapes Orchestration
          </button>
          <button
            type="button"
            onClick={() => setRightTab('memory')}
            className={`py-2 px-3 rounded-lg text-xs transition-colors cursor-pointer flex items-center justify-center gap-1.5 ${
              rightTab === 'memory'
                ? 'bg-white dark:bg-[#5C3A21] text-[#132238] dark:text-white font-semibold shadow-xs'
                : 'text-slate-600 dark:text-slate-400 font-medium hover:text-[#132238] dark:hover:text-white'
            }`}
          >
            <BookOpen className="w-3.5 h-3.5 shrink-0" />
            <span>Mémoire Métier ({businessMemory.filter((r) => r.active).length})</span>
          </button>
        </div>

        {rightTab === 'orchestration' ? (
          <div className="p-5 space-y-5 overflow-y-auto flex-1 min-h-0">
            {latestWorkflow ? (
              <>
                <div className="space-y-1.5 pb-4 border-b border-slate-100 dark:border-slate-800">
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="ork-card-title">{latestWorkflow.title}</h3>
                    <StatusPill status={latestWorkflow.status} />
                  </div>
                  <div className="ork-meta font-mono">{latestWorkflow.id}</div>
                </div>

                <div>
                  {latestWorkflow.steps.map((step, idx) => {
                    const isLast = idx === latestWorkflow.steps.length - 1;
                    return (
                      <div key={step.id} className="flex gap-3">
                        <div className="flex flex-col items-center">
                          <div
                            className={`w-6 h-6 rounded-full flex items-center justify-center text-[11px] font-mono shrink-0 ${
                              step.status === 'completed'
                                ? 'bg-[#1E40AF] text-white'
                                : step.status === 'active'
                                ? 'bg-[#8B5A2B] text-white'
                                : 'bg-slate-200 dark:bg-slate-700 text-slate-600 dark:text-slate-300'
                            }`}
                          >
                            {step.status === 'completed' ? (
                              <CheckCircle2 className="w-3.5 h-3.5" />
                            ) : (
                              step.index
                            )}
                          </div>
                          {!isLast && (
                            <div className="w-px flex-1 bg-slate-200 dark:bg-slate-700 my-1.5" />
                          )}
                        </div>
                        <div className={`${isLast ? 'pb-0' : 'pb-4'} min-w-0 flex-1`}>
                          <div className="text-[13px] font-semibold text-[#132238] dark:text-white leading-snug">
                            {step.title}
                          </div>
                          <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed mt-0.5">
                            {step.detail}
                          </p>
                          <div className="text-[10.5px] font-mono text-slate-400 mt-1">
                            {step.source} · {step.timestamp}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>

                {latestWorkflow.linkedPoId && (
                  <div className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-2.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="ork-label">Bon préparé</span>
                      <span className="font-mono font-semibold text-[#132238] dark:text-white">
                        {purchaseOrders.find((p) => p.id === latestWorkflow.linkedPoId)?.reference ||
                          latestWorkflow.linkedPoId}
                      </span>
                    </div>
                    <div className="flex items-center justify-between text-xs">
                      <span className="ork-label">Montant estimé</span>
                      <span className="font-display text-sm font-bold text-[#5C3A21] dark:text-[#E0A978] tabular-nums whitespace-nowrap">
                        {formatDH(
                          (
                            purchaseOrders.find((p) => p.id === latestWorkflow.linkedPoId)?.lines || []
                          ).reduce((s, l) => s + l.finalQty * l.unitPrice, 0)
                        )}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => onSelectPoAndNavigate(latestWorkflow.linkedPoId!)}
                      className="w-full mt-1 py-2.5 px-3 rounded-lg bg-[#5C3A21] hover:bg-[#4A2E1A] text-white text-xs font-medium transition-colors cursor-pointer flex items-center justify-center gap-1.5"
                    >
                      <span>Contrôler et approuver</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}
              </>
            ) : (
              <p className="text-xs text-slate-500">Aucun workflow récent.</p>
            )}
          </div>
        ) : (
          /* Business Memory Editable Panel (PDF Section 7.3) */
          <div className="p-5 space-y-4 overflow-y-auto flex-1 min-h-0">
            <p className="ork-card-sub mt-0">
              Règles d'entreprise consultables et modifiables injectées automatiquement dans chaque analyse
              OrkestrIA.
            </p>

            <div className="space-y-2.5">
              {businessMemory.map((rule) => (
                <div
                  key={rule.id}
                  className={`p-3.5 rounded-lg border transition-colors space-y-2 ${
                    rule.active
                      ? 'bg-[#FAF6F2] dark:bg-[#192436] border-[#E5D5C3] dark:border-slate-700'
                      : 'bg-slate-50 dark:bg-[#101827] border-slate-200 dark:border-slate-800 opacity-65'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <span className="text-[13px] font-semibold text-[#132238] dark:text-white leading-snug">
                      {rule.title}
                    </span>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => onToggleRule(rule.id)}
                        className={`px-2 py-0.5 rounded-full text-[11px] font-medium transition-colors cursor-pointer ${
                          rule.active
                            ? 'bg-[#1E40AF] text-white'
                            : 'bg-slate-200 dark:bg-slate-700 text-slate-600 dark:text-slate-300'
                        }`}
                      >
                        {rule.active ? 'Active' : 'Inactive'}
                      </button>
                      {!rule.locked && (
                        <button
                          type="button"
                          onClick={() => onDeleteRule(rule.id)}
                          className="p-1 rounded text-slate-400 hover:text-[#B91C1C] transition-colors cursor-pointer"
                          aria-label="Supprimer la règle"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                    {rule.description}
                  </p>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <Pill tone="bronze">{rule.category}</Pill>
                    <span className="ork-meta font-mono">{rule.valueLabel}</span>
                  </div>
                </div>
              ))}
            </div>

            {onBackendChat ? (
              <button
                type="button"
                onClick={() => onNavigate('memory')}
                className="w-full py-2.5 rounded-lg bg-[#132238] hover:bg-[#1B3152] text-white text-xs font-medium flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
              >
                <span>Modifier les valeurs et voir les règles apprises</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            ) : (
            <form
              onSubmit={handleAddRule}
              className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-2.5"
            >
              <div className="ork-card-title text-sm">Ajouter une règle métier</div>
              <input
                type="text"
                value={newRuleTitle}
                onChange={(e) => setNewRuleTitle(e.target.value)}
                placeholder="Titre (ex : Priorité Maghreb Supply Hygiène)"
                className="ork-input w-full px-3 py-2 text-xs"
              />
              <div className="grid grid-cols-2 gap-2">
                <select
                  value={newRuleCategory}
                  onChange={(e) => setNewRuleCategory(e.target.value as BusinessRule['category'])}
                  className="ork-input px-2.5 py-2 text-xs"
                >
                  <option value="Fournisseur">Fournisseur</option>
                  <option value="Budget">Budget</option>
                  <option value="Délai">Délai</option>
                  <option value="Stock">Stock</option>
                </select>
                <input
                  type="text"
                  value={newRuleValue}
                  onChange={(e) => setNewRuleValue(e.target.value)}
                  placeholder="Seuil (ex : 48h max)"
                  className="ork-input px-2.5 py-2 text-xs"
                />
              </div>
              <textarea
                rows={2}
                value={newRuleDesc}
                onChange={(e) => setNewRuleDesc(e.target.value)}
                placeholder="Instruction pour l'IA..."
                className="ork-input w-full px-3 py-2 text-xs"
              />
              <button
                type="submit"
                className="w-full py-2.5 rounded-lg bg-[#132238] hover:bg-[#1B3152] text-white text-xs font-medium flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Enregistrer dans la Mémoire</span>
              </button>
            </form>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
