import React, { useMemo, useState } from 'react';
import {
  Building2,
  CalendarClock,
  Car,
  CheckCircle2,
  Landmark,
  Pencil,
  Plus,
  Receipt,
  Trash2,
  X,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useFinance } from '../store/financeStore';
import {
  LIABILITY_TYPE_LABELS,
  Liability,
  LiabilityType,
} from '../types/finance';
import { formatCurrency, getTodayISO } from '../utils/formatters';

interface LiabilitiesViewProps {
  onToast: (msg: string) => void;
}

function LiabilityIcon({ type }: { type: LiabilityType }) {
  switch (type) {
    case 'mortgage':
      return <Building2 className="h-4 w-4" />;
    case 'car_loan':
      return <Car className="h-4 w-4" />;
    case 'financing':
      return <Receipt className="h-4 w-4" />;
    default:
      return <Landmark className="h-4 w-4" />;
  }
}

export const LiabilitiesView: React.FC<LiabilitiesViewProps> = ({ onToast }) => {
  const {
    state,
    addLiability,
    updateLiability,
    deleteLiability,
    payLiabilityInstallment,
  } = useFinance();

  const [showModal, setShowModal] = useState(false);
  const [editing, setEditing] = useState<Liability | null>(null);

  const [name, setName] = useState('');
  const [type, setType] = useState<LiabilityType>('mortgage');
  const [lender, setLender] = useState('');
  const [totalPrincipal, setTotalPrincipal] = useState('');
  const [remainingBalance, setRemainingBalance] = useState('');
  const [monthlyPayment, setMonthlyPayment] = useState('');
  const [interestRate, setInterestRate] = useState('2.5');
  const [dueDay, setDueDay] = useState('1');
  const [linkedAccountId, setLinkedAccountId] = useState(state.accounts[0]?.id || '');

  const summary = useMemo(() => {
    let totalRemaining = 0;
    let totalOriginal = 0;
    let totalMonthly = 0;
    let weightedRateNumerator = 0;

    for (const l of state.liabilities) {
      totalRemaining += l.remainingBalance;
      totalOriginal += l.totalPrincipal;
      totalMonthly += l.monthlyPayment;
      weightedRateNumerator += l.remainingBalance * l.interestRate;
    }

    const avgRate = totalRemaining > 0 ? weightedRateNumerator / totalRemaining : 0;
    const paidOffPct =
      totalOriginal > 0 ? ((totalOriginal - totalRemaining) / totalOriginal) * 100 : 0;

    return { totalRemaining, totalOriginal, totalMonthly, avgRate, paidOffPct };
  }, [state.liabilities]);

  // 12-month amortization projection (principal vs interest across all liabilities)
  const projectionData = useMemo(() => {
    const running = state.liabilities.map((l) => ({
      balance: l.remainingBalance,
      rate: l.interestRate / 100 / 12,
      payment: l.monthlyPayment,
    }));

    const now = new Date();
    const result: Array<{ month: string; capital: number; intereses: number }> = [];

    for (let i = 1; i <= 12; i++) {
      const d = new Date(now.getFullYear(), now.getMonth() + i, 1);
      const label = new Intl.DateTimeFormat('es-ES', { month: 'short' })
        .format(d)
        .replace('.', '');
      let monthCapital = 0;
      let monthInterest = 0;

      for (const item of running) {
        if (item.balance <= 0) continue;
        const interest = item.balance * item.rate;
        const actualPayment = Math.min(item.payment, item.balance + interest);
        const capital = Math.max(0, actualPayment - interest);
        item.balance = Math.max(0, item.balance - capital);
        monthCapital += capital;
        monthInterest += interest;
      }

      result.push({
        month: label.charAt(0).toUpperCase() + label.slice(1),
        capital: Number(monthCapital.toFixed(2)),
        intereses: Number(monthInterest.toFixed(2)),
      });
    }
    return result;
  }, [state.liabilities]);

  const openCreate = () => {
    setEditing(null);
    setName('');
    setType('mortgage');
    setLender('');
    setTotalPrincipal('');
    setRemainingBalance('');
    setMonthlyPayment('');
    setInterestRate('2.65');
    setDueDay('24');
    setLinkedAccountId(state.accounts[0]?.id || '');
    setShowModal(true);
  };

  const openEdit = (l: Liability) => {
    setEditing(l);
    setName(l.name);
    setType(l.type);
    setLender(l.lender);
    setTotalPrincipal(String(l.totalPrincipal));
    setRemainingBalance(String(l.remainingBalance));
    setMonthlyPayment(String(l.monthlyPayment));
    setInterestRate(String(l.interestRate));
    setDueDay(String(l.dueDay));
    setLinkedAccountId(l.linkedAccountId);
    setShowModal(true);
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    const totalP = Number(totalPrincipal.replace(',', '.')) || 0;
    const remB = Number(remainingBalance.replace(',', '.')) || totalP;
    const monthlyP = Number(monthlyPayment.replace(',', '.')) || 0;
    const rate = Number(interestRate.replace(',', '.')) || 0;
    const day = Math.min(31, Math.max(1, Number(dueDay) || 1));

    const payload = {
      name: name.trim(),
      type,
      lender: lender.trim() || 'Entidad financiera',
      totalPrincipal: totalP,
      remainingBalance: remB,
      monthlyPayment: monthlyP,
      interestRate: rate,
      dueDay: day,
      startDate: editing?.startDate || getTodayISO(),
      linkedAccountId,
    };

    if (editing) {
      updateLiability(editing.id, payload);
      onToast('Obligación financiera actualizada.');
    } else {
      addLiability(payload);
      onToast('Hipoteca / financiación añadida.');
    }
    setShowModal(false);
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-slate-900">
            Hipoteca, préstamos y financiaciones
          </h1>
          <p className="text-sm text-slate-500">
            Controla el capital pendiente, cuotas mensuales, tipos de interés y amortización de tu hipoteca y financiaciones.
          </p>
        </div>
        <button
          type="button"
          onClick={openCreate}
          className="inline-flex items-center gap-2 rounded-lg bg-teal-700 px-3.5 py-2 text-sm font-medium text-white hover:bg-teal-800 whitespace-nowrap shrink-0"
        >
          <Plus className="h-4 w-4" />
          Añadir hipoteca / deuda
        </button>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-1 divide-y divide-slate-200 rounded-xl border border-slate-200 bg-white sm:grid-cols-4 sm:divide-x sm:divide-y-0">
        <div className="p-4">
          <div className="text-xs font-medium text-slate-500">Capital pendiente total</div>
          <div className="num mt-1 text-xl font-semibold text-slate-900">
            {formatCurrency(summary.totalRemaining)}
          </div>
        </div>
        <div className="p-4">
          <div className="text-xs font-medium text-slate-500">Carga mensual total</div>
          <div className="num mt-1 text-xl font-semibold text-rose-700">
            {formatCurrency(summary.totalMonthly)}
            <span className="font-sans text-xs font-normal text-slate-400"> / mes</span>
          </div>
        </div>
        <div className="p-4">
          <div className="text-xs font-medium text-slate-500">Capital amortizado</div>
          <div className="num mt-1 text-xl font-semibold text-emerald-700">
            {summary.paidOffPct.toFixed(1)}%
          </div>
        </div>
        <div className="p-4">
          <div className="text-xs font-medium text-slate-500">Interés medio ponderado</div>
          <div className="num mt-1 text-xl font-semibold text-slate-900">
            {summary.avgRate.toFixed(2)}% TIN
          </div>
        </div>
      </div>

      {/* Liabilities list */}
      {state.liabilities.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white p-10 text-center">
          <p className="text-sm font-medium text-slate-800">
            No tienes hipotecas ni préstamos activos registrados.
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Añade tu hipoteca, préstamo de vehículo o compras financiadas para seguir su amortización.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {state.liabilities.map((liab) => {
            const paid = Math.max(0, liab.totalPrincipal - liab.remainingBalance);
            const progressPct =
              liab.totalPrincipal > 0 ? Math.min(100, (paid / liab.totalPrincipal) * 100) : 0;
            const monthlyInterestEst = (liab.remainingBalance * (liab.interestRate / 100)) / 12;
            const monthlyCapitalEst = Math.max(0, liab.monthlyPayment - monthlyInterestEst);
            const remainingMonthsEst =
              monthlyCapitalEst > 0
                ? Math.ceil(liab.remainingBalance / monthlyCapitalEst)
                : null;
            const linkedAcc = state.accounts.find((a) => a.id === liab.linkedAccountId);

            return (
              <div
                key={liab.id}
                className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-5"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-3">
                      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-slate-50 text-slate-800">
                        <LiabilityIcon type={liab.type} />
                      </div>
                      <div>
                        <h3 className="text-sm font-semibold text-slate-900">{liab.name}</h3>
                        <p className="text-xs text-slate-500">
                          {LIABILITY_TYPE_LABELS[liab.type]} · {liab.lender}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => openEdit(liab)}
                        className="rounded p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                        title="Editar"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          deleteLiability(liab.id);
                          onToast(`"${liab.name}" eliminado.`);
                        }}
                        className="rounded p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-700"
                        title="Eliminar"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>

                  {/* Key figures */}
                  <div className="mt-4 grid grid-cols-3 gap-3 border-y border-slate-100 py-3">
                    <div>
                      <div className="text-[11px] text-slate-500">Pendiente</div>
                      <div className="num mt-0.5 text-base font-semibold text-slate-900">
                        {formatCurrency(liab.remainingBalance)}
                      </div>
                    </div>
                    <div>
                      <div className="text-[11px] text-slate-500">Cuota mensual</div>
                      <div className="num mt-0.5 text-base font-semibold text-rose-700">
                        {formatCurrency(liab.monthlyPayment)}
                      </div>
                    </div>
                    <div>
                      <div className="text-[11px] text-slate-500">Interés / Día pago</div>
                      <div className="num mt-0.5 text-sm font-medium text-slate-800">
                        {liab.interestRate.toFixed(2)}% · Día {liab.dueDay}
                      </div>
                    </div>
                  </div>

                  {/* Progress bar */}
                  <div className="mt-4">
                    <div className="mb-1.5 flex items-center justify-between text-xs">
                      <span className="font-medium text-slate-700">
                        Amortizado: {progressPct.toFixed(1)}% ({formatCurrency(paid)})
                      </span>
                      <span className="num text-slate-500">
                        Inicial: {formatCurrency(liab.totalPrincipal)}
                      </span>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100">
                      <div
                        className="h-full rounded-full bg-teal-700 transition-all"
                        style={{ width: `${progressPct}%` }}
                      />
                    </div>
                  </div>

                  <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500">
                    <span className="inline-flex items-center gap-1">
                      <CalendarClock className="h-3.5 w-3.5" />
                      {remainingMonthsEst
                        ? `~${remainingMonthsEst} cuotas restantes (${(
                            remainingMonthsEst / 12
                          ).toFixed(1)} años)`
                        : 'Amortizado'}
                    </span>
                    <span>
                      Próxima cuota: <strong className="num font-medium text-slate-700">{formatCurrency(monthlyCapitalEst)}</strong> capital ·{' '}
                      <strong className="num font-medium text-slate-700">{formatCurrency(monthlyInterestEst)}</strong> interés
                    </span>
                  </div>
                </div>

                <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3">
                  <span className="text-xs text-slate-500">
                    Cargo en: <strong className="font-medium text-slate-700">{linkedAcc?.name || 'Cuenta principal'}</strong>
                  </span>
                  <button
                    type="button"
                    disabled={liab.remainingBalance <= 0}
                    onClick={() => {
                      payLiabilityInstallment(liab.id);
                      onToast(
                        `Cuota de ${formatCurrency(liab.monthlyPayment)} registrada para ${liab.name}.`
                      );
                    }}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-teal-700 bg-teal-50/60 px-3 py-1.5 text-xs font-semibold text-teal-800 hover:bg-teal-100/70 disabled:opacity-40"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    Registrar cuota
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* 12-month amortization projection chart */}
      {state.liabilities.length > 0 && (
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="mb-4">
            <h2 className="text-sm font-semibold text-slate-900">
              Proyección de cuotas (próximos 12 meses): Capital vs. Intereses
            </h2>
            <p className="text-xs text-slate-500">
              Desglose mensual estimado de cuánto reduces deuda real frente al coste financiero de intereses.
            </p>
          </div>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={projectionData} margin={{ top: 8, right: 12, left: 4, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                <XAxis
                  dataKey="month"
                  tick={{ fontSize: 12, fill: '#64748B' }}
                  axisLine={{ stroke: '#E2E8F0' }}
                  tickLine={false}
                />
                <YAxis
                  tick={{ fontSize: 11, fill: '#64748B' }}
                  axisLine={false}
                  tickLine={false}
                  tickFormatter={(v) => `${v} €`}
                />
                <Tooltip
                  formatter={(value) => formatCurrency(Number(value ?? 0))}
                  contentStyle={{
                    borderRadius: '8px',
                    border: '1px solid #E2E8F0',
                    fontSize: '12px',
                  }}
                />
                <Legend wrapperStyle={{ fontSize: '12px' }} />
                <Bar
                  dataKey="capital"
                  name="Amortización de capital"
                  stackId="a"
                  fill="#0F766E"
                  radius={[0, 0, 0, 0]}
                />
                <Bar
                  dataKey="intereses"
                  name="Intereses"
                  stackId="a"
                  fill="#E11D48"
                  radius={[4, 4, 0, 0]}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}

      {/* Add/Edit Liability Modal */}
      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-[1px]">
          <div className="w-full max-w-lg rounded-xl border border-slate-200 bg-white shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
              <h3 className="text-base font-semibold text-slate-900">
                {editing ? 'Editar hipoteca o préstamo' : 'Nueva hipoteca o financiación'}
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
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">Nombre</label>
                  <input
                    type="text"
                    required
                    placeholder="Ej. Hipoteca Vivienda"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">Tipo</label>
                  <select
                    value={type}
                    onChange={(e) => setType(e.target.value as LiabilityType)}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                  >
                    {Object.entries(LIABILITY_TYPE_LABELS).map(([k, lbl]) => (
                      <option key={k} value={k}>
                        {lbl}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Entidad acreedora
                </label>
                <input
                  type="text"
                  placeholder="Ej. Banco Santander, Volkswagen Bank..."
                  value={lender}
                  onChange={(e) => setLender(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    Capital inicial (EUR)
                  </label>
                  <input
                    type="text"
                    inputMode="decimal"
                    required
                    value={totalPrincipal}
                    onChange={(e) => setTotalPrincipal(e.target.value)}
                    className="num w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    Capital pendiente (EUR)
                  </label>
                  <input
                    type="text"
                    inputMode="decimal"
                    required
                    value={remainingBalance}
                    onChange={(e) => setRemainingBalance(e.target.value)}
                    className="num w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    Cuota mensual (€)
                  </label>
                  <input
                    type="text"
                    inputMode="decimal"
                    required
                    value={monthlyPayment}
                    onChange={(e) => setMonthlyPayment(e.target.value)}
                    className="num w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    Interés (% TIN)
                  </label>
                  <input
                    type="text"
                    inputMode="decimal"
                    value={interestRate}
                    onChange={(e) => setInterestRate(e.target.value)}
                    className="num w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    Día de cargo
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={31}
                    value={dueDay}
                    onChange={(e) => setDueDay(e.target.value)}
                    className="num w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Cuenta asociada al pago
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
                  {editing ? 'Guardar cambios' : 'Crear'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
