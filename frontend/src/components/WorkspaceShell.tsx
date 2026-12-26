import React, { useState } from 'react';
import {
  LayoutDashboard,
  MessageSquareText,
  GitBranch,
  Scale,
  ClipboardCheck,
  History,
  DatabaseZap,
  Truck,
  SlidersHorizontal,
  GraduationCap,
  Search,
  Bell,
  Sun,
  Moon,
  LogOut,
  Building2,
  AlertTriangle,
  Menu,
  X,
} from 'lucide-react';
import { PageId, ProductItem, PurchaseOrder, UserAccount, WorkflowItem } from '../types';
import { computeAvailableStock, getCriticalProducts } from '../utils/orchestrator';
import { LogoMark } from './LogoMark';
import { CardHeader, Facts, Pill } from './ui';

interface WorkspaceShellProps {
  currentUser: UserAccount;
  activePage: PageId;
  onNavigate: (page: PageId) => void;
  onLogout: () => void;
  isDark: boolean;
  onToggleDark: (dark: boolean) => void;
  searchQuery: string;
  onSearchChange: (q: string) => void;
  products: ProductItem[];
  workflows: WorkflowItem[];
  purchaseOrders: PurchaseOrder[];
  /** true when the FastAPI backend answers: the version 2 pages need it. */
  backendMode: boolean;
  pendingSuggestions: number;
  children: React.ReactNode;
}

const PAGE_LABELS: Record<PageId, { title: string; subtitle: string }> = {
  dashboard: {
    title: 'Dashboard Opérationnel',
    subtitle: 'Indicateurs clés, couverture des stocks et alertes critiques',
  },
  assistant: {
    title: 'Assistant IA',
    subtitle: 'Formulez un objectif métier en langage naturel',
  },
  workflows: {
    title: 'Workflows & Orchestration',
    subtitle: 'Suivi transparent étape par étape des opérations',
  },
  suppliers: {
    title: 'Comparaison des Fournisseurs',
    subtitle: 'Arbitrage prix, délais, fiabilité et règles métier',
  },
  validation: {
    title: 'Validation des Commandes',
    subtitle: 'Centre de contrôle humain avant exécution finale',
  },
  import: {
    title: 'Données',
    subtitle: 'WhatsApp, photo, PDF, Excel : vous vérifiez avant d’enregistrer',
  },
  reception: {
    title: 'Réception des livraisons',
    subtitle: 'Le magasinier corrige ce qui est vraiment arrivé',
  },
  simulator: {
    title: 'Simulateur de scénarios',
    subtitle: 'Ventes, prix, retards : voir l’effet avant de décider',
  },
  memory: {
    title: 'Mémoire & Apprentissage',
    subtitle: 'Vos règles et ce que l’app apprend de vos décisions',
  },
  history: {
    title: 'Historique & Journal d’Audit',
    subtitle: 'Traçabilité complète des décisions humaines',
  },
};

