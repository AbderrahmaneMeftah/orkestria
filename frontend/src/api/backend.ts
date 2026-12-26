/**
 * Link between this frontend and the FastAPI backend (backend/).
 *
 * URL of the backend: VITE_API_URL in frontend/.env.local (default http://127.0.0.1:8000).
 * If the backend cannot be reached at login, the app keeps working with the mock data
 * (src/data/mockData.ts): the demo never stops.
 */
import { DEMO_USERS } from '../data/mockData';
import { guessCategory } from '../utils/orchestrator';
import {
  HistoryEntry,
  ProductItem,
  PurchaseOrder,
  PurchaseOrderLine,
  Supplier,
  UserAccount,
  UserRole,
  WorkflowItem,
  WorkflowStatus,
  WorkflowStep,
} from '../types';

export const API_URL: string =
  (import.meta as unknown as { env: Record<string, string | undefined> }).env.VITE_API_URL ||
  'http://127.0.0.1:8000';

let token: string | null = null;

/** Network problem (backend off) vs. answer from the backend (wrong password, ...). */
export class BackendUnreachable extends Error {}
export class BackendError extends Error {}

export async function call<T>(path: string, init: RequestInit = {}): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`${API_URL}${path}`, {
      ...init,
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...(init.headers || {}),
      },
    });
  } catch {
    throw new BackendUnreachable(`Backend injoignable (${API_URL})`);
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const detail = (data as { detail?: unknown }).detail;
    throw new BackendError(typeof detail === 'string' ? detail : `Erreur ${res.status}`);
  }
  return data as T;
}

// ---------- Backend formats (see backend/app/schemas) ----------
interface ApiUser { id: number; email: string; full_name: string; role: string }
interface ApiProduct {
  id: number; sku: string; name: string; current_stock: number;
  safety_stock: number; avg_weekly_sales: number; status: string;
  in_transit?: number;
}
interface ApiSupplierOffer {
  id: number; name: string; product_id: number; product_sku: string; product_name: string;
  unit_price: number; delivery_days: number; is_priority: boolean;
}
interface ApiStep { name: string; status: string; detail: string }
interface ApiWorkflow {
  id: number; user_id: number; objective: string; status: string; steps: ApiStep[];
  recommendation: string | null; anomalies: string | null; thread_id: string | null;
  created_at: string; updated_at: string;
}
interface ApiOrder {
  id: number; workflow_id: number; product_sku: string; product_name: string; supplier_name: string;
  quantity: number; unit_price: number; total_amount: number; delivery_days: number; status: string;
  proposed_quantity?: number | null; proposed_supplier?: string | null; priority?: string | null;
  rationale?: string | null; learned?: string[]; postponable?: boolean;
}
interface ApiHistory {
  approval_id: number; decided_at: string; decision: string; validator_name: string;
  workflow_id: number; objective: string; order_id: number; product_name: string;
  supplier_name: string; quantity: number; total_amount: number;
  modifications: string | null; comment: string | null;
}

export interface BackendData {
  products: ProductItem[];
  suppliers: Supplier[];
  workflows: WorkflowItem[];
  purchaseOrders: PurchaseOrder[];
  history: HistoryEntry[];
}

// Needed to send decisions back: frontend ids -> backend ids
const orderIdByLine = new Map<string, number>();       // `${poId}|${sku}` -> order id
const supplierOfferId = new Map<string, number>();     // `${sku}|${supplierId}` -> supplier row id
const orderSnapshot = new Map<number, ApiOrder>();

const ROLE_FROM_API: Record<string, UserRole> = {
  manager: 'Manager / Gérant',
  admin: 'Administrateur',
  employee: 'Employé',
};

const WF_STATUS: Record<string, WorkflowStatus> = {
  a_valider: 'À valider',
  en_cours: 'En cours',
  termine: 'Terminé',
  refuse: 'Refusé',
};

const SOURCES = ['Base PostgreSQL (produits & fournisseurs)', 'Orchestrateur IA (Gemini + LangGraph)'];

export const supplierIdFromName = (name: string): string =>
  'SUP-' + name.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-');

const CITIES = [
  'Casablanca', 'Rabat', 'Fès', 'Fes', 'Marrakech', 'Tanger', 'Agadir', 'Meknès', 'Meknes', 'Oujda',
  'Kénitra', 'Kenitra', 'Tétouan', 'Tetouan', 'Safi', 'El Jadida', 'Nador', 'Khouribga', 'Settat',
  'Laayoune', 'Larache', 'Essaouira', 'Khemisset', 'Taza', 'Mohammedia',
];

/** The supplier names of the demo files contain the city ("Distri Atlas Casablanca"). */
function cityFromName(name: string): string {
  return CITIES.find((c) => name.includes(c)) || '—';
}

