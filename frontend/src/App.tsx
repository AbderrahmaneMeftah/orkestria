import React, { useEffect, useState } from 'react';
import {
  INITIAL_BUSINESS_MEMORY,
  INITIAL_DATA_SOURCES,
  INITIAL_HISTORY,
  INITIAL_PRODUCTS,
  INITIAL_PURCHASE_ORDERS,
  INITIAL_SUPPLIERS,
  INITIAL_WORKFLOWS,
} from './data/mockData';
import {
  BusinessRule,
  ChatMessage,
  DataSource,
  HistoryEntry,
  PageId,
  ProductItem,
  PurchaseOrder,
  UserAccount,
  WorkflowItem,
} from './types';
import { LoginPage } from './components/LoginPage';
import { WorkspaceShell } from './components/WorkspaceShell';
import { DashboardPage } from './components/DashboardPage';
import { AssistantPage } from './components/AssistantPage';
import { WorkflowsPage } from './components/WorkflowsPage';
import { SuppliersPage } from './components/SuppliersPage';
import { ValidationPage } from './components/ValidationPage';
import { HistoryPage } from './components/HistoryPage';
import { ImportPage } from './components/ImportPage';
import { ReceptionPage } from './components/ReceptionPage';
import { SimulatorPage } from './components/SimulatorPage';
import { MemoryPage } from './components/MemoryPage';
import { BUDGET_CAP_DH, computePoTotal } from './utils/orchestrator';
import * as backend from './api/backend';
import * as v2 from './api/v2';

const INITIAL_MESSAGES: ChatMessage[] = [
  {
    id: 'msg-welcome',
    sender: 'assistant',
    text:
      "Bonjour ! Je suis OrkestrIA, votre orchestrateur opérationnel.\n\nJ'ai analysé votre fichier stocks_ventes_atlas_S50.xlsx et détecté 4 produits critiques nécessitant un réapprovisionnement urgent (dont Détergent Pro 5L en rupture sous 1,5 jour). Exprimez un objectif métier ci-dessous pour générer ou ajuster un plan d'achat.",
    timestamp: '09:30',
    workflowId: 'WF-2026-104',
    poId: 'PO-041',
  },
];

/** Backend rules shown with the same cards as the demo rules. MEM-01 = budget cap (ValidationPage). */
function toBusinessRules(memory: v2.Memory): BusinessRule[] {
  const CATEGORY: Record<string, BusinessRule['category']> = {
    budget_max: 'Budget', tresorerie: 'Budget', delai_max: 'Délai', bonus_prioritaire: 'Fournisseur',
    jours_securite: 'Stock', tendance: 'Stock', note: 'Fournisseur',
  };
  return memory.rules.map((r) => ({
    id: r.kind === 'budget_max' ? 'MEM-01' : `RULE-${r.id}`,
    title: r.title,
    category: CATEGORY[r.kind] ?? 'Stock',
    description: r.description,
    valueLabel: r.kind === 'note' ? 'Note' : r.value === null ? '—' : r.value.toLocaleString('fr-FR'),
    active: r.active,
    locked: r.kind !== 'note',
  }));
}

