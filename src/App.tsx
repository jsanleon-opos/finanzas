import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Building2,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  CreditCard,
  LayoutDashboard,
  ListOrdered,
  Menu,
  PiggyBank,
  Plus,
  RotateCcw,
  Sliders,
  Target,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { FinanceProvider, useFinance } from './store/financeStore';
import { AppView, Transaction } from './types/finance';
import { formatMonthLabel } from './utils/formatters';
import { DashboardView } from './components/DashboardView';
import { TransactionsView } from './components/TransactionsView';
import { AccountsView } from './components/AccountsView';
import { LiabilitiesView } from './components/LiabilitiesView';
import { BudgetsView } from './components/BudgetsView';
import { GoalsView } from './components/GoalsView';
import { ImportModal } from './components/ImportModal';
import { TransactionModal } from './components/TransactionModal';

const NAV_ITEMS: Array<{
  id: AppView;
  label: string;
  icon: React.FC<{ className?: string }>;
}> = [
  { id: 'dashboard', label: 'Resumen mensual', icon: LayoutDashboard },
  { id: 'transactions', label: 'Movimientos', icon: ListOrdered },
  { id: 'accounts', label: 'Cuentas y tarjetas', icon: CreditCard },
  { id: 'liabilities', label: 'Hipoteca y deudas', icon: Building2 },
  { id: 'budgets', label: 'Presupuestos', icon: Sliders },
  { id: 'goals', label: 'Metas de ahorro', icon: Target },
];

const VIEW_TITLES: Record<AppView, string> = {
  dashboard: 'Resumen mensual',
  transactions: 'Movimientos',
  accounts: 'Cuentas y tarjetas',
  liabilities: 'Hipoteca y deudas',
  budgets: 'Presupuestos mensuales',
  goals: 'Metas de ahorro',
};