const poIdOf = (workflowId: number) => `PO-${workflowId}`;
const wfIdOf = (workflowId: number) => `WF-${workflowId}`;
const poRefOf = (workflowId: number) => `BC-2026-${String(workflowId).padStart(3, '0')}`;

function formatDate(iso: string): string {
  const d = new Date(iso.endsWith('Z') || iso.includes('+') ? iso : `${iso}Z`);
  if (Number.isNaN(d.getTime())) return iso;
  return `${d.toLocaleDateString('fr-FR')} · ${d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}`;
}

function toUser(u: ApiUser): UserAccount {
  const role = ROLE_FROM_API[u.role] || 'Employé';
  const demo = DEMO_USERS.find((d) => d.role === role) || DEMO_USERS[0];
  const initials = u.full_name.split(/\s+/).map((w) => w[0] || '').join('').slice(0, 2).toUpperCase();
  return { ...demo, id: `usr-${u.id}`, name: u.full_name, initials, email: u.email, role };
}

// ---------- Auth ----------
export async function login(email: string, password: string): Promise<UserAccount> {
  const data = await call<{ access_token: string; user: ApiUser }>('/auth/login', {
    method: 'POST',
    body: JSON.stringify({ email, password }),
  });
  token = data.access_token;
  return toUser(data.user);
}

export function logout(): void {
  token = null;
}

// ---------- Mapping backend -> frontend types ----------
function toProducts(products: ApiProduct[], offers: ApiSupplierOffer[]): ProductItem[] {
  return products.map((p) => {
    const prices = offers.filter((o) => o.product_sku === p.sku).map((o) => o.unit_price);
    const daily = p.avg_weekly_sales / 7;
    const inTransit = p.in_transit ?? 0;
    return {
      id: p.sku,
      sku: p.sku,
      name: p.name,
      category: guessCategory(p.name),
      unit: 'Unité',
      currentStock: p.current_stock,
      reservedQty: 0,
      targetStock: Math.round(p.safety_stock + p.avg_weekly_sales), // 1 week of sales + safety stock
      inTransitQty: inTransit,
      weeklySales: p.avg_weekly_sales,
      unitCostEstimate: prices.length ? Math.min(...prices) : 0,
      daysUntilStockout: daily > 0 ? Math.round(((p.current_stock + inTransit) / daily) * 10) / 10 : 99,
      sourceFile: 'Base PostgreSQL',
    };
  });
}

function toSuppliers(offers: ApiSupplierOffer[]): Supplier[] {
  const byName = new Map<string, ApiSupplierOffer[]>();
  offers.forEach((o) => byName.set(o.name, [...(byName.get(o.name) || []), o]));
  supplierOfferId.clear();
  return [...byName.entries()].map(([name, rows]) => {
    const id = supplierIdFromName(name);
    rows.forEach((r) => supplierOfferId.set(`${r.product_sku}|${id}`, r.id));
    return {
      id,
      name,
      city: cityFromName(name),
      category: 'Fournisseur',
      // Punctuality / quality / payment terms are not in the DB yet: we do not invent them.
      onTimeRate: 0,
      qualityScore: 0,
      performanceMeasured: false,
      avgDeliveryDays: Math.round((rows.reduce((s, r) => s + r.delivery_days, 0) / rows.length) * 10) / 10,
      paymentTerms: '—',
      isPreferred: rows.some((r) => r.is_priority),
      contactEmail: '',
      contactPhone: '',
      quotes: rows.map((r) => ({
        productId: r.product_sku,
        unitPrice: r.unit_price,
        deliveryDays: r.delivery_days,
        minOrderQty: 0,
        inStock: true,
      })),
    };
  });
}

function toWorkflow(wf: ApiWorkflow, hasOrders: boolean, requestedBy: string): WorkflowItem {
  const steps: WorkflowStep[] = (wf.steps || []).map((s, i) => ({
    id: `step-${i + 1}`,
    index: i + 1,
    title: s.name,
    detail: s.detail,
    source: s.detail.includes('Gemini') ? 'Gemini' : 'OrkestrIA',
    status: s.status === 'termine' ? 'completed' : s.status === 'en_attente' ? 'active' : 'pending',
    timestamp: s.status === 'en_attente' ? 'En attente' : formatDate(wf.updated_at),
  }));
  const status = WF_STATUS[wf.status] || 'En cours';
  return {
    id: wfIdOf(wf.id),
    title: wf.objective.length > 60 ? `${wf.objective.slice(0, 57)}...` : wf.objective,
    objective: wf.objective,
    requestedBy,
    createdAt: formatDate(wf.created_at),
    status,
    sourcesConsulted: SOURCES,
    anomalies: wf.anomalies ? wf.anomalies.split(' | ') : [],
    recommendationSummary: wf.recommendation || '',
    nextStep:
      status === 'À valider'
        ? `Validation humaine du bon ${poRefOf(wf.id)}.`
        : status === 'Terminé'
        ? 'Décisions enregistrées dans l’historique.'
        : 'Aucune action en attente.',
    linkedPoId: hasOrders ? poIdOf(wf.id) : undefined,
    steps,
  };
}

