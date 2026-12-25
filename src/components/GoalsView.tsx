import React, { useMemo, useState } from 'react';
import {
  Calendar,
  CheckCircle2,
  Pencil,
  PiggyBank,
  Plus,
  Target,
  Trash2,
  X,
} from 'lucide-react';
import { useFinance } from '../store/financeStore';
import { SavingsGoal } from '../types/finance';
import { formatCurrency, formatDateES, getTodayISO } from '../utils/formatters';

interface GoalsViewProps {
  onToast: (msg: string) => void;
}

export const GoalsView: React.FC<GoalsViewProps> = ({ onToast }) => {
  const {
    state,
    accountBalances,
    addSavingsGoal,
    updateSavingsGoal,
    deleteSavingsGoal,
    contributeToGoal,
  } = useFinance();

  const [showGoalModal, setShowGoalModal] = useState(false);
  const [editing, setEditing] = useState<SavingsGoal | null>(null);

  const [name, setName] = useState('');
  const [targetAmount, setTargetAmount] = useState('');
  const [currentAmount, setCurrentAmount] = useState('0');
  const [deadline, setDeadline] = useState('');
  const [linkedAccountId, setLinkedAccountId] = useState(
    state.accounts.find((a) => a.type === 'savings')?.id || state.accounts[0]?.id || ''
  );
  const [notes, setNotes] = useState('');

  // Contribution modal state
  const [contribGoal, setContribGoal] = useState<SavingsGoal | null>(null);
  const [contribAccountId, setContribAccountId] = useState(state.accounts[0]?.id || '');
  const [contribAmount, setContribAmount] = useState('');
  const [contribDate, setContribDate] = useState(getTodayISO());

  const totals = useMemo(() => {
    let saved = 0;
    let target = 0;
    let completed = 0;
    for (const g of state.savingsGoals) {
      saved += g.currentAmount;
      target += g.targetAmount;
      if (g.currentAmount >= g.targetAmount && g.targetAmount > 0) completed++;
    }
    const pct = target > 0 ? Math.min(100, (saved / target) * 100) : 0;
    return { saved, target, remaining: Math.max(0, target - saved), pct, completed };
  }, [state.savingsGoals]);

  const openCreate = () => {
    setEditing(null);
    setName('');
    setTargetAmount('');
    setCurrentAmount('0');
    setDeadline('');
    setLinkedAccountId(
      state.accounts.find((a) => a.type === 'savings')?.id || state.accounts[0]?.id || ''
    );
    setNotes('');
    setShowGoalModal(true);
  };

  const openEdit = (g: SavingsGoal) => {
    setEditing(g);
    setName(g.name);
    setTargetAmount(String(g.targetAmount));
    setCurrentAmount(String(g.currentAmount));
    setDeadline(g.deadline || '');
    setLinkedAccountId(g.linkedAccountId || state.accounts[0]?.id || '');
    setNotes(g.notes || '');
    setShowGoalModal(true);
  };

  const handleSaveGoal = (e: React.FormEvent) => {
    e.preventDefault();
    const target = Number(targetAmount.replace(',', '.'));
    const current = Number(currentAmount.replace(',', '.')) || 0;
    if (!name.trim() || !Number.isFinite(target) || target <= 0) return;

    const payload = {
      name: name.trim(),
      targetAmount: Number(target.toFixed(2)),
      currentAmount: Number(current.toFixed(2)),
      deadline: deadline || undefined,
      linkedAccountId: linkedAccountId || undefined,
      matchKeyword: name.trim().toLowerCase(),
      notes: notes.trim() || undefined,
    };

    if (editing) {
      updateSavingsGoal(editing.id, payload);
      onToast(`Meta "${name.trim()}" actualizada.`);
    } else {
      addSavingsGoal(payload);
      onToast(`Meta de ahorro "${name.trim()}" creada.`);
    }
    setShowGoalModal(false);
  };

  const handleContributionSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!contribGoal) return;
    const amt = Number(contribAmount.replace(',', '.'));
    if (!Number.isFinite(amt) || amt <= 0) return;

    contributeToGoal({
      goalId: contribGoal.id,
      fromAccountId: contribAccountId,
      amount: Number(amt.toFixed(2)),
      date: contribDate,
    });
    onToast(`Aportación de ${formatCurrency(amt)} añadida a "${contribGoal.name}".`);
    setContribGoal(null);
    setContribAmount('');
  };

  const computeMonthlyRequired = (g: SavingsGoal): number | null => {
    if (!g.deadline) return null;
    const rem = Math.max(0, g.targetAmount - g.currentAmount);
    if (rem <= 0) return 0;
    const now = new Date();
    const end = new Date(g.deadline);
    const months =
      (end.getFullYear() - now.getFullYear()) * 12 + (end.getMonth() - now.getMonth());
    if (months <= 0) return rem;
    return rem / months;
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-slate-900">Metas de ahorro y huchas</h1>
          <p className="text-sm text-slate-500">
            Organiza tus objetivos de ahorro, realiza aportaciones desde tus cuentas y sincroniza los traspasos de hucha importados.
          </p>
        </div>
        <button
          type="button"
          onClick={openCreate}
          className="inline-flex items-center gap-2 rounded-lg bg-teal-700 px-3.5 py-2 text-sm font-medium text-white hover:bg-teal-800 whitespace-nowrap shrink-0"
        >
          <Plus className="h-4 w-4" />
          Nueva meta de ahorro
        </button>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-1 divide-y divide-slate-200 rounded-xl border border-slate-200 bg-white sm:grid-cols-4 sm:divide-x sm:divide-y-0">
        <div className="p-4">
          <div className="text-xs font-medium text-slate-500">Total ahorrado en metas</div>
          <div className="num mt-1 text-xl font-semibold text-emerald-700">
            {formatCurrency(totals.saved)}
          </div>
        </div>
        <div className="p-4">
          <div className="text-xs font-medium text-slate-500">Objetivo combinado</div>
          <div className="num mt-1 text-xl font-semibold text-slate-900">
            {formatCurrency(totals.target)}
          </div>
        </div>
        <div className="p-4">
          <div className="text-xs font-medium text-slate-500">Pendiente por ahorrar</div>
          <div className="num mt-1 text-xl font-semibold text-slate-900">
            {formatCurrency(totals.remaining)}
          </div>
        </div>
        <div className="p-4">
          <div className="text-xs font-medium text-slate-500">Progreso global</div>
          <div className="num mt-1 text-xl font-semibold text-teal-700">
            {totals.pct.toFixed(1)}%
            <span className="ml-1.5 font-sans text-xs font-normal text-slate-500">
              ({totals.completed}/{state.savingsGoals.length} logradas)
            </span>
          </div>
        </div>
      </div>

      {/* Goals Grid */}
      {state.savingsGoals.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white p-10 text-center">
          <p className="text-sm font-medium text-slate-800">
            No tienes metas de ahorro creadas todavía.
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Crea tu primera meta (Fondo de emergencia, Vacaciones, Entrada vivienda...) y registra aportaciones.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {state.savingsGoals.map((goal) => {
            const pct =
              goal.targetAmount > 0
                ? Math.min(100, (goal.currentAmount / goal.targetAmount) * 100)
                : 0;
            const remaining = Math.max(0, goal.targetAmount - goal.currentAmount);
            const isCompleted = goal.currentAmount >= goal.targetAmount;
            const monthlyReq = computeMonthlyRequired(goal);

            return (
              <div
                key={goal.id}
                className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-5"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-3">
                      <div
                        className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${
                          isCompleted
                            ? 'bg-emerald-100 text-emerald-800'
                            : 'bg-teal-50 text-teal-700'
                        }`}
                      >
                        {isCompleted ? (
                          <CheckCircle2 className="h-4 w-4" />
                        ) : (
                          <Target className="h-4 w-4" />
                        )}
                      </div>
                      <div>
                        <h3 className="text-sm font-semibold text-slate-900">{goal.name}</h3>
                        <p className="text-xs text-slate-500">
                          {isCompleted
                            ? 'Objetivo completado'
                            : goal.deadline
                            ? `Fecha límite: ${formatDateES(goal.deadline)}`
                            : 'Sin fecha límite'}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => openEdit(goal)}
                        className="rounded p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                        title="Editar meta"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          deleteSavingsGoal(goal.id);
                          onToast(`Meta "${goal.name}" eliminada.`);
                        }}
                        className="rounded p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-700"
                        title="Eliminar meta"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>

                  <div className="mt-5 flex items-baseline justify-between">
                    <span className="num text-2xl font-semibold text-slate-900">
                      {formatCurrency(goal.currentAmount)}
                    </span>
                    <span className="num text-xs text-slate-500">
                      de {formatCurrency(goal.targetAmount)}
                    </span>
                  </div>

                  <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-slate-100">
                    <div
                      className={`h-full rounded-full transition-all ${
                        isCompleted ? 'bg-emerald-600' : 'bg-teal-700'
                      }`}
                      style={{ width: `${pct}%` }}
                    />
                  </div>

                  <div className="mt-2 flex items-center justify-between text-xs text-slate-600">
                    <span className="num font-medium">{pct.toFixed(1)}% completado</span>
                    <span className="num">
                      {remaining > 0 ? `Faltan ${formatCurrency(remaining)}` : 'Meta alcanzada'}
                    </span>
                  </div>

                  {monthlyReq !== null && monthlyReq > 0 && (
                    <div className="mt-3 flex items-center gap-1.5 text-xs text-slate-500">
                      <Calendar className="h-3.5 w-3.5 text-slate-400" />
                      <span>
                        Ahorro sugerido:{' '}
                        <strong className="num font-medium text-slate-800">
                          {formatCurrency(monthlyReq)}/mes
                        </strong>
                      </span>
                    </div>
                  )}

                  {goal.notes && (
                    <p className="mt-2.5 text-xs text-slate-500">{goal.notes}</p>
                  )}
                </div>

                <div className="mt-5 border-t border-slate-100 pt-3">
                  <button
                    type="button"
                    onClick={() => {
                      setContribGoal(goal);
                      setContribAccountId(state.accounts[0]?.id || '');
                      setContribAmount('');
                      setContribDate(getTodayISO());
                    }}
                    className="flex w-full items-center justify-center gap-2 rounded-lg border border-teal-700 bg-teal-50/60 px-3 py-2 text-xs font-semibold text-teal-800 hover:bg-teal-100/70"
                  >
                    <PiggyBank className="h-3.5 w-3.5" />
                    Aportar a esta meta
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Create / Edit Goal Modal */}
      {showGoalModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-[1px]">
          <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
              <h3 className="text-base font-semibold text-slate-900">
                {editing ? 'Editar meta de ahorro' : 'Nueva meta de ahorro'}
              </h3>
              <button
                type="button"
                onClick={() => setShowGoalModal(false)}
                className="rounded p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={handleSaveGoal} className="space-y-4 p-5">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Nombre del objetivo
                </label>
                <input
                  type="text"
                  required
                  placeholder="Ej. Fondo de emergencia, Vacaciones..."
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    Objetivo (EUR)
                  </label>
                  <input
                    type="text"
                    inputMode="decimal"
                    required
                    placeholder="2000"
                    value={targetAmount}
                    onChange={(e) => setTargetAmount(e.target.value)}
                    className="num w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    Ahorrado actual (EUR)
                  </label>
                  <input
                    type="text"
                    inputMode="decimal"
                    value={currentAmount}
                    onChange={(e) => setCurrentAmount(e.target.value)}
                    className="num w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    Fecha objetivo (opcional)
                  </label>
                  <input
                    type="date"
                    value={deadline}
                    onChange={(e) => setDeadline(e.target.value)}
                    className="num w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    Cuenta destino
                  </label>
                  <select
                    value={linkedAccountId}
                    onChange={(e) => setLinkedAccountId(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                  >
                    {state.accounts.map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Notas (opcional)
                </label>
                <input
                  type="text"
                  placeholder="Detalles del objetivo"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>

              <div className="flex justify-end gap-2 border-t border-slate-100 pt-4">
                <button
                  type="button"
                  onClick={() => setShowGoalModal(false)}
                  className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="rounded-lg bg-teal-700 px-4 py-2 text-sm font-medium text-white hover:bg-teal-800"
                >
                  {editing ? 'Guardar cambios' : 'Crear meta'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Contribution Modal */}
      {contribGoal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-[1px]">
          <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
              <h3 className="text-base font-semibold text-slate-900">
                Aportar a «{contribGoal.name}»
              </h3>
              <button
                type="button"
                onClick={() => setContribGoal(null)}
                className="rounded p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={handleContributionSubmit} className="space-y-4 p-5">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Cuenta desde la que aportas
                </label>
                <select
                  value={contribAccountId}
                  onChange={(e) => setContribAccountId(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                >
                  {state.accounts.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.name} ({formatCurrency(accountBalances[a.id] || 0)})
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    Importe a aportar (EUR)
                  </label>
                  <input
                    type="text"
                    inputMode="decimal"
                    required
                    placeholder="100,00"
                    value={contribAmount}
                    onChange={(e) => setContribAmount(e.target.value)}
                    className="num w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-semibold"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">Fecha</label>
                  <input
                    type="date"
                    required
                    value={contribDate}
                    onChange={(e) => setContribDate(e.target.value)}
                    className="num w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
              </div>
              <div className="flex justify-end gap-2 border-t border-slate-100 pt-4">
                <button
                  type="button"
                  onClick={() => setContribGoal(null)}
                  className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="rounded-lg bg-teal-700 px-4 py-2 text-sm font-medium text-white hover:bg-teal-800"
                >
                  Confirmar aportación
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