function AppShell() {
  const {
    selectedMonth,
    setSelectedMonth,
    availableMonths,
    getBudgetStatusesForMonth,
    resetDemoData,
    clearAllTransactions,
  } = useFinance();

  const [activeView, setActiveView] = useState<AppView>('dashboard');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [importModalOpen, setImportModalOpen] = useState(false);
  const [txModalOpen, setTxModalOpen] = useState(false);
  const [editingTx, setEditingTx] = useState<Transaction | null>(null);
  const [categoryDrilldown, setCategoryDrilldown] = useState<string | undefined>(undefined);
  const [toast, setToast] = useState<string | null>(null);
  const [showDataTools, setShowDataTools] = useState(false);

  const showToast = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => {
      setToast((curr) => (curr === msg ? null : curr));
    }, 4500);
  };

  const budgetAlertsCount = useMemo(() => {
    return getBudgetStatusesForMonth(selectedMonth).filter((s) => s.status !== 'ok').length;
  }, [getBudgetStatusesForMonth, selectedMonth]);

  const shiftMonth = (delta: number) => {
    const [y, m] = selectedMonth.split('-').map(Number);
    const d = new Date(y, m - 1 + delta, 1);
    const next = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    setSelectedMonth(next);
  };

  const handleCategorySelect = (category: string) => {
    setCategoryDrilldown(category);
    setActiveView('transactions');
  };

  return (
    <div className="flex min-h-screen bg-slate-50 text-slate-900">
      {/* Desktop Sidebar */}
      <aside className="hidden w-64 shrink-0 flex-col border-r border-slate-200 bg-white lg:flex">
        <div className="flex h-16 items-center gap-2.5 border-b border-slate-200 px-5">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-teal-700 text-white">
            <PiggyBank className="h-4 w-4" />
          </div>
          <div>
            <div className="text-sm font-bold tracking-tight text-slate-900">Caudal</div>
            <div className="text-[11px] text-slate-500">Finanzas personales</div>
          </div>
        </div>

        <nav className="flex-1 space-y-1 p-3">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeView === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveView(item.id)}
                className={`flex w-full items-center justify-between rounded-lg px-3 py-2.5 text-sm font-medium transition ${
                  active
                    ? 'bg-teal-50 text-teal-900'
                    : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                }`}
              >
                <span className="flex items-center gap-2.5">
                  <Icon
                    className={`h-4 w-4 ${active ? 'text-teal-700' : 'text-slate-400'}`}
                  />
                  {item.label}
                </span>
                {item.id === 'budgets' && budgetAlertsCount > 0 && (
                  <span className="num inline-flex items-center gap-1 text-xs font-semibold text-rose-700">
                    <AlertTriangle className="h-3.5 w-3.5" />
                    {budgetAlertsCount}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        {/* Quick import callout & local data controls */}
        <div className="space-y-2 border-t border-slate-200 p-3">
          <button
            type="button"
            onClick={() => setImportModalOpen(true)}
            className="flex w-full items-center justify-center gap-2 rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-100"
          >
            <Upload className="h-3.5 w-3.5 text-teal-700" />
            Importar Excel / CSV / TXT
          </button>
          <button
            type="button"
            onClick={() => setShowDataTools(true)}
            className="flex w-full items-center justify-center gap-1.5 rounded-lg px-3 py-1.5 text-xs text-slate-500 hover:bg-slate-50 hover:text-slate-800"
          >
            <RotateCcw className="h-3 w-3" />
            Gestionar datos locales
          </button>
        </div>
      </aside>

      {/* Mobile Sidebar Overlay */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-slate-900/40"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="relative z-10 flex w-64 flex-col bg-white shadow-xl">
            <div className="flex h-16 items-center justify-between border-b border-slate-200 px-5">
              <div className="flex items-center gap-2">
                <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-teal-700 text-white">
                  <PiggyBank className="h-4 w-4" />
                </div>
                <span className="text-sm font-bold text-slate-900">Caudal</span>
              </div>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                className="rounded p-1 text-slate-500"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <nav className="flex-1 space-y-1 p-3">
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const active = activeView === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setActiveView(item.id);
                      setMobileMenuOpen(false);
                    }}
                    className={`flex w-full items-center justify-between rounded-lg px-3 py-2.5 text-sm font-medium ${
                      active ? 'bg-teal-50 text-teal-900' : 'text-slate-600'
                    }`}
                  >
                    <span className="flex items-center gap-2.5">
                      <Icon className="h-4 w-4" />
                      {item.label}
                    </span>
                    {item.id === 'budgets' && budgetAlertsCount > 0 && (
                      <span className="num text-xs font-semibold text-rose-700">
                        {budgetAlertsCount}
                      </span>
                    )}
                  </button>
                );
              })}
            </nav>
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Top Bar */}
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-3 border-b border-slate-200 bg-white/95 px-4 backdrop-blur-xs sm:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="rounded-lg p-2 text-slate-600 hover:bg-slate-100 lg:hidden"
              aria-label="Abrir menú"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="hidden items-center gap-2 text-sm text-slate-500 sm:flex">
              <span>Caudal</span>
              <span>/</span>
              <span className="font-semibold text-slate-900">
                {VIEW_TITLES[activeView]}
              </span>
            </div>
          </div>

          {/* Center/Right: Month switcher + Primary Actions */}
          <div className="flex items-center gap-2 sm:gap-3">
            {/* Month Navigator */}
            <div className="flex items-center rounded-lg border border-slate-200 bg-slate-50/70">
              <button
                type="button"
                onClick={() => shiftMonth(-1)}
                className="p-1.5 text-slate-600 hover:text-slate-900"
                title="Mes anterior"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <select
                value={selectedMonth}
                onChange={(e) => setSelectedMonth(e.target.value)}
                aria-label="Seleccionar mes"
                className="bg-transparent px-1 py-1 text-xs font-semibold text-slate-800 focus:outline-none sm:text-sm"
              >
                {!availableMonths.includes(selectedMonth) && (
                  <option value={selectedMonth}>{formatMonthLabel(selectedMonth)}</option>
                )}
                {availableMonths.map((m) => (
                  <option key={m} value={m}>
                    {formatMonthLabel(m)}
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={() => shiftMonth(1)}
                className="p-1.5 text-slate-600 hover:text-slate-900"
                title="Mes siguiente"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>

            <button
              type="button"
              onClick={() => setImportModalOpen(true)}
              className="hidden items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 sm:inline-flex whitespace-nowrap shrink-0"
            >
              <Upload className="h-3.5 w-3.5 text-teal-700" />
              Importar
            </button>

            <button
              type="button"
              onClick={() => {
                setEditingTx(null);
                setTxModalOpen(true);
              }}
              className="inline-flex items-center gap-1.5 rounded-lg bg-teal-700 px-3 py-2 text-xs font-medium text-white hover:bg-teal-800 sm:px-3.5 whitespace-nowrap shrink-0"
            >
              <Plus className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Nuevo movimiento</span>
              <span className="sm:hidden">Añadir</span>
            </button>
          </div>
        </header>

        {/* Main Viewport */}
        <main className="mx-auto w-full max-w-7xl flex-1 p-4 sm:p-6">
          {activeView === 'dashboard' && (
            <DashboardView
              onNavigate={setActiveView}
              onSelectCategory={handleCategorySelect}
              onOpenImport={() => setImportModalOpen(true)}
            />
          )}
          {activeView === 'transactions' && (
            <TransactionsView
              initialCategoryFilter={categoryDrilldown}
              onClearInitialCategory={() => setCategoryDrilldown(undefined)}
              onOpenNewTx={() => {
                setEditingTx(null);
                setTxModalOpen(true);
              }}
              onEditTx={(tx) => {
                setEditingTx(tx);
                setTxModalOpen(true);
              }}
              onOpenImport={() => setImportModalOpen(true)}
              onToast={showToast}
            />
          )}
          {activeView === 'accounts' && <AccountsView onToast={showToast} />}
          {activeView === 'liabilities' && <LiabilitiesView onToast={showToast} />}
          {activeView === 'budgets' && (
            <BudgetsView
              onToast={showToast}
              onSelectCategory={handleCategorySelect}
            />
          )}
          {activeView === 'goals' && <GoalsView onToast={showToast} />}
        </main>
      </div>

      {/* Modals */}
      <ImportModal
        isOpen={importModalOpen}
        onClose={() => setImportModalOpen(false)}
        onSuccessToast={showToast}
      />

      <TransactionModal
        isOpen={txModalOpen}
        onClose={() => {
          setTxModalOpen(false);
          setEditingTx(null);
        }}
        editingTx={editingTx}
        onSaved={showToast}
      />

      {/* Local Data Management Modal */}
      {showDataTools && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-[1px]">
          <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
              <h3 className="text-base font-semibold text-slate-900">
                Gestión de datos locales
              </h3>
              <button
                type="button"
                onClick={() => setShowDataTools(false)}
                className="rounded p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="space-y-4 p-5 text-sm">
              <p className="text-xs text-slate-600">
                Tus datos financieros se guardan de forma privada en el almacenamiento local de tu navegador.
              </p>

              <div className="space-y-2.5">
                <button
                  type="button"
                  onClick={() => {
                    clearAllTransactions();
                    setShowDataTools(false);
                    showToast('Se han vaciado todos los movimientos. Listo para importar.');
                  }}
                  className="flex w-full items-center justify-between rounded-lg border border-slate-200 px-4 py-3 text-left hover:bg-slate-50"
                >
                  <div>
                    <div className="font-medium text-slate-900">Vaciar movimientos</div>
                    <div className="text-xs text-slate-500">
                      Conserva tus cuentas, hipoteca, metas y presupuestos
                    </div>
                  </div>
                  <Trash2 className="h-4 w-4 text-rose-600" />
                </button>

                <button
                  type="button"
                  onClick={() => {
                    resetDemoData();
                    setShowDataTools(false);
                    showToast('Datos iniciales restaurados.');
                  }}
                  className="flex w-full items-center justify-between rounded-lg border border-slate-200 px-4 py-3 text-left hover:bg-slate-50"
                >
                  <div>
                    <div className="font-medium text-slate-900">Restaurar datos iniciales</div>
                    <div className="text-xs text-slate-500">
                      Vuelve al estado de ejemplo por defecto
                    </div>
                  </div>
                  <RotateCcw className="h-4 w-4 text-slate-600" />
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Toast Notification */}
      {toast && (
        <div className="fixed right-5 bottom-5 z-50 flex items-center gap-2.5 rounded-lg border border-slate-200 bg-slate-900 px-4 py-3 text-xs font-medium text-white shadow-lg">
          <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
          <span>{toast}</span>
        </div>
      )}
    </div>
  );
}

export default function App() {
  return (
    <FinanceProvider>
      <AppShell />
    </FinanceProvider>
  );
}