export default function App() {
  const [currentUser, setCurrentUser] = useState<UserAccount | null>(null);
  const [activePage, setActivePage] = useState<PageId>('dashboard');
  const [isDark, setIsDark] = useState<boolean>(false);
  const [searchQuery, setSearchQuery] = useState<string>('');

  const [products, setProducts] = useState<ProductItem[]>(INITIAL_PRODUCTS);
  const [suppliers, setSuppliers] = useState(INITIAL_SUPPLIERS);
  // true = data and AI come from the FastAPI backend; false = mock data (backend unreachable)
  const [backendMode, setBackendMode] = useState<boolean>(false);
  const [dataSources, setDataSources] = useState<DataSource[]>(INITIAL_DATA_SOURCES);
  const [businessMemory, setBusinessMemory] = useState<BusinessRule[]>(INITIAL_BUSINESS_MEMORY);
  const [workflows, setWorkflows] = useState<WorkflowItem[]>(INITIAL_WORKFLOWS);
  const [purchaseOrders, setPurchaseOrders] = useState<PurchaseOrder[]>(INITIAL_PURCHASE_ORDERS);
  const [history, setHistory] = useState<HistoryEntry[]>(INITIAL_HISTORY);
  const [messages, setMessages] = useState<ChatMessage[]>(INITIAL_MESSAGES);

  const [memory, setMemory] = useState<v2.Memory | null>(null);
  const [trends, setTrends] = useState<v2.Trend[]>([]);

  const [selectedWorkflowId, setSelectedWorkflowId] = useState<string>(INITIAL_WORKFLOWS[0].id);
  const [selectedPoId, setSelectedPoId] = useState<string>(INITIAL_PURCHASE_ORDERS[0].id);
  const [pendingPrompt, setPendingPrompt] = useState<string | null>(null);

  useEffect(() => {
    const root = document.documentElement;
    if (isDark) {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
  }, [isDark]);

  const refreshFromBackend = async (user: UserAccount) => {
    const [data, mem, tr] = await Promise.all([backend.loadAll(user), v2.getMemory(), v2.getTrends()]);
    setMemory(mem);
    setBusinessMemory(toBusinessRules(mem));
    setTrends(tr);
    setProducts(data.products);
    setSuppliers(data.suppliers);
    setWorkflows(data.workflows);
    setPurchaseOrders(data.purchaseOrders);
    setHistory(data.history);
    // Real sources of the backend demo (the mock list also showed a PDF and Sage, which are not built).
    setDataSources([
      {
        id: 'SRC-DB-1', name: 'produits.xlsx', type: 'Excel', lastSync: 'Importé en base',
        daysSinceSync: 0, recordCount: data.products.length, accessLevel: 'Lecture seule', status: 'Synchronisé',
      },
      {
        id: 'SRC-DB-2', name: 'fournisseurs.xlsx', type: 'Excel', lastSync: 'Importé en base',
        daysSinceSync: 0,
        recordCount: data.suppliers.reduce((n, s) => n + s.quotes.length, 0),
        accessLevel: 'Lecture seule', status: 'Synchronisé',
      },
    ]);
    return data;
  };

  const handleLogin = async (
    demoUser: UserAccount,
    credentials: { email: string; password: string }
  ): Promise<string | void> => {
    try {
      const user = await backend.login(credentials.email, credentials.password);
      const data = await refreshFromBackend(user);
      if (data.workflows[0]) setSelectedWorkflowId(data.workflows[0].id);
      if (data.purchaseOrders[0]) setSelectedPoId(data.purchaseOrders[0].id);
      setMessages([
        {
          id: 'msg-welcome-backend',
          sender: 'assistant',
          text:
            `Bonjour ${user.name} ! Je suis connecté à vos données (${data.products.length} produits, ` +
            `${data.suppliers.length} fournisseurs). Écrivez votre objectif en français, en darija ou en arabe, ` +
            'par exemple : « Prépare le plan d’achat de la semaine prochaine, budget max 50000 DH ».',
          timestamp: new Date().toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }),
        },
      ]);
      setBackendMode(true);
      setCurrentUser(user);
      setActivePage('dashboard');
    } catch (err) {
      if (err instanceof backend.BackendUnreachable) {
        // Backend off: demo mode with the mock data
        console.warn(err.message, '-> mode démo (données fictives)');
        setBackendMode(false);
        setCurrentUser(demoUser);
        setActivePage('dashboard');
        return;
      }
      return err instanceof Error ? err.message : 'Connexion impossible.';
    }
  };

  const handleLogout = () => {
    backend.logout();
    setBackendMode(false);
    setCurrentUser(null);
    setProducts(INITIAL_PRODUCTS);
    setSuppliers(INITIAL_SUPPLIERS);
    setWorkflows(INITIAL_WORKFLOWS);
    setPurchaseOrders(INITIAL_PURCHASE_ORDERS);
    setHistory(INITIAL_HISTORY);
    setMessages(INITIAL_MESSAGES);
    setBusinessMemory(INITIAL_BUSINESS_MEMORY);
    setMemory(null);
    setTrends([]);
  };

  const reload = async () => {
    if (currentUser) await refreshFromBackend(currentUser);
  };

  /** Change a backend rule from the Assistant panel, then reload the memory. */
  const changeRule = (ruleId: string, action: (rule: v2.MemoryRule) => Promise<unknown>) => {
    const rule = memory?.rules.find((r) => (r.kind === 'budget_max' ? 'MEM-01' : `RULE-${r.id}`) === ruleId);
    if (!rule) return;
    action(rule)
      .then(reload)
      .catch((err: unknown) => window.alert(err instanceof Error ? err.message : 'Règle non modifiée.'));
  };

  const budgetRule = memory?.rules.find((r) => r.kind === 'budget_max');
  const supplierNames = suppliers.map((s) => s.name);
  const canDecide = currentUser?.role !== 'Employé';

  const handleBackendChat = async (message: string) => {
    const result = await backend.chat(message);
    if (currentUser) await refreshFromBackend(currentUser);
    setSelectedWorkflowId(result.workflowId);
    if (result.poId) setSelectedPoId(result.poId);
    return result;
  };

  const handleImportFileToBackend = async (file: File) => {
    const message = await backend.importFile(file);
    if (currentUser) await refreshFromBackend(currentUser);
    setDataSources((prev) => [
      {
        id: `SRC-${Date.now()}`,
        name: file.name,
        type: file.name.toLowerCase().endsWith('.csv') ? 'CSV' : 'Excel',
        lastSync: 'À l’instant',
        daysSinceSync: 0,
        recordCount: 0,
        accessLevel: 'Création brouillons',
        status: 'Synchronisé',
      },
      ...prev,
    ]);
    return message;
  };

  const handleImportProducts = (newProducts: ProductItem[], fileName: string) => {
    setProducts(newProducts);
    setDataSources((prev) => [
      {
        id: `SRC-${Date.now()}`,
        name: fileName,
        type: fileName.endsWith('.csv') ? 'CSV' : 'Excel',
        lastSync: 'À l’instant',
        daysSinceSync: 0,
        recordCount: newProducts.length,
        accessLevel: 'Création brouillons',
        status: 'Synchronisé',
      },
      ...prev,
    ]);
  };

  const handleSyncSource = (sourceId: string) => {
    setDataSources((prev) =>
      prev.map((src) =>
        src.id === sourceId
          ? { ...src, lastSync: 'À l’instant', daysSinceSync: 0, status: 'Synchronisé' }
          : src
      )
    );
  };

  const handleLaunchAssistantPrompt = (prompt: string) => {
    setPendingPrompt(prompt);
    setActivePage('assistant');
  };

  const handleCreateOrchestration = (workflow: WorkflowItem, po: PurchaseOrder) => {
    setWorkflows((prev) => [workflow, ...prev]);
    setPurchaseOrders((prev) => [po, ...prev]);
    setSelectedWorkflowId(workflow.id);
    setSelectedPoId(po.id);
  };

  const handleAdvanceWorkflowStep = (workflowId: string) => {
    setWorkflows((prev) =>
      prev.map((wf) => {
        if (wf.id !== workflowId) return wf;
        const activeIdx = wf.steps.findIndex((s) => s.status === 'active');
        if (activeIdx === -1) return wf;
        const now = new Date().toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
        const updatedSteps = wf.steps.map((s, idx) => {
          if (idx === activeIdx) return { ...s, status: 'completed' as const, timestamp: now };
          if (idx === activeIdx + 1) return { ...s, status: 'active' as const, timestamp: 'En cours' };
          return s;
        });
        const allDone = activeIdx === wf.steps.length - 1;
        return {
          ...wf,
          status: allDone ? 'Terminé' : idxIsValidation(updatedSteps) ? 'À valider' : 'En cours',
          steps: updatedSteps,
        };
      })
    );
  };

  function idxIsValidation(steps: WorkflowItem['steps']): boolean {
    const active = steps.find((s) => s.status === 'active');
    return Boolean(active && active.title.toLowerCase().includes('validation'));
  }

  const handleAssignSupplierToPo = (
    productId: string,
    supplierId: string,
    unitPrice: number,
    deliveryDays: number
  ) => {
    setPurchaseOrders((prev) =>
      prev.map((po) => {
        if (po.status !== 'En attente') return po;
        const hasLine = po.lines.some((l) => l.productId === productId);
        if (!hasLine) return po;
        return {
          ...po,
          humanModified: true,
          lines: po.lines.map((l) =>
            l.productId === productId
              ? { ...l, selectedSupplierId: supplierId, unitPrice, deliveryDays }
              : l
          ),
        };
      })
    );
  };

  const handleUpdatePoLine = (
    poId: string,
    productId: string,
    updates: {
      finalQty?: number;
      selectedSupplierId?: string;
      unitPrice?: number;
      deliveryDays?: number;
    }
  ) => {
    setPurchaseOrders((prev) =>
      prev.map((po) => {
        if (po.id !== poId) return po;
        const updatedLines = po.lines.map((l) =>
          l.productId === productId ? { ...l, ...updates } : l
        );
        const modified = updatedLines.some(
          (l) => l.finalQty !== l.aiRecommendedQty || l.selectedSupplierId !== l.aiSupplierId
        );
        return {
          ...po,
          humanModified: modified,
          lines: updatedLines,
        };
      })
    );
  };

  const handleDecidePo = (
    poId: string,
    decision: 'Approuvé' | 'Révision demandée' | 'Refusé',
    note: string
  ) => {
    const targetPo = purchaseOrders.find((p) => p.id === poId);
    if (!targetPo || !currentUser) return;

    if (backendMode && decision !== 'Révision demandée') {
      // Decisions are saved by the backend (approvals table), then we reload everything
      backend
        .decidePurchaseOrder(targetPo, decision, note)
        .then(() => refreshFromBackend(currentUser))
        .catch((err: unknown) =>
          window.alert(err instanceof Error ? err.message : 'Erreur lors de la validation.')
        );
      return;
    }

    setPurchaseOrders((prev) =>
      prev.map((po) => (po.id === poId ? { ...po, status: decision, notes: note } : po))
    );

    if (decision === 'Approuvé') {
      setProducts((prev) =>
        prev.map((prod) => {
          const orderedLine = targetPo.lines.find((l) => l.productId === prod.id);
          if (!orderedLine) return prod;
          return {
            ...prod,
            inTransitQty: prod.inTransitQty + orderedLine.finalQty,
          };
        })
      );
    }

    if (targetPo.workflowId && decision === 'Révision demandée') {
      setWorkflows((prev) =>
        prev.map((wf) =>
          wf.id === targetPo.workflowId
            ? {
                ...wf,
                status: 'En cours',
                nextStep: `Révision demandée par ${currentUser.name} sur ${targetPo.reference}.`,
              }
            : wf
        )
      );
    }

    if (targetPo.workflowId && (decision === 'Approuvé' || decision === 'Refusé')) {
      const now = new Date().toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
      const totalDH = computePoTotal(targetPo.lines);

      setWorkflows((prev) =>
        prev.map((wf) => {
          if (wf.id !== targetPo.workflowId) return wf;
          return {
            ...wf,
            status: decision === 'Approuvé' ? 'Terminé' : 'Refusé',
            nextStep:
              decision === 'Approuvé'
                ? 'Commande approuvée, quantités ajoutées aux commandes en cours et archivées.'
                : 'Commande annulée suite au refus du responsable.',
            steps: wf.steps.map((st, idx) =>
              idx === wf.steps.length - 1
                ? {
                    ...st,
                    status: 'completed',
                    timestamp: now,
                    detail: `${decision} par ${currentUser.name} (${Math.round(totalDH)} DH HT)`,
                  }
                : { ...st, status: 'completed' }
            ),
          };
        })
      );

      const outcome: HistoryEntry['outcome'] =
        decision === 'Refusé'
          ? 'Refusée'
          : targetPo.humanModified
          ? 'Modifiée & Approuvée'
          : 'Approuvée telle quelle';

      const newEntry: HistoryEntry = {
        id: `HIS-${Date.now()}`,
        reference: targetPo.reference,
        date: `08/12/2026 · ${now}`,
        actionTitle: targetPo.title,
        initialPrompt: targetPo.notes || 'Plan d’achat généré par OrkestrIA',
        aiProposalSummary: `${targetPo.lines.length} lignes préparées (${targetPo.lines
          .map((l) => `${l.aiRecommendedQty} ${l.productName}`)
          .join(', ')}).`,
        humanDecisionSummary:
          note.trim() ||
          (targetPo.humanModified
            ? `Quantités/fournisseurs ajustés par ${currentUser.name} avant validation.`
            : `Validé sans modification par ${currentUser.name}.`),
        outcome,
        validatorName: currentUser.name,
        validatorRole: currentUser.role,
        totalAmountDH: totalDH,
        estimatedSavingsDH: decision === 'Approuvé' ? Math.round(totalDH * 0.045) : 0,
        timeSavedMinutes: 42,
        sourcesUsed: ['stocks_ventes_atlas_S50.xlsx', 'catalogue_fournisseurs_2026.csv'],
      };

      setHistory((prev) => [newEntry, ...prev]);
    }
  };

  if (!currentUser) {
    return (
      <LoginPage onLogin={handleLogin} />
    );
  }

  return (
    <WorkspaceShell
      currentUser={currentUser}
      activePage={activePage}
      onNavigate={setActivePage}
      onLogout={handleLogout}
      isDark={isDark}
      onToggleDark={setIsDark}
      searchQuery={searchQuery}
      onSearchChange={setSearchQuery}
      products={products}
      workflows={workflows}
      purchaseOrders={purchaseOrders}
      backendMode={backendMode}
      pendingSuggestions={memory?.learned.filter((l) => l.statut === 'a_decider').length ?? 0}
    >
      {activePage === 'dashboard' && (
        <DashboardPage
          products={products}
          suppliers={suppliers}
          history={history}
          dataSources={dataSources}
          workflows={workflows}
          purchaseOrders={purchaseOrders}
          searchQuery={searchQuery}
          trends={backendMode ? trends : undefined}
          onImportProducts={handleImportProducts}
          onImportFileToBackend={backendMode ? handleImportFileToBackend : undefined}
          onSyncSource={handleSyncSource}
          onNavigate={setActivePage}
          onOpenPo={(poId) => {
            setSelectedPoId(poId);
            setActivePage('validation');
          }}
          onLaunchAssistantPrompt={handleLaunchAssistantPrompt}
        />
      )}

      {activePage === 'assistant' && (
        <AssistantPage
          currentUser={currentUser}
          products={products}
          suppliers={suppliers}
          purchaseOrders={purchaseOrders}
          workflows={workflows}
          businessMemory={businessMemory}
          messages={messages}
          pendingPrompt={pendingPrompt}
          onConsumePendingPrompt={() => setPendingPrompt(null)}
          onAddMessage={(msg) => setMessages((prev) => [...prev, msg])}
          onToggleRule={(id) =>
            backendMode ? changeRule(id, (r) => v2.patchRule(r.id, { active: !r.active })) :
            setBusinessMemory((prev) =>
              prev.map((r) => (r.id === id ? { ...r, active: !r.active } : r))
            )
          }
          onAddRule={(rule) => setBusinessMemory((prev) => [rule, ...prev])}
          onDeleteRule={(id) =>
            backendMode ? changeRule(id, (r) => v2.deleteRule(r.id)) :
            setBusinessMemory((prev) => prev.filter((r) => r.id !== id))
          }
          onCreateOrchestration={handleCreateOrchestration}
          onBackendChat={backendMode ? handleBackendChat : undefined}
          onSelectWorkflowAndNavigate={(wfId) => {
            setSelectedWorkflowId(wfId);
            setActivePage('workflows');
          }}
          onSelectPoAndNavigate={(poId) => {
            setSelectedPoId(poId);
            setActivePage('validation');
          }}
          onNavigate={setActivePage}
        />
      )}

      {activePage === 'workflows' && (
        <WorkflowsPage
          workflows={workflows}
          purchaseOrders={purchaseOrders}
          selectedWorkflowId={selectedWorkflowId}
          searchQuery={searchQuery}
          onSelectWorkflow={setSelectedWorkflowId}
          onAdvanceStep={handleAdvanceWorkflowStep}
          onOpenLinkedPo={(poId) => {
            setSelectedPoId(poId);
            setActivePage('validation');
          }}
        />
      )}

      {activePage === 'suppliers' && (
        <SuppliersPage
          products={products}
          suppliers={suppliers}
          purchaseOrders={purchaseOrders}
          searchQuery={searchQuery}
          onAssignSupplierToPo={handleAssignSupplierToPo}
          onNavigate={setActivePage}
        />
      )}

      {activePage === 'validation' && (
        <ValidationPage
          currentUser={currentUser}
          products={products}
          purchaseOrders={purchaseOrders}
          selectedPoId={selectedPoId}
          suppliers={suppliers}
          businessMemory={businessMemory}
          budgetCap={budgetRule?.value ?? BUDGET_CAP_DH}
          backendMode={backendMode}
          onSelectPo={setSelectedPoId}
          onUpdatePoLine={handleUpdatePoLine}
          onDecidePo={handleDecidePo}
        />
      )}

      {backendMode && activePage === 'import' && (
        <ImportPage
          products={products}
          suppliers={supplierNames}
          canEdit={canDecide}
          onImportExcel={handleImportFileToBackend}
          onChanged={reload}
        />
      )}

      {backendMode && activePage === 'reception' && <ReceptionPage onChanged={reload} />}

      {backendMode && activePage === 'simulator' && <SimulatorPage suppliers={supplierNames} />}

      {backendMode && activePage === 'memory' && (
        <MemoryPage memory={memory} canEdit={canDecide} onChanged={reload} />
      )}

      {activePage === 'history' && (
        <HistoryPage history={history} searchQuery={searchQuery} />
      )}
    </WorkspaceShell>
  );
}
