import React, { useMemo, useState } from 'react';
import {
  AlertOctagon,
  AlertTriangle,
  CheckCircle2,
  Pencil,
  Plus,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { useFinance } from '../store/financeStore';
import { CATEGORY_COLORS, EXPENSE_CATEGORIES, Budget } from '../types/finance';
import { formatCurrency, formatMonthLabel } from '../utils/formatters';

interface BudgetsViewProps {
  onToast: (msg: string) => void;
  onSelectCategory?: (category: string) => void;
}

export const BudgetsView: React.FC<BudgetsViewProps> = ({
  onToast,
  onSelectCategory,
}) => {
  const {
    state,
    selectedMonth,
    getBudgetStatusesForMonth,
    upsertBudget,
    deleteBudget,
  } = useFinance();

  const [showModal, setShowModal] = useState(false);
  const [editing, setEditing] = useState<Budget | null>(null);
  const [category, setCategory] = useState<string>(EXPENSE_CATEGORIES[0]);
  const [monthlyLimit, setMonthlyLimit] = useState<string>('');
  const [alertThresholdPct, setAlertThresholdPct] = useState<string>('80');

  const statuses = useMemo(
    () => getBudgetStatusesForMonth(selectedMonth),
    [getBudgetStatusesForMonth, selectedMonth]
  );

  const summary = useMemo(() => {
    let totalBudgeted = 0;
    let totalSpentInBudgeted = 0;
    let exceededCount = 0;
    let warningCount = 0;

    for (const s of statuses) {
      totalBudgeted += s.budget.monthlyLimit;
      totalSpentInBudgeted += s.spent;
      if (s.status === 'exceeded') exceededCount++;
      else if (s.status === 'warning') warningCount++;
    }

    const totalPct = totalBudgeted > 0 ? (totalSpentInBudgeted / totalBudgeted) * 100 : 0;
    return {
      totalBudgeted,
      totalSpentInBudgeted,
      remaining: totalBudgeted - totalSpentInBudgeted,
      totalPct,
      exceededCount,
      warningCount,
    };
  }, [statuses]);

  // Unbudgeted categories that have expenses in selectedMonth
  const unbudgetedSpending = useMemo(() => {
    const budgetedCats = new Set(state.budgets.filter((b) => b.active).map((b) => b.category));
    const map: Record<string, number> = {};
    for (const tx of state.transactions) {
      if (tx.type === 'expense' && tx.date.startsWith(selectedMonth) && !budgetedCats.has(tx.category)) {
        map[tx.category] = (map[tx.category] || 0) + tx.amount;
      }
    }
    return Object.entries(map)
      .map(([cat, amount]) => ({ category: cat, amount }))
      .sort((a, b) => b.amount - a.amount);
  }, [state.budgets, state.transactions, selectedMonth]);

  const openCreate = (preselectCat?: string, suggestedLimit?: number) => {
    setEditing(null);
    const existingCats = new Set(state.budgets.map((b) => b.category));
    const firstAvailable =
      preselectCat ||
      EXPENSE_CATEGORIES.find((c) => !existingCats.has(c)) ||
      EXPENSE_CATEGORIES[0];
    setCategory(firstAvailable);
    setMonthlyLimit(suggestedLimit ? String(Math.ceil(suggestedLimit / 10) * 10) : '200');
    setAlertThresholdPct('80');
    setShowModal(true);
  };

  const openEdit = (b: Budget) => {
    setEditing(b);
    setCategory(b.category);
    setMonthlyLimit(String(b.monthlyLimit));
    setAlertThresholdPct(String(b.alertThresholdPct));
    setShowModal(true);
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    const limitVal = Number(monthlyLimit.replace(',', '.'));
    const threshVal = Math.min(100, Math.max(50, Number(alertThresholdPct) || 80));
    if (!Number.isFinite(limitVal) || limitVal <= 0) return;

    upsertBudget({
      id: editing?.id,
      category,
      monthlyLimit: Number(limitVal.toFixed(2)),
      alertThresholdPct: threshVal,
      active: true,
    });
    onToast(
      editing
        ? `Presupuesto de ${category} actualizado.`
        : `Presupuesto mensual creado para ${category}.`
    );
    setShowModal(false);
  };

  const handleAutoSuggestFromHistory = () => {
    const monthsByCat: Record<string, Record<string, number>> = {};
    for (const tx of state.transactions) {
      if (tx.type !== 'expense') continue;
      const m = tx.date.slice(0, 7);
      if (!monthsByCat[tx.category]) monthsByCat[tx.category] = {};
      monthsByCat[tx.category][m] = (monthsByCat[tx.category][m] || 0) + tx.amount;
    }

    let updatedCount = 0;
    for (const [cat, monthMap] of Object.entries(monthsByCat)) {
      const vals = Object.values(monthMap);
      if (vals.length === 0) continue;
      const avg = vals.reduce((a, b) => a + b, 0) / vals.length;
      if (avg < 15) continue;
      // Round up to nearest 20 EUR with 5% buffer
      const suggested = Math.max(50, Math.ceil((avg * 1.05) / 20) * 20);
      upsertBudget({
        category: cat,
        monthlyLimit: suggested,
        alertThresholdPct: 80,
        active: true,
      });
      updatedCount++;
    }

    onToast(
      updatedCount > 0
        ? `Se ajustaron ${updatedCount} presupuestos mensuales según tu media histórica.`
        : 'Importa o registra gastos primero para sugerir límites.'
    );
  };

  const alerts = statuses.filter((s) => s.status !== 'ok');

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-slate-900">
            Presupuesto mensual · {formatMonthLabel(selectedMonth)}
          </h1>
          <p className="text-sm text-slate-500">
            Define límites por categoría y recibe alertas automáticas al acercarte o superar tu tope mensual.
          </p>
        </div>
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={handleAutoSuggestFromHistory}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
          >
            <Sparkles className="h-4 w-4 text-teal-700" />
            Calibrar con historial
          </button>
          <button
            type="button"
            onClick={() => openCreate()}
            className="inline-flex items-center gap-2 rounded-lg bg-teal-700 px-3.5 py-2 text-sm font-medium text-white hover:bg-teal-800 whitespace-nowrap shrink-0"
          >
            <Plus className="h-4 w-4" />
            Nuevo presupuesto
          </button>
        </div>
      </div>

      {/* Active Alerts Section */}
      {alerts.length > 0 && (
        <div className="rounded-xl border border-rose-200 bg-rose-50/60 p-4">
          <div className="mb-2.5 flex items-center gap-2 text-sm font-semibold text-rose-900">
            <AlertOctagon className="h-4 w-4 text-rose-700" />
            Alertas de límite en {formatMonthLabel(selectedMonth)} ({alerts.length})
          </div>
          <div className="divide-y divide-rose-200/70">
            {alerts.map((item) => (
              <div
                key={item.budget.id}
                className="flex flex-wrap items-center justify-between gap-2 py-2 text-xs"
              >
                <div className="flex items-center gap-2">
                  {item.status === 'exceeded' ? (
                    <AlertOctagon className="h-3.5 w-3.5 shrink-0 text-rose-700" />
                  ) : (
                    <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-amber-700" />
                  )}
                  <span className="font-semibold text-slate-900">{item.budget.category}</span>
                  <span
                    className={
                      item.status === 'exceeded'
                        ? 'font-medium text-rose-800'
                        : 'font-medium text-amber-800'
                    }
                  >
                    · {item.status === 'exceeded' ? 'Límite superado' : 'Cerca del límite'} (
                    {Math.round(item.percentage)}%)
                  </span>
                </div>
                <div className="num text-slate-800">
                  Gastado <strong>{formatCurrency(item.spent)}</strong> de{' '}
                  {formatCurrency(item.budget.monthlyLimit)}
                  {item.remaining < 0 && (
                    <span className="ml-2 font-semibold text-rose-700">
                      (Exceso: +{formatCurrency(Math.abs(item.remaining))})
                    </span>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Summary KPI strip */}
      <div className="grid grid-cols-1 divide-y divide-slate-200 rounded-xl border border-slate-200 bg-white sm:grid-cols-4 sm:divide-x sm:divide-y-0">
        <div className="p-4">
          <div className="text-xs font-medium text-slate-500">Presupuestado total</div>
          <div className="num mt-1 text-xl font-semibold text-slate-900">
            {formatCurrency(summary.totalBudgeted)}
          </div>
        </div>
        <div className="p-4">
          <div className="text-xs font-medium text-slate-500">Consumido en categorías</div>
          <div className="num mt-1 text-xl font-semibold text-slate-900">
            {formatCurrency(summary.totalSpentInBudgeted)}
            <span className="ml-1.5 font-sans text-xs font-medium text-slate-500">
              ({Math.round(summary.totalPct)}%)
            </span>
          </div>
        </div>
        <div className="p-4">
          <div className="text-xs font-medium text-slate-500">Margen disponible</div>
          <div
            className={`num mt-1 text-xl font-semibold ${
              summary.remaining < 0 ? 'text-rose-700' : 'text-emerald-700'
            }`}
          >
            {formatCurrency(summary.remaining)}
          </div>
        </div>
        <div className="p-4">
          <div className="text-xs font-medium text-slate-500">Estado de alertas</div>
          <div className="mt-1 flex items-center gap-3 text-xs font-medium">
            <span className="text-rose-700">
              {summary.exceededCount} superados
            </span>
            <span className="text-slate-300">·</span>
            <span className="text-amber-700">
              {summary.warningCount} en aviso
            </span>
          </div>
        </div>
      </div>

      {/* Budget table */}
      <div className="rounded-xl border border-slate-200 bg-white">
        <div className="border-b border-slate-200 px-5 py-3.5">
          <h2 className="text-sm font-semibold text-slate-900">
            Seguimiento por categoría ({statuses.length})
          </h2>
        </div>

        {statuses.length === 0 ? (
          <div className="px-5 py-10 text-center">
            <p className="text-sm font-medium text-slate-800">
              Aún no has configurado presupuestos mensuales.
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Crea un límite por categoría o pulsa &quot;Calibrar con historial&quot; para generarlos automáticamente.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {statuses.map(({ budget, spent, remaining, percentage, status }) => {
              const barWidth = Math.min(100, percentage);
              const barColor =
                status === 'exceeded'
                  ? '#BE123C'
                  : status === 'warning'
                  ? '#D97706'
                  : CATEGORY_COLORS[budget.category] || '#0F766E';

              return (
                <div
                  key={budget.id}
                  className="px-5 py-4 transition hover:bg-slate-50/60"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5">
                      <span
                        className="h-2.5 w-2.5 shrink-0 rounded-xs"
                        style={{
                          backgroundColor: CATEGORY_COLORS[budget.category] || '#0F766E',
                        }}
                      />
                      <button
                        type="button"
                        onClick={() => onSelectCategory?.(budget.category)}
                        className="text-sm font-semibold text-slate-900 hover:text-teal-700 hover:underline"
                      >
                        {budget.category}
                      </button>
                      <span className="text-xs text-slate-400">
                        · Alerta al {budget.alertThresholdPct}%
                      </span>
                    </div>

                    <div className="flex items-center gap-4">
                      {/* Explicit icon + text status (never color alone) */}
                      <span
                        className={`inline-flex items-center gap-1 text-xs font-semibold ${
                          status === 'exceeded'
                            ? 'text-rose-700'
                            : status === 'warning'
                            ? 'text-amber-700'
                            : 'text-emerald-700'
                        }`}
                      >
                        {status === 'exceeded' ? (
                          <>
                            <AlertOctagon className="h-3.5 w-3.5" />
                            Límite superado
                          </>
                        ) : status === 'warning' ? (
                          <>
                            <AlertTriangle className="h-3.5 w-3.5" />
                            Cerca del límite
                          </>
                        ) : (
                          <>
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            En rango
                          </>
                        )}
                      </span>

                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => openEdit(budget)}
                          className="rounded p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                          title="Editar límite"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            deleteBudget(budget.id);
                            onToast(`Presupuesto de ${budget.category} eliminado.`);
                          }}
                          className="rounded p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-700"
                          title="Eliminar"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>

                  {/* Progress bar with threshold tick */}
                  <div className="relative mt-2.5 h-2 w-full overflow-hidden rounded-full bg-slate-100">
                    <div
                      className="h-full rounded-full transition-all"
                      style={{ width: `${barWidth}%`, backgroundColor: barColor }}
                    />
                    <div
                      className="absolute top-0 bottom-0 w-0.5 bg-slate-400/70"
                      style={{ left: `${budget.alertThresholdPct}%` }}
                      title={`Umbral de aviso: ${budget.alertThresholdPct}%`}
                    />
                  </div>

                  <div className="mt-2 flex flex-wrap items-center justify-between text-xs">
                    <span className="num text-slate-700">
                      <strong className="font-semibold text-slate-900">
                        {formatCurrency(spent)}
                      </strong>{' '}
                      de {formatCurrency(budget.monthlyLimit)} ({Math.round(percentage)}%)
                    </span>
                    <span
                      className={`num font-medium ${
                        remaining < 0 ? 'text-rose-700' : 'text-slate-600'
                      }`}
                    >
                      {remaining < 0
                        ? `Excedido en ${formatCurrency(Math.abs(remaining))}`
                        : `Quedan ${formatCurrency(remaining)}`}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Unbudgeted categories in current month */}
      {unbudgetedSpending.length > 0 && (
        <div className="rounded-xl border border-slate-200 bg-white">
          <div className="border-b border-slate-200 px-5 py-3.5">
            <h2 className="text-sm font-semibold text-slate-900">
              Categorías con gasto sin presupuesto asignado este mes
            </h2>
          </div>
          <div className="divide-y divide-slate-100">
            {unbudgetedSpending.map((u) => (
              <div
                key={u.category}
                className="flex items-center justify-between px-5 py-3 text-sm"
              >
                <div>
                  <span className="font-medium text-slate-800">{u.category}</span>
                  <span className="num ml-3 text-xs text-slate-500">
                    Gasto actual: {formatCurrency(u.amount)}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => openCreate(u.category, u.amount * 1.1)}
                  className="text-xs font-semibold text-teal-700 hover:text-teal-800"
                >
                  + Fijar límite
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Modal */}
      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-[1px]">
          <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
              <h3 className="text-base font-semibold text-slate-900">
                {editing ? 'Editar presupuesto mensual' : 'Nuevo presupuesto mensual'}
              </h3>
              <button
                type="button"
                onClick={() => setShowModal(false)}
                className="rounded p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={handleSave} className="space-y-4 p-5">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Categoría de gasto
                </label>
                <select
                  value={category}
                  disabled={Boolean(editing)}
                  onChange={(e) => setCategory(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm disabled:bg-slate-100"
                >
                  {EXPENSE_CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Límite mensual (EUR)
                </label>
                <input
                  type="text"
                  inputMode="decimal"
                  required
                  value={monthlyLimit}
                  onChange={(e) => setMonthlyLimit(e.target.value)}
                  className="num w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-semibold"
                />
              </div>

              <div>
                <label className="mb-1 flex justify-between text-xs font-medium text-slate-700">
                  <span>Umbral de aviso preventivo</span>
                  <span className="num font-semibold text-teal-700">{alertThresholdPct}%</span>
                </label>
                <input
                  type="range"
                  min={50}
                  max={95}
                  step={5}
                  value={alertThresholdPct}
                  onChange={(e) => setAlertThresholdPct(e.target.value)}
                  className="w-full accent-teal-700"
                />
                <p className="mt-1 text-xs text-slate-500">
                  Recibirás un aviso preventivo al alcanzar el {alertThresholdPct}% y alerta crítica al superar el 100%.
                </p>
              </div>

              <div className="flex justify-end gap-2 border-t border-slate-100 pt-4">
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="rounded-lg bg-teal-700 px-4 py-2 text-sm font-medium text-white hover:bg-teal-800"
                >
                  Guardar presupuesto
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