export const WorkspaceShell: React.FC<WorkspaceShellProps> = ({
  currentUser,
  activePage,
  onNavigate,
  onLogout,
  isDark,
  onToggleDark,
  searchQuery,
  onSearchChange,
  products,
  workflows,
  purchaseOrders,
  backendMode,
  pendingSuggestions,
  children,
}) => {
  const [alertsOpen, setAlertsOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const pendingPoCount = purchaseOrders.filter((po) => po.status === 'En attente').length;
  const activeWfCount = workflows.filter((wf) => wf.status === 'À valider' || wf.status === 'En cours').length;
  const criticalProducts = getCriticalProducts(products);

  const allNavItems: { id: PageId; label: string; icon: React.ReactNode; count?: number; v2?: boolean }[] = [
    { id: 'dashboard', label: 'Tableau de bord', icon: <LayoutDashboard className="w-4 h-4" /> },
    { id: 'import', label: 'Données', icon: <DatabaseZap className="w-4 h-4" />, v2: true },
    { id: 'assistant', label: 'Assistant IA', icon: <MessageSquareText className="w-4 h-4" /> },
    {
      id: 'workflows',
      label: 'Workflows',
      icon: <GitBranch className="w-4 h-4" />,
      count: activeWfCount > 0 ? activeWfCount : undefined,
    },
    { id: 'suppliers', label: 'Fournisseurs', icon: <Scale className="w-4 h-4" /> },
    {
      id: 'validation',
      label: 'Validation',
      icon: <ClipboardCheck className="w-4 h-4" />,
      count: pendingPoCount > 0 ? pendingPoCount : undefined,
    },
    { id: 'reception', label: 'Réception', icon: <Truck className="w-4 h-4" />, v2: true },
    { id: 'simulator', label: 'Simulateur', icon: <SlidersHorizontal className="w-4 h-4" />, v2: true },
    {
      id: 'memory',
      label: 'Mémoire',
      icon: <GraduationCap className="w-4 h-4" />,
      count: pendingSuggestions > 0 ? pendingSuggestions : undefined,
      v2: true,
    },
    { id: 'history', label: 'Historique', icon: <History className="w-4 h-4" /> },
  ];
  const navItems = allNavItems.filter((item) => backendMode || !item.v2);

  const handleNavClick = (page: PageId) => {
    onNavigate(page);
    setMobileMenuOpen(false);
  };

  return (
    <div className="min-h-screen flex bg-[#F6F7F9] dark:bg-[#0B1320] text-[#111C2D] dark:text-slate-100">
      {/* Mobile Sidebar Backdrop */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 z-40 bg-black/40 lg:hidden"
          onClick={() => setMobileMenuOpen(false)}
        />
      )}

      {/* Left Sidebar (Navy Blue + Warm Bronze accent, inspired by reference screenshot) */}
      <aside
        className={`fixed lg:sticky top-0 left-0 z-50 h-screen w-64 shrink-0 bg-[#132238] dark:bg-[#0D1726] text-white flex flex-col justify-between border-r border-white/10 transition-transform duration-200 ${
          mobileMenuOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'
        }`}
      >
        <div className="p-5 space-y-6 overflow-y-auto">
          <div className="flex items-center justify-between">
            <LogoMark variant="light" size="md" />
            <button
              type="button"
              onClick={() => setMobileMenuOpen(false)}
              className="lg:hidden p-1.5 text-slate-300 hover:text-white cursor-pointer"
              aria-label="Fermer le menu"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          <nav className="space-y-1" aria-label="Navigation principale">
            {navItems.map((item) => {
              const isActive = activePage === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleNavClick(item.id)}
                  className={`w-full flex items-center justify-between px-3.5 py-2 rounded-lg text-sm font-medium transition-colors cursor-pointer whitespace-nowrap ${
                    isActive
                      ? 'bg-[#1E40AF] text-white'
                      : 'text-slate-300 hover:bg-[#1B3152] hover:text-white'
                  }`}
                >
                  <span className="flex items-center gap-3">
                    <span className={isActive ? 'text-[#E0A978]' : 'text-slate-400'}>{item.icon}</span>
                    <span>{item.label}</span>
                  </span>
                  {item.count !== undefined && (
                    <span
                      className={`ork-pill tabular-nums ${
                        isActive
                          ? 'bg-[#8B5A2B] text-white'
                          : 'bg-[#1D3252] text-[#E0A978]'
                      }`}
                    >
                      {item.count}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>
        </div>

        {/* Bottom Sidebar Controls: Theme Toggle + Company Info + Logout */}
        <div className="p-4 space-y-3 border-t border-white/10">
          {/* Light / Dark Mode Switcher (as seen in reference UI) */}
          <div className="grid grid-cols-2 gap-1 p-1 rounded-lg bg-[#0D1829] border border-white/10">
            <button
              type="button"
              onClick={() => onToggleDark(false)}
              className={`flex items-center justify-center gap-1.5 py-1.5 rounded-md text-xs font-medium transition-colors cursor-pointer ${
                !isDark ? 'bg-[#1B3152] text-white' : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <Sun className="w-3.5 h-3.5" />
              <span>Clair</span>
            </button>
            <button
              type="button"
              onClick={() => onToggleDark(true)}
              className={`flex items-center justify-center gap-1.5 py-1.5 rounded-md text-xs font-medium transition-colors cursor-pointer ${
                isDark ? 'bg-[#1B3152] text-white' : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <Moon className="w-3.5 h-3.5" />
              <span>Sombre</span>
            </button>
          </div>

          <div className="rounded-lg bg-[#192B47] px-3 py-2.5 flex items-center gap-2.5">
            <Building2 className="w-4 h-4 text-[#E0A978] shrink-0" />
            <div className="min-w-0">
              <div className="text-xs font-medium text-white truncate">{currentUser.company}</div>
              <div className="text-[11px] text-slate-300 truncate">{currentUser.city} · MAD (DH)</div>
            </div>
          </div>

          <button
            type="button"
            onClick={onLogout}
            className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-lg text-xs font-medium text-slate-300 hover:text-white hover:bg-[#1B3152] transition-colors cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Changer de session</span>
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top Bar (Clean 3-Zone Header) */}
        <header className="sticky top-0 z-30 h-16 bg-white/95 dark:bg-[#111C2D]/95 backdrop-blur-sm border-b border-slate-200 dark:border-slate-800 px-4 sm:px-6 xl:px-8 flex items-center justify-between gap-4">
          {/* Zone 1: Page Context / Breadcrumb */}
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-2 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-[#19263C] transition-colors cursor-pointer"
              aria-label="Ouvrir le menu"
            >
              <Menu className="w-4 h-4" />
            </button>
            <div className="min-w-0">
              <h1 className="font-display text-lg font-semibold tracking-[-0.01em] text-[#132238] dark:text-white truncate">
                {PAGE_LABELS[activePage].title}
              </h1>
              <p className="hidden sm:block ork-meta truncate">
                {PAGE_LABELS[activePage].subtitle}
              </p>
            </div>
          </div>

          {/* Zone 2: Global Search */}
          <div className="hidden md:flex items-center flex-1 max-w-sm">
            <div className="relative w-full">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => onSearchChange(e.target.value)}
                placeholder="Rechercher produit, fournisseur, BC..."
                className="ork-input w-full pl-9 pr-4 py-1.5 text-sm"
              />
            </div>
          </div>

          {/* Zone 3: Alerts Dropdown & User Profile */}
          <div className="flex items-center gap-3 shrink-0 relative">
            <button
              type="button"
              onClick={() => setAlertsOpen((prev) => !prev)}
              className="relative p-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#152033] text-slate-700 dark:text-slate-200 hover:border-[#8B5A2B] dark:hover:border-[#D49A6A] transition-colors cursor-pointer"
              aria-label="Alertes critiques"
            >
              <Bell className="w-4 h-4" />
              {criticalProducts.length > 0 && (
                <span className="absolute -top-1.5 -right-1.5 min-w-[18px] h-[18px] px-1 rounded-full bg-[#B91C1C] text-white text-[10px] font-semibold tabular-nums flex items-center justify-center">
                  {criticalProducts.length}
                </span>
              )}
            </button>

            {alertsOpen && (
              <div className="ork-card absolute right-0 top-12 w-80 sm:w-96 dark:border-slate-700 shadow-xl p-4 z-50 space-y-3.5">
                <CardHeader
                  as="h3"
                  title="Alertes Rupture"
                  aside={
                    <>
                      <Pill tone="danger" className="tabular-nums">
                        {criticalProducts.length}
                      </Pill>
                      <button
                        type="button"
                        onClick={() => setAlertsOpen(false)}
                        className="text-xs text-slate-500 dark:text-slate-400 hover:text-[#132238] dark:hover:text-white transition-colors cursor-pointer"
                      >
                        Fermer
                      </button>
                    </>
                  }
                />
                <div className="space-y-2 max-h-64 overflow-y-auto">
                  {criticalProducts.map((prod) => (
                    <div
                      key={prod.id}
                      className="p-3 rounded-lg bg-[#FAF6F2] dark:bg-[#19263C] border border-[#E6DACD] dark:border-slate-700 flex items-start gap-2.5"
                    >
                      <AlertTriangle className="w-4 h-4 text-[#B45309] dark:text-amber-400 shrink-0 mt-0.5" />
                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="text-xs font-semibold text-[#132238] dark:text-white truncate">
                          {prod.name}
                        </div>
                        <Facts
                          items={[
                            {
                              label: 'Rupture',
                              value: `${prod.daysUntilStockout.toFixed(1).replace('.', ',')} j`,
                              emphasis: true,
                            },
                            { label: 'Stock', value: prod.currentStock },
                            { label: 'Réservé', value: prod.reservedQty },
                            { label: 'Dispo', value: computeAvailableStock(prod) },
                            { label: 'En cours', value: prod.inTransitQty },
                          ]}
                        />
                      </div>
                    </div>
                  ))}
                  {criticalProducts.length === 0 && (
                    <p className="ork-meta py-4 text-center">Aucune alerte critique en cours.</p>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setAlertsOpen(false);
                    onNavigate('assistant');
                  }}
                  className="w-full py-2.5 px-3 rounded-lg bg-[#1E40AF] hover:bg-[#1E3A8A] text-white text-xs font-medium transition-colors cursor-pointer"
                >
                  Orchestrer les achats avec l’Assistant IA
                </button>
              </div>
            )}

            <div className="flex items-center gap-2.5 pl-3 border-l border-slate-200 dark:border-slate-700">
              <div className="w-8 h-8 rounded-lg bg-[#5C3A21] text-white text-xs font-semibold flex items-center justify-center shrink-0">
                {currentUser.initials}
              </div>
              <div className="hidden sm:block text-left leading-tight">
                <div className="text-xs font-semibold text-[#132238] dark:text-white whitespace-nowrap">
                  {currentUser.name}
                </div>
                <div className="text-[11px] text-[#8B5A2B] dark:text-[#E0A978] whitespace-nowrap">
                  {currentUser.role}
                </div>
              </div>
            </div>
          </div>
        </header>

        {/* Page Viewport */}
        <main className="flex-1 p-4 sm:p-6 2xl:p-8 max-w-[1440px] w-full mx-auto">{children}</main>
      </div>
    </div>
  );
};
