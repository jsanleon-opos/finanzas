import React, { useMemo, useState } from 'react';
import {
  ArrowRightLeft,
  Banknote,
  CreditCard,
  Landmark,
  Pencil,
  PiggyBank,
  Plus,
  Trash2,
  Wallet,
  X,
} from 'lucide-react';
import { useFinance } from '../store/financeStore';
import {
  ACCOUNT_TYPE_LABELS,
  Account,
  AccountType,
} from '../types/finance';
import { formatCurrency, formatDateES, getTodayISO } from '../utils/formatters';

interface AccountsViewProps {
  onToast: (msg: string) => void;
}

const ACCOUNT_COLORS = [
  '#0F766E',
  '#1E3A8A',
  '#4F46E5',
  '#334155',
  '#059669',
  '#B45309',
  '#BE123C',
];

function AccountIcon({ type }: { type: AccountType }) {
  switch (type) {
    case 'checking':
      return <Landmark className="h-4 w-4" />;
    case 'savings':
      return <PiggyBank className="h-4 w-4" />;
    case 'credit_card':
    case 'debit_card':
    case 'prepaid_card':
      return <CreditCard className="h-4 w-4" />;
    case 'cash':
      return <Banknote className="h-4 w-4" />;
    default:
      return <Wallet className="h-4 w-4" />;
  }
}

