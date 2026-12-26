/** Version 2 endpoints (backend/app/routers/v2.py). They exist only when the backend is on. */
import { call, uploadForm } from './backend';

export interface MemoryRule {
  id: number; kind: string; title: string; description: string; value: number | null; active: boolean;
}
export interface LearnedRule {
  key: string; type: 'fournisseur' | 'quantite' | 'refus' | 'delai'; produit: string | null;
  fournisseur?: string; texte: string; statut: 'a_decider' | 'acceptee' | 'ignoree';
  preuves: { date: string; decision: string; commentaire: string | null; de?: string; vers?: string; qte_ia?: number; qte_finale?: number }[];
}
export interface Memory {
  rules: MemoryRule[]; learned: LearnedRule[]; treasury: { solde: number; engage: number } | null;
}
export interface ReceptionRow {
  order_id: number; workflow_id: number; sku: string; product_name: string; supplier_name: string;
  ordered_qty: number; promised_days: number; current_stock: number; received: boolean;
  received_qty: number | null; actual_days: number | null; note: string | null;
  received_by: string | null; received_at: string | null;
}
export interface GroupedOrder {
  reference: string; fournisseur: string; total: number; total_ttc: number; delai_jours: number; message: string;
  lignes: { produit_id: string; produit: string; qte: number; prix_unitaire: number; total: number }[];
}
export interface Trend { sku: string; product_name: string; pct: number; semaines: { week: string; quantity: number }[] }
export interface DataIssue { id: number; source: string; sku: string | null; kind: string; field: string | null; message: string }
export interface ExtractedRow {
  type: 'offre' | 'stock'; sku: string | null; texte_lu: string; fournisseur: string | null;
  prix_unitaire: number | null; delai_jours: number | null; quantite: number | null;
  ancien_prix: number | null; ancien_delai: number | null; ancien_stock: number | null;
}
export interface PlanSummary {
  nb_produits: number; nb_urgents: number; nb_ruptures: number; total_ht: number; total_ttc: number;
  depassement: number; nb_a_reporter: number; budget_max: number | null;
  tresorerie: { disponible: number; apres_plan: number; insuffisante: boolean } | null;
}
export interface Scenario {
  horizon_jours: number; ventes_pct: number; prix_pct: number; fournisseur: string | null;
  fournisseur_retard: number; fournisseur_absent: boolean; budget_max: number | null;
}
export interface SimulationResult {
  base: PlanSummary; scenario: PlanSummary; strategies: (PlanSummary & { nom: string; description: string })[];
  changements: { sku: string; produit: string; avant: string; apres: string }[]; sans_fournisseur: string[];
}

const send = <T>(path: string, method: string, body?: unknown) =>
  call<T>(path, { method, body: body === undefined ? undefined : JSON.stringify(body) });

export const getMemory = () => call<Memory>('/memory');
export const addNote = (title: string, description: string) =>
  send<MemoryRule>('/memory/rules', 'POST', { kind: 'note', title, description });
export const patchRule = (id: number, patch: { active?: boolean; value?: number }) =>
  send<MemoryRule>(`/memory/rules/${id}`, 'PATCH', patch);
export const deleteRule = (id: number) => send<void>(`/memory/rules/${id}`, 'DELETE');
export const answerLearned = (key: string, active: boolean | null) =>
  send<LearnedRule[]>('/memory/learned', 'POST', { key, active });

export const getReceptions = () => call<ReceptionRow[]>('/receptions');
export const receive = (orderId: number, body: { received_qty: number; actual_days: number; note: string }) =>
  send<{ sku: string; current_stock: number; missing: number; late_days: number }>(`/receptions/${orderId}`, 'POST', body);

export const getGroupedOrders = (workflowId: string) =>
  call<GroupedOrder[]>(`/workflows/${workflowId.replace('WF-', '')}/purchase-orders`);

export const simulate = (s: Scenario) => send<SimulationResult>('/simulate', 'POST', s);
export const getTrends = () => call<Trend[]>('/sales/trends');
export const getIssues = () => call<DataIssue[]>('/data-issues');
export const resolveIssue = (id: number, fix?: { field: string; value: number }) =>
  send<{ ok: boolean }>(`/data-issues/${id}/resolve`, 'POST', fix);

export function extract(text: string, file: File | null) {
  const form = new FormData();
  form.append('text', text);
  if (file) form.append('file', file);
  return uploadForm<{ source: 'gemini' | 'regles'; lignes: ExtractedRow[] }>('/import/extract', form);
}
export const confirmRows = (lignes: Partial<ExtractedRow>[]) =>
  send<{ offres: number; stocks: number }>('/import/confirm', 'POST', { lignes });