function toPurchaseOrder(wf: ApiWorkflow, orders: ApiOrder[]): PurchaseOrder {
  const poId = poIdOf(wf.id);
  const lines: PurchaseOrderLine[] = orders.map((o) => {
    orderIdByLine.set(`${poId}|${o.product_sku}`, o.id);
    orderSnapshot.set(o.id, o);
    const supId = supplierIdFromName(o.supplier_name);
    const aiSupId = o.proposed_supplier ? supplierIdFromName(o.proposed_supplier) : supId;
    return {
      productId: o.product_sku,
      sku: o.product_sku,
      productName: o.product_name,
      unit: 'Unité',
      aiRecommendedQty: o.proposed_quantity ?? o.quantity,
      finalQty: o.status === 'refuse' ? 0 : o.quantity,
      aiSupplierId: aiSupId,
      selectedSupplierId: supId,
      unitPrice: o.unit_price,
      deliveryDays: o.delivery_days,
      rationale: o.rationale || 'Proposé par l’orchestrateur IA (voir recommandation du workflow).',
      learned: o.learned ?? [],
      postponable: o.postponable ?? false,
      urgent: o.priority === 'urgent',
    };
  });
  const statuses = orders.map((o) => o.status);
  const status: PurchaseOrder['status'] = statuses.includes('a_valider')
    ? 'En attente'
    : statuses.every((s) => s === 'refuse')
    ? 'Refusé'
    : 'Approuvé';
  const maxDelay = Math.max(0, ...orders.map((o) => o.delivery_days));
  const delivery = new Date(Date.now() + maxDelay * 86400000).toLocaleDateString('fr-FR');
  return {
    id: poId,
    reference: poRefOf(wf.id),
    title: `Plan d’achat : ${wf.objective.slice(0, 50)}`,
    createdAt: formatDate(wf.created_at),
    deliveryExpectedDate: delivery,
    createdBy: 'OrkestrIA (Gemini + LangGraph)',
    status,
    workflowId: wfIdOf(wf.id),
    notes: '', // the manager's note (sent as comment with the decision)
    humanModified: false,
    lines,
  };
}

const OUTCOME: Record<string, HistoryEntry['outcome']> = {
  approuve: 'Approuvée telle quelle',
  modifie: 'Modifiée & Approuvée',
  refuse: 'Refusée',
};

function toHistory(rows: ApiHistory[], role: UserRole): HistoryEntry[] {
  return rows.map((h) => ({
    id: `HIS-${h.approval_id}`,
    reference: poRefOf(h.workflow_id),
    date: formatDate(h.decided_at),
    actionTitle: `${h.product_name} · ${h.supplier_name}`,
    initialPrompt: h.objective,
    aiProposalSummary: `${h.quantity} × ${h.product_name} chez ${h.supplier_name}`,
    humanDecisionSummary: h.modifications || h.comment || 'Validé sans modification.',
    outcome: h.decision === 'refuse' && h.comment?.startsWith('Reporté') ? 'Reportée' : OUTCOME[h.decision] || 'Approuvée telle quelle',
    validatorName: h.validator_name,
    validatorRole: role,
    totalAmountDH: h.total_amount,
    estimatedSavingsDH: 0,
    timeSavedMinutes: 0,
    sourcesUsed: SOURCES,
  }));
}

// ---------- Load everything ----------
export async function loadAll(currentUser: UserAccount): Promise<BackendData> {
  const [products, offers, workflows, orders] = await Promise.all([
    call<ApiProduct[]>('/products'),
    call<ApiSupplierOffer[]>('/suppliers'),
    call<ApiWorkflow[]>('/workflows'),
    call<ApiOrder[]>('/orders'),
  ]);
  // History is reserved to admin / manager in the backend
  const history =
    currentUser.role === 'Employé' ? [] : await call<ApiHistory[]>('/history').catch(() => []);

  orderIdByLine.clear();
  orderSnapshot.clear();
  const suppliers = toSuppliers(offers);
  const wfItems: WorkflowItem[] = [];
  const pos: PurchaseOrder[] = [];
  for (const wf of workflows) {
    const wfOrders = orders.filter((o) => o.workflow_id === wf.id);
    wfItems.push(toWorkflow(wf, wfOrders.length > 0, currentUser.name));
    if (wfOrders.length) pos.push(toPurchaseOrder(wf, wfOrders));
  }
  return {
    products: toProducts(products, offers),
    suppliers,
    workflows: wfItems,
    purchaseOrders: pos,
    history: toHistory(history, currentUser.role),
  };
}