export const AccountsView: React.FC<AccountsViewProps> = ({ onToast }) => {
  const {
    state,
    accountBalances,
    selectedMonth,
    addAccount,
    updateAccount,
    deleteAccount,
    createTransfer,
  } = useFinance();

  const [showAccountModal, setShowAccountModal] = useState(false);
  const [editingAccount, setEditingAccount] = useState<Account | null>(null);
  const [showTransferModal, setShowTransferModal] = useState(false);

  // Account form state
  const [accName, setAccName] = useState('');
  const [accType, setAccType] = useState<AccountType>('checking');
  const [accInstitution, setAccInstitution] = useState('');
  const [accLast4, setAccLast4] = useState('');
  const [accInitialBalance, setAccInitialBalance] = useState('0');
  const [accCreditLimit, setAccCreditLimit] = useState('');
  const [accColor, setAccColor] = useState(ACCOUNT_COLORS[0]);

  // Transfer form state
  const [trFrom, setTrFrom] = useState(state.accounts[0]?.id || '');
  const [trTo, setTrTo] = useState(state.accounts[1]?.id || state.accounts[0]?.id || '');
  const [trAmount, setTrAmount] = useState('');
  const [trDate, setTrDate] = useState(getTodayISO());
  const [trConcept, setTrConcept] = useState('');
  const [trError, setTrError] = useState<string | null>(null);

  const monthlyFlowsByAccount = useMemo(() => {
    const flows: Record<string, { inflow: number; outflow: number; count: number }> = {};
    for (const acc of state.accounts) {
      flows[acc.id] = { inflow: 0, outflow: 0, count: 0 };
    }
    for (const tx of state.transactions) {
      if (!tx.date.startsWith(selectedMonth)) continue;
      if (tx.type === 'income' && flows[tx.accountId]) {
        flows[tx.accountId].inflow += tx.amount;
        flows[tx.accountId].count++;
      } else if (tx.type === 'expense' && flows[tx.accountId]) {
        flows[tx.accountId].outflow += tx.amount;
        flows[tx.accountId].count++;
      } else if (tx.type === 'transfer') {
        if (flows[tx.accountId]) {
          flows[tx.accountId].outflow += tx.amount;
          flows[tx.accountId].count++;
        }
        if (tx.toAccountId && flows[tx.toAccountId]) {
          flows[tx.toAccountId].inflow += tx.amount;
          flows[tx.toAccountId].count++;
        }
      }
    }
    return flows;
  }, [state.accounts, state.transactions, selectedMonth]);

  const recentTransfers = useMemo(
    () => state.transactions.filter((t) => t.type === 'transfer').slice(0, 8),
    [state.transactions]
  );

  const totals = useMemo(() => {
    let liquid = 0;
    let savings = 0;
    let creditUsed = 0;
    for (const acc of state.accounts) {
      const bal = accountBalances[acc.id] || 0;
      if (acc.type === 'credit_card') {
        creditUsed += bal < 0 ? Math.abs(bal) : 0;
      } else if (acc.type === 'savings') {
        savings += bal;
      } else {
        liquid += bal;
      }
    }
    return { liquid, savings, creditUsed, net: liquid + savings - creditUsed };
  }, [state.accounts, accountBalances]);

  const openCreateModal = () => {
    setEditingAccount(null);
    setAccName('');
    setAccType('checking');
    setAccInstitution('');
    setAccLast4('');
    setAccInitialBalance('0');
    setAccCreditLimit('');
    setAccColor(ACCOUNT_COLORS[0]);
    setShowAccountModal(true);
  };

  const openEditModal = (acc: Account) => {
    setEditingAccount(acc);
    setAccName(acc.name);
    setAccType(acc.type);
    setAccInstitution(acc.institution);
    setAccLast4(acc.last4 || '');
    setAccInitialBalance(String(acc.initialBalance));
    setAccCreditLimit(acc.creditLimit ? String(acc.creditLimit) : '');
    setAccColor(acc.color);
    setShowAccountModal(true);
  };

  const handleSaveAccount = (e: React.FormEvent) => {
    e.preventDefault();
    if (!accName.trim()) return;
    const initBal = Number(accInitialBalance.replace(',', '.')) || 0;
    const creditLim = accCreditLimit ? Number(accCreditLimit.replace(',', '.')) : undefined;

    if (editingAccount) {
      updateAccount(editingAccount.id, {
        name: accName.trim(),
        type: accType,
        institution: accInstitution.trim() || 'Entidad personal',
        last4: accLast4.trim().slice(-4) || undefined,
        initialBalance: initBal,
        creditLimit: accType === 'credit_card' ? creditLim : undefined,
        color: accColor,
      });
      onToast('Cuenta actualizada.');
    } else {
      addAccount({
        name: accName.trim(),
        type: accType,
        institution: accInstitution.trim() || 'Entidad personal',
        last4: accLast4.trim().slice(-4) || undefined,
        initialBalance: initBal,
        creditLimit: accType === 'credit_card' ? creditLim : undefined,
        color: accColor,
      });
      onToast('Nueva cuenta añadida.');
    }
    setShowAccountModal(false);
  };

  const handleTransferSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setTrError(null);
    const amt = Number(trAmount.replace(',', '.'));
    if (!Number.isFinite(amt) || amt <= 0) {
      setTrError('Introduce un importe mayor que 0.');
      return;
    }
    if (!trFrom || !trTo || trFrom === trTo) {
      setTrError('La cuenta origen y destino deben ser distintas.');
      return;
    }

    const fromAcc = state.accounts.find((a) => a.id === trFrom);
    const toAcc = state.accounts.find((a) => a.id === trTo);
    createTransfer({
      fromAccountId: trFrom,
      toAccountId: trTo,
      amount: Number(amt.toFixed(2)),
      date: trDate,
      concept: trConcept.trim() || `Traspaso ${fromAcc?.name || ''} → ${toAcc?.name || ''}`,
      category:
        toAcc?.type === 'prepaid_card'
          ? 'Recarga tarjeta prepago'
          : 'Traspaso entre cuentas',
    });

    setTrAmount('');
    setTrConcept('');
    setShowTransferModal(false);
    onToast(`Transferencia de ${formatCurrency(amt)} ejecutada correctamente.`);
  };

  const accountNameById = (id?: string) =>
    state.accounts.find((a) => a.id === id)?.name || 'Cuenta externa';

  return (
    <div className="space-y-6">
      {/* Header actions */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-slate-900">Cuentas y tarjetas</h1>
          <p className="text-sm text-slate-500">
            Administra tus cuentas bancarias, tarjetas de débito, crédito y prepago, y ejecuta transferencias internas.
          </p>
        </div>
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => {
              setTrFrom(state.accounts[0]?.id || '');
              setTrTo(state.accounts[1]?.id || state.accounts[0]?.id || '');
              setTrDate(getTodayISO());
              setTrError(null);
              setShowTransferModal(true);
            }}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
          >
            <ArrowRightLeft className="h-4 w-4 text-teal-700" />
            Transferir entre cuentas
          </button>
          <button
            type="button"
            onClick={openCreateModal}
            className="inline-flex items-center gap-2 rounded-lg bg-teal-700 px-3.5 py-2 text-sm font-medium text-white hover:bg-teal-800 whitespace-nowrap shrink-0"
          >
            <Plus className="h-4 w-4" />
            Nueva cuenta / tarjeta
          </button>
        </div>
      </div>

      {/* Summary strip */}
      <div className="grid grid-cols-1 divide-y divide-slate-200 rounded-xl border border-slate-200 bg-white sm:grid-cols-4 sm:divide-x sm:divide-y-0">
        <div className="p-4">
          <div className="text-xs font-medium text-slate-500">Saldo neto en cuentas</div>
          <div className="num mt-1 text-xl font-semibold text-slate-900">
            {formatCurrency(totals.net)}
          </div>
        </div>
        <div className="p-4">
          <div className="text-xs font-medium text-slate-500">Disponible (corriente y prepago)</div>
          <div className="num mt-1 text-xl font-semibold text-slate-900">
            {formatCurrency(totals.liquid)}
          </div>
        </div>
        <div className="p-4">
          <div className="text-xs font-medium text-slate-500">Ahorro y huchas</div>
          <div className="num mt-1 text-xl font-semibold text-emerald-700">
            {formatCurrency(totals.savings)}
          </div>
        </div>
        <div className="p-4">
          <div className="text-xs font-medium text-slate-500">Dispuesto en crédito</div>
          <div className="num mt-1 text-xl font-semibold text-rose-700">
            {formatCurrency(totals.creditUsed)}
          </div>
        </div>
      </div>

      {/* Accounts grid */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
        {state.accounts.map((acc) => {
          const bal = accountBalances[acc.id] || 0;
          const flow = monthlyFlowsByAccount[acc.id] || { inflow: 0, outflow: 0, count: 0 };
          const creditUsagePct =
            acc.type === 'credit_card' && acc.creditLimit && acc.creditLimit > 0
              ? Math.min(100, (Math.max(0, -bal) / acc.creditLimit) * 100)
              : null;

          return (
            <div
              key={acc.id}
              className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-5 transition hover:border-slate-300"
            >
              <div>
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-3">
                    <div
                      className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-white"
                      style={{ backgroundColor: acc.color }}
                    >
                      <AccountIcon type={acc.type} />
                    </div>
                    <div>
                      <h3 className="text-sm font-semibold text-slate-900">{acc.name}</h3>
                      <p className="text-xs text-slate-500">
                        {ACCOUNT_TYPE_LABELS[acc.type]} · {acc.institution}
                        {acc.last4 ? ` · ••${acc.last4}` : ''}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => openEditModal(acc)}
                      className="rounded p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                      title="Editar cuenta"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </button>
                    {state.accounts.length > 1 && (
                      <button
                        type="button"
                        onClick={() => {
                          deleteAccount(acc.id);
                          onToast(`Cuenta "${acc.name}" eliminada.`);
                        }}
                        className="rounded p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-700"
                        title="Eliminar cuenta"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                </div>

                <div className="mt-5">
                  <div className="text-xs text-slate-500">Saldo actual</div>
                  <div
                    className={`num mt-0.5 text-2xl font-semibold ${
                      bal < 0 ? 'text-rose-700' : 'text-slate-900'
                    }`}
                  >
                    {formatCurrency(bal)}
                  </div>
                </div>

                {creditUsagePct !== null && acc.creditLimit && (
                  <div className="mt-3">
                    <div className="mb-1 flex justify-between text-xs text-slate-500">
                      <span>Uso de límite ({Math.round(creditUsagePct)}%)</span>
                      <span className="num">Límite {formatCurrency(acc.creditLimit)}</span>
                    </div>
                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                      <div
                        className={`h-full rounded-full ${
                          creditUsagePct > 80 ? 'bg-rose-600' : 'bg-slate-700'
                        }`}
                        style={{ width: `${creditUsagePct}%` }}
                      />
                    </div>
                  </div>
                )}
              </div>

              <div className="mt-5 flex items-center justify-between border-t border-slate-100 pt-3 text-xs">
                <div className="flex items-center gap-3">
                  <span className="text-slate-500">
                    Entradas:{' '}
                    <strong className="num font-medium text-emerald-700">
                      +{formatCurrency(flow.inflow)}
                    </strong>
                  </span>
                  <span className="text-slate-500">
                    Salidas:{' '}
                    <strong className="num font-medium text-rose-700">
                      -{formatCurrency(flow.outflow)}
                    </strong>
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setTrFrom(acc.id);
                    const other = state.accounts.find((a) => a.id !== acc.id);
                    setTrTo(other?.id || acc.id);
                    setTrDate(getTodayISO());
                    setTrError(null);
                    setShowTransferModal(true);
                  }}
                  className="font-medium text-teal-700 hover:text-teal-800"
                >
                  Transferir
                </button>
              </div>
            </div>
          );
        })}
      </div>

      {/* Recent internal transfers ledger */}
      <div className="rounded-xl border border-slate-200 bg-white">
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5">
          <h2 className="text-sm font-semibold text-slate-900">
            Últimas transferencias entre cuentas
          </h2>
          <span className="text-xs text-slate-500">
            {recentTransfers.length} movimientos recientes
          </span>
        </div>
        {recentTransfers.length === 0 ? (
          <div className="px-5 py-8 text-center text-sm text-slate-500">
            Aún no hay transferencias internas registradas. Usa &quot;Transferir entre cuentas&quot; para mover saldo.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-slate-100 bg-slate-50/70 text-xs text-slate-500">
                  <th className="px-5 py-2.5 font-medium">Fecha</th>
                  <th className="px-5 py-2.5 font-medium">Concepto</th>
                  <th className="px-5 py-2.5 font-medium">Origen → Destino</th>
                  <th className="px-5 py-2.5 text-right font-medium">Importe</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {recentTransfers.map((tr) => (
                  <tr key={tr.id} className="hover:bg-slate-50/60">
                    <td className="num whitespace-nowrap px-5 py-2.5 text-xs text-slate-500">
                      {formatDateES(tr.date)}
                    </td>
                    <td className="px-5 py-2.5 font-medium text-slate-800">{tr.concept}</td>
                    <td className="px-5 py-2.5 text-xs text-slate-600">
                      {accountNameById(tr.accountId)} → {accountNameById(tr.toAccountId)}
                    </td>
                    <td className="num whitespace-nowrap px-5 py-2.5 text-right font-semibold text-slate-900">
                      {formatCurrency(tr.amount)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Add/Edit Account Modal */}
      {showAccountModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-[1px]">
          <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
              <h3 className="text-base font-semibold text-slate-900">
                {editingAccount ? 'Editar cuenta o tarjeta' : 'Añadir cuenta o tarjeta'}
              </h3>
              <button
                type="button"
                onClick={() => setShowAccountModal(false)}
                className="rounded p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={handleSaveAccount} className="space-y-4 p-5">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Nombre de la cuenta o tarjeta
                </label>
                <input
                  type="text"
                  required
                  placeholder="Ej. Cuenta Nómina, Tarjeta Visa..."
                  value={accName}
                  onChange={(e) => setAccName(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-600 focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">Tipo</label>
                  <select
                    value={accType}
                    onChange={(e) => setAccType(e.target.value as AccountType)}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-teal-600 focus:outline-none"
                  >
                    {Object.entries(ACCOUNT_TYPE_LABELS).map(([k, label]) => (
                      <option key={k} value={k}>
                        {label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    Entidad bancaria
                  </label>
                  <input
                    type="text"
                    placeholder="Ej. Santander, BBVA..."
                    value={accInstitution}
                    onChange={(e) => setAccInstitution(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-600 focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    Saldo inicial (EUR)
                  </label>
                  <input
                    type="text"
                    inputMode="decimal"
                    value={accInitialBalance}
                    onChange={(e) => setAccInitialBalance(e.target.value)}
                    className="num w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-600 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    Últimos 4 dígitos
                  </label>
                  <input
                    type="text"
                    maxLength={4}
                    placeholder="6565"
                    value={accLast4}
                    onChange={(e) => setAccLast4(e.target.value.replace(/\D/g, ''))}
                    className="num w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-600 focus:outline-none"
                  />
                </div>
              </div>

              {accType === 'credit_card' && (
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    Límite de crédito (EUR)
                  </label>
                  <input
                    type="text"
                    inputMode="decimal"
                    placeholder="3000"
                    value={accCreditLimit}
                    onChange={(e) => setAccCreditLimit(e.target.value)}
                    className="num w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-600 focus:outline-none"
                  />
                </div>
              )}

              <div>
                <label className="mb-1.5 block text-xs font-medium text-slate-700">
                  Color identificativo
                </label>
                <div className="flex items-center gap-2">
                  {ACCOUNT_COLORS.map((c) => (
                    <button
                      key={c}
                      type="button"
                      onClick={() => setAccColor(c)}
                      className={`h-7 w-7 rounded-md transition ${
                        accColor === c ? 'ring-2 ring-slate-900 ring-offset-2' : ''
                      }`}
                      style={{ backgroundColor: c }}
                    />
                  ))}
                </div>
              </div>

              <div className="flex justify-end gap-2 border-t border-slate-100 pt-4">
                <button
                  type="button"
                  onClick={() => setShowAccountModal(false)}
                  className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="rounded-lg bg-teal-700 px-4 py-2 text-sm font-medium text-white hover:bg-teal-800"
                >
                  {editingAccount ? 'Guardar cambios' : 'Crear cuenta'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Inter-Account Transfer Modal */}
      {showTransferModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-[1px]">
          <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
              <h3 className="text-base font-semibold text-slate-900">
                Transferencia entre cuentas
              </h3>
              <button
                type="button"
                onClick={() => setShowTransferModal(false)}
                className="rounded p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={handleTransferSubmit} className="space-y-4 p-5">
              {trError && (
                <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-800">
                  {trError}
                </div>
              )}
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Cuenta de origen
                </label>
                <select
                  value={trFrom}
                  onChange={(e) => setTrFrom(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                >
                  {state.accounts.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.name} ({formatCurrency(accountBalances[a.id] || 0)})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Cuenta de destino
                </label>
                <select
                  value={trTo}
                  onChange={(e) => setTrTo(e.target.value)}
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
                    Importe (EUR)
                  </label>
                  <input
                    type="text"
                    inputMode="decimal"
                    required
                    placeholder="100,00"
                    value={trAmount}
                    onChange={(e) => setTrAmount(e.target.value)}
                    className="num w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-semibold"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">Fecha</label>
                  <input
                    type="date"
                    required
                    value={trDate}
                    onChange={(e) => setTrDate(e.target.value)}
                    className="num w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Concepto (opcional)
                </label>
                <input
                  type="text"
                  placeholder="Ej. Recarga prepago, ahorro mensual..."
                  value={trConcept}
                  onChange={(e) => setTrConcept(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>

              <div className="flex justify-end gap-2 border-t border-slate-100 pt-4">
                <button
                  type="button"
                  onClick={() => setShowTransferModal(false)}
                  className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="rounded-lg bg-teal-700 px-4 py-2 text-sm font-medium text-white hover:bg-teal-800"
                >
                  Ejecutar transferencia
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
