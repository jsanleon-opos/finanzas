import React, { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, X } from 'lucide-react';
import { useFinance } from '../store/financeStore';
import {
  EXPENSE_CATEGORIES,
  INCOME_CATEGORIES,
  TRANSFER_CATEGORIES,
  Transaction,
  TransactionType,
} from '../types/finance';
import { formatCurrency, getTodayISO } from '../utils/formatters';

interface TransactionModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialType?: TransactionType;
  editingTx?: Transaction | null;
  onSaved?: (msg: string) => void;
}

export const TransactionModal: React.FC<TransactionModalProps> = ({
  isOpen,
  onClose,
  initialType = 'expense',
  editingTx = null,
  onSaved,
}) => {
  const {
    state,
    addTransaction,
    updateTransaction,
    createTransfer,
    getBudgetStatusesForMonth,
  } = useFinance();

  const [type, setType] = useState<TransactionType>(initialType);
  const [date, setDate] = useState<string>(getTodayISO());
  const [amount, setAmount] = useState<string>('');
  const [concept, setConcept] = useState<string>('');
  const [category, setCategory] = useState<string>(EXPENSE_CATEGORIES[0]);
  const [subcategory, setSubcategory] = useState<string>('');
  const [accountId, setAccountId] = useState<string>(state.accounts[0]?.id || '');
  const [toAccountId, setToAccountId] = useState<string>(
    state.accounts[1]?.id || state.accounts[0]?.id || ''
  );
  const [notes, setNotes] = useState<string>('');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setError(null);
    if (editingTx) {
      setType(editingTx.type);
      setDate(editingTx.date);
      setAmount(String(editingTx.amount));
      setConcept(editingTx.concept);
      setCategory(editingTx.category);
      setSubcategory(editingTx.subcategory || '');
      setAccountId(editingTx.accountId);
      setToAccountId(
        editingTx.toAccountId ||
          state.accounts.find((a) => a.id !== editingTx.accountId)?.id ||
          ''
      );
      setNotes(editingTx.notes || '');
    } else {
      setType(initialType);
      setDate(getTodayISO());
      setAmount('');
      setConcept('');
      setSubcategory('');
      setNotes('');
      setAccountId(state.accounts[0]?.id || '');
      setToAccountId(state.accounts[1]?.id || state.accounts[0]?.id || '');
      if (initialType === 'income') setCategory(INCOME_CATEGORIES[0]);
      else if (initialType === 'transfer') setCategory(TRANSFER_CATEGORIES[0]);
      else setCategory(EXPENSE_CATEGORIES[0]);
    }
  }, [isOpen, editingTx, initialType, state.accounts]);

  const categoriesForType = useMemo(() => {
    if (type === 'income') return INCOME_CATEGORIES;
    if (type === 'transfer') return TRANSFER_CATEGORIES;
    return EXPENSE_CATEGORIES;
  }, [type]);

  // Live budget impact warning when registering an expense
  const budgetWarning = useMemo(() => {
    if (type !== 'expense' || !date || !category) return null;
    const numericAmt = Number(amount.replace(',', '.'));
    if (!Number.isFinite(numericAmt) || numericAmt <= 0) return null;

    const statuses = getBudgetStatusesForMonth(date.slice(0, 7));
    const match = statuses.find((s) => s.budget.category === category);
    if (!match) return null;

    const prevSpent =
      editingTx && editingTx.type === 'expense' && editingTx.category === category
        ? match.spent - editingTx.amount
        : match.spent;
    const projectedSpent = prevSpent + numericAmt;
    const projectedPct = (projectedSpent / match.budget.monthlyLimit) * 100;

    if (projectedPct > 100) {
      return {
        level: 'exceeded' as const,
        message: `Este gasto superará el presupuesto mensual de ${category} (${formatCurrency(
          projectedSpent
        )} de ${formatCurrency(match.budget.monthlyLimit)} · ${Math.round(projectedPct)}%).`,
      };
    }
    if (projectedPct >= match.budget.alertThresholdPct) {
      return {
        level: 'warning' as const,
        message: `Alcanzarás el ${Math.round(
          projectedPct
        )}% del presupuesto mensual de ${category} (${formatCurrency(
          projectedSpent
        )} de ${formatCurrency(match.budget.monthlyLimit)}).`,
      };
    }
    return null;
  }, [type, date, category, amount, editingTx, getBudgetStatusesForMonth]);

  if (!isOpen) return null;

  const handleTypeSwitch = (nextType: TransactionType) => {
    setType(nextType);
    if (nextType === 'income') setCategory(INCOME_CATEGORIES[0]);
    else if (nextType === 'transfer') setCategory(TRANSFER_CATEGORIES[0]);
    else setCategory(EXPENSE_CATEGORIES[0]);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const parsedAmount = Number(amount.replace(',', '.'));
    if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) {
      setError('Introduce un importe válido mayor que 0.');
      return;
    }
    if (!concept.trim()) {
      setError('Introduce un concepto descriptivo.');
      return;
    }
    if (!accountId) {
      setError('Selecciona una cuenta.');
      return;
    }
    if (type === 'transfer') {
      if (!toAccountId || toAccountId === accountId) {
        setError('Selecciona una cuenta de destino diferente a la cuenta de origen.');
        return;
      }
    }

    if (editingTx) {
      updateTransaction(editingTx.id, {
        date,
        concept: concept.trim(),
        amount: Number(parsedAmount.toFixed(2)),
        type,
        category,
        subcategory: subcategory.trim() || undefined,
        accountId,
        toAccountId: type === 'transfer' ? toAccountId : undefined,
        notes: notes.trim() || undefined,
      });
      onSaved?.('Movimiento actualizado correctamente.');
    } else if (type === 'transfer') {
      createTransfer({
        fromAccountId: accountId,
        toAccountId,
        amount: Number(parsedAmount.toFixed(2)),
        date,
        concept: concept.trim(),
        category,
      });
      onSaved?.('Transferencia entre cuentas registrada.');
    } else {
      addTransaction({
        date,
        concept: concept.trim(),
        amount: Number(parsedAmount.toFixed(2)),
        type,
        category,
        subcategory: subcategory.trim() || undefined,
        accountId,
        notes: notes.trim() || undefined,
      });
      onSaved?.(type === 'income' ? 'Ingreso registrado.' : 'Gasto registrado.');
    }

    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-[1px]">
      <div className="w-full max-w-lg overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl">
        <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
          <h2 className="text-base font-semibold text-slate-900">
            {editingTx ? 'Editar movimiento' : 'Registrar movimiento'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 px-6 py-5">
          {/* Segmented type switcher */}
          <div className="grid grid-cols-3 rounded-lg border border-slate-200 bg-slate-100 p-1 text-sm">
            {(
              [
                { id: 'expense', label: 'Gasto' },
                { id: 'income', label: 'Ingreso' },
                { id: 'transfer', label: 'Transferencia' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => handleTypeSwitch(opt.id)}
                className={`rounded-md py-1.5 font-medium transition ${
                  type === opt.id
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          {error && (
            <div className="rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-800">
              {error}
            </div>
          )}

          <div className="grid grid-cols-2 gap-3.5">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">
                Importe (EUR)
              </label>
              <input
                type="text"
                inputMode="decimal"
                placeholder="0,00"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                required
                className="num w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-semibold text-slate-900 focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/15"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">
                Fecha
              </label>
              <input
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                required
                className="num w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/15"
              />
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">
              Concepto
            </label>
            <input
              type="text"
              placeholder={
                type === 'transfer'
                  ? 'Ej. Recarga tarjeta prepago o traspaso mensual'
                  : type === 'income'
                  ? 'Ej. Nómina mensual, Bizum...'
                  : 'Ej. Mercadona, Recibo luz, Hipoteca...'
              }
              value={concept}
              onChange={(e) => setConcept(e.target.value)}
              required
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/15"
            />
          </div>

          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">
                {type === 'transfer' ? 'Cuenta de origen' : 'Cuenta o tarjeta'}
              </label>
              <select
                value={accountId}
                onChange={(e) => setAccountId(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-teal-600 focus:outline-none"
              >
                {state.accounts.map((acc) => (
                  <option key={acc.id} value={acc.id}>
                    {acc.name}
                  </option>
                ))}
              </select>
            </div>

            {type === 'transfer' ? (
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Cuenta de destino
                </label>
                <select
                  value={toAccountId}
                  onChange={(e) => setToAccountId(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-teal-600 focus:outline-none"
                >
                  {state.accounts.map((acc) => (
                    <option key={acc.id} value={acc.id}>
                      {acc.name}
                    </option>
                  ))}
                </select>
              </div>
            ) : (
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Categoría
                </label>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-teal-600 focus:outline-none"
                >
                  {categoriesForType.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>

          {type !== 'transfer' && (
            <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Subcategoría (opcional)
                </label>
                <input
                  type="text"
                  placeholder="Ej. Mercadona, Luz, Cuota coche"
                  value={subcategory}
                  onChange={(e) => setSubcategory(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-teal-600 focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Notas (opcional)
                </label>
                <input
                  type="text"
                  placeholder="Detalle adicional"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-teal-600 focus:outline-none"
                />
              </div>
            </div>
          )}

          {/* Real-time budget alert preview */}
          {budgetWarning && (
            <div
              className={`flex items-start gap-2.5 rounded-lg border px-3.5 py-2.5 text-xs ${
                budgetWarning.level === 'exceeded'
                  ? 'border-rose-200 bg-rose-50 text-rose-900'
                  : 'border-amber-200 bg-amber-50 text-amber-900'
              }`}
            >
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{budgetWarning.message}</span>
            </div>
          )}

          <div className="flex items-center justify-end gap-2.5 border-t border-slate-100 pt-4">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="rounded-lg bg-teal-700 px-4 py-2 text-sm font-medium text-white hover:bg-teal-800"
            >
              {editingTx ? 'Guardar cambios' : 'Confirmar'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
