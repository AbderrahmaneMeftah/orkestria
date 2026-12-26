export type UserRole = 'Administrateur' | 'Manager / Gérant' | 'Employé';

export type PageId =
  | 'dashboard'
  | 'assistant'
  | 'workflows'
  | 'suppliers'
  | 'validation'
  | 'import'
  | 'reception'
  | 'simulator'
  | 'memory'
  | 'history';

export interface UserAccount {
  id: string;
  name: string;
  initials: string;
  email: string;
  role: UserRole;
  company: string;
  city: string;
  permissions: string[];
}

export interface ProductItem {
  id: string;
  sku: string;
  name: string;
  category: 'Alimentaire' | 'Entretien' | 'Matériaux';
  unit: string;
  currentStock: number;
  reservedQty: number;
  targetStock: number;
  inTransitQty: number;
  weeklySales: number;
  unitCostEstimate: number;
  daysUntilStockout: number;
  sourceFile: string;
}

export interface SupplierQuote {
  productId: string;
  unitPrice: number;
  deliveryDays: number;
  minOrderQty: number;
  inStock: boolean;
}

export interface Supplier {
  id: string;
  name: string;
  city: string;
  category: string;
  onTimeRate: number;
  qualityScore: number;
  avgDeliveryDays: number;
  paymentTerms: string;
  /** false = ponctualité / qualité / paiement not in the database yet (shown as "Non mesuré"). */
  performanceMeasured?: boolean;
  isPreferred: boolean;
  contactEmail: string;
  contactPhone: string;
  quotes: SupplierQuote[];
}

export interface DataSource {
  id: string;
  name: string;
  type: 'Excel' | 'CSV' | 'PDF' | 'ERP';
  lastSync: string;
  daysSinceSync: number;
  recordCount: number;
  accessLevel: 'Lecture seule' | 'Création brouillons' | 'Exécution après validation';
  status: 'Synchronisé' | 'Alerte fraîcheur' | 'Planifié';
}

export interface BusinessRule {
  id: string;
  title: string;
  category: 'Budget' | 'Délai' | 'Fournisseur' | 'Stock';
  description: string;
  valueLabel: string;
  active: boolean;
  /** Built-in rule: it can be switched off but not deleted. */
  locked?: boolean;
}

export type WorkflowStatus = 'À valider' | 'En cours' | 'Terminé' | 'Refusé';

export interface WorkflowStep {
  id: string;
  index: number;
  title: string;
  detail: string;
  source: string;
  status: 'completed' | 'active' | 'pending' | 'warning';
  timestamp: string;
}

export interface WorkflowItem {
  id: string;
  title: string;
  objective: string;
  requestedBy: string;
  createdAt: string;
  status: WorkflowStatus;
  sourcesConsulted: string[];
  anomalies: string[];
  recommendationSummary: string;
  nextStep: string;
  linkedPoId?: string;
  steps: WorkflowStep[];
}

export interface PurchaseOrderLine {
  productId: string;
  sku: string;
  productName: string;
  unit: string;
  aiRecommendedQty: number;
  finalQty: number;
  aiSupplierId: string;
  selectedSupplierId: string;
  unitPrice: number;
  deliveryDays: number;
  rationale: string;
  /** Version 2 (backend): learned rules used, postponed first if over budget, urgent. */
  learned?: string[];
  postponable?: boolean;
  urgent?: boolean;
}

export type PurchaseOrderStatus = 'En attente' | 'Révision demandée' | 'Approuvé' | 'Refusé';

export interface PurchaseOrder {
  id: string;
  reference: string;
  title: string;
  createdAt: string;
  deliveryExpectedDate: string;
  createdBy: string;
  status: PurchaseOrderStatus;
  workflowId?: string;
  notes: string;
  humanModified: boolean;
  lines: PurchaseOrderLine[];
}

export interface HistoryEntry {
  id: string;
  reference: string;
  date: string;
  actionTitle: string;
  initialPrompt: string;
  aiProposalSummary: string;
  humanDecisionSummary: string;
  outcome: 'Approuvée telle quelle' | 'Modifiée & Approuvée' | 'Refusée' | 'Reportée';
  validatorName: string;
  validatorRole: UserRole;
  totalAmountDH: number;
  estimatedSavingsDH: number;
  timeSavedMinutes: number;
  sourcesUsed: string[];
}

export interface ChatMessage {
  id: string;
  sender: 'user' | 'assistant';
  text: string;
  timestamp: string;
  workflowId?: string;
  poId?: string;
  anomalies?: string[];
  isError?: boolean;
}