// ---------- Import an Excel / CSV file into the database ----------
interface ImportResult { created: number; updated: number; issues?: { message: string }[] }

export async function uploadForm<T>(path: string, form: FormData): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`${API_URL}${path}`, {
      method: 'POST',
      headers: token ? { Authorization: `Bearer ${token}` } : {},
      body: form,
    });
  } catch {
    throw new BackendUnreachable(`Backend injoignable (${API_URL})`);
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const detail = (data as { detail?: unknown }).detail;
    throw new BackendError(typeof detail === 'string' ? detail : `Erreur ${res.status}`);
  }
  return data as T;
}

function upload(path: string, file: File): Promise<ImportResult> {
  const form = new FormData();
  form.append('file', file);
  return uploadForm<ImportResult>(path, form);
}

const issuesText = (r: ImportResult) =>
  r.issues?.length ? `\n${r.issues.length} donnée(s) à vérifier (page Données).` : '';

/** Products file (sku, name, current_stock, safety_stock, avg_weekly_sales) or
 *  suppliers file (sku, name, unit_price, delivery_days, is_priority) or weekly sales (sku, week, quantity). */
export async function importFile(file: File): Promise<string> {
  try {
    const r = await upload('/import/products', file);
    return `${r.created + r.updated} produits importés depuis ${file.name} (${r.created} nouveaux, ${r.updated} mis à jour).${issuesText(r)}`;
  } catch (err) {
    if (!(err instanceof BackendError) || !err.message.includes('Colonnes manquantes')) throw err;
  }
  try {
    const r = await upload('/import/sales', file);
    return `${r.created + r.updated} lignes de ventes par semaine importées depuis ${file.name}.${issuesText(r)}`;
  } catch (err) {
    if (!(err instanceof BackendError) || !err.message.includes('Colonnes manquantes')) throw err;
  }
  const r = await upload('/import/suppliers', file);
  return `${r.created + r.updated} offres fournisseurs importées depuis ${file.name} (${r.created} nouvelles, ${r.updated} mises à jour).${issuesText(r)}`;
}

// ---------- Chat with the AI orchestrator ----------
export interface ChatResult {
  reply: string;
  workflowId: string;
  poId?: string;
  anomalies: string[];
}

export async function chat(message: string): Promise<ChatResult> {
  const data = await call<{ workflow: ApiWorkflow; orders: ApiOrder[] }>('/chat', {
    method: 'POST',
    body: JSON.stringify({ message }),
  });
  const wf = data.workflow;
  return {
    reply: wf.recommendation || 'Analyse terminée.',
    workflowId: wfIdOf(wf.id),
    poId: data.orders.length ? poIdOf(wf.id) : undefined,
    anomalies: wf.anomalies ? wf.anomalies.split(' | ') : [],
  };
}

// ---------- Human decision on a purchase order ----------
export async function decidePurchaseOrder(
  po: PurchaseOrder,
  decision: 'Approuvé' | 'Refusé',
  note: string
): Promise<void> {
  for (const line of po.lines) {
    const orderId = orderIdByLine.get(`${po.id}|${line.sku}`);
    const original = orderId !== undefined ? orderSnapshot.get(orderId) : undefined;
    if (orderId === undefined || !original || original.status !== 'a_valider') continue;

    let body: Record<string, unknown>;
    if (decision === 'Refusé' || line.finalQty <= 0) {
      body = { decision: 'refuse' };
      // "Reporté" is read by the learning (memory.py): it is not a refusal of the product.
      if (decision === 'Approuvé' && line.postponable) body.comment = 'Reporté (budget)';
    } else {
      const supplierChanged = line.selectedSupplierId !== supplierIdFromName(original.supplier_name);
      const qtyChanged = line.finalQty !== original.quantity;
      if (supplierChanged || qtyChanged) {
        body = {
          decision: 'modifie',
          quantity: qtyChanged ? line.finalQty : undefined,
          supplier_id: supplierChanged ? supplierOfferId.get(`${line.sku}|${line.selectedSupplierId}`) : undefined,
        };
      } else {
        body = { decision: 'approuve' };
      }
    }
    if (note.trim()) body.comment = body.comment ? `${body.comment} : ${note.trim()}` : note.trim();
    await call(`/orders/${orderId}/decision`, { method: 'POST', body: JSON.stringify(body) });
  }
}
