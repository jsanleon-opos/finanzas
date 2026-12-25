import React, { useMemo, useState } from 'react';
import {
  AlertOctagon,
  AlertTriangle,
  ArrowDownRight,
  ArrowRight,
  ArrowUpRight,
  Upload,
} from 'lucide-react';
import {
  Area,
  AreaChart,
  Bar,
  CartesianGrid,
  Cell,
  ComposedChart,
  Legend,
  Line,
  Pie,
  PieChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useFinance } from '../store/financeStore';
import { AppView, CATEGORY_COLORS } from '../types/finance';
import {
  formatCompactCurrency,
  formatCurrency,
  formatDateES,
  formatMonthLabel,
  formatShortMonth,
} from '../utils/formatters';

interface DashboardViewProps {
  onNavigate: (view: AppView) => void;
  onSelectCategory: (category: string) => void;
  onOpenImport: () => void;
}

export const DashboardView: React.FC<DashboardViewProps> = ({
  onNavigate,
  onSelectCategory,
  onOpenImport,
}) => {
  const {
    state,
    accountBalances,
    selectedMonth,
    getBudgetStatusesForMonth,
  } = useFinance();

  const [trendRange, setTrendRange] = useState<6 | 12>(6);

  // Totals across accounts & liabilities
  const wealthSummary = useMemo(() => {
    const accountsTotal = Object.values(accountBalances).reduce((a, b) => a + b, 0);
    const totalLiabilities = state.liabilities.reduce((a, l) => a + l.remainingBalance, 0);
    return {
      accountsTotal,
      totalLiabilities,
      netWorth: accountsTotal - totalLiabilities,
    };
  }, [accountBalances, state.liabilities]);

  // Selected month transactions & KPIs
  const monthTxs = useMemo(
    () => state.transactions.filter((tx) => tx.date.startsWith(selectedMonth)),
    [state.transactions, selectedMonth]
  );

  const monthStats = useMemo(() => {
    let income = 0;
    let expense = 0;
    let savingsTransfers = 0;
    for (const tx of monthTxs) {
      if (tx.type === 'income') income += tx.amount;
      else if (tx.type === 'expense') expense += tx.amount;
      else if (tx.type === 'transfer' && (tx.goalId || tx.category === 'Aportación a meta')) {
        savingsTransfers += tx.amount;
      }
    }
    const netFlow = income - expense;
    const savingsRate = income > 0 ? (netFlow / income) * 100 : 0;
    return { income, expense, netFlow, savingsRate, savingsTransfers };
  }, [monthTxs]);

  // Budget alerts for selected month
  const budgetStatuses = useMemo(
    () => getBudgetStatusesForMonth(selectedMonth),
    [getBudgetStatusesForMonth, selectedMonth]
  );
  const activeAlerts = useMemo(
    () => budgetStatuses.filter((b) => b.status !== 'ok'),
    [budgetStatuses]
  );
  const totalMonthlyBudget = useMemo(
    () => budgetStatuses.reduce((sum, b) => sum + b.budget.monthlyLimit, 0),
    [budgetStatuses]
  );

  // Monthly Trend Chart data (6 or 12 months ending at selectedMonth)
  const monthlyTrendData = useMemo(() => {
    const [yearStr, monthStr] = selectedMonth.split('-');
    const endYear = Number(yearStr);
    const endMonth = Number(monthStr);

    const monthKeys: string[] = [];
    for (let i = trendRange - 1; i >= 0; i--) {
      const d = new Date(endYear, endMonth - 1 - i, 1);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
      monthKeys.push(key);
    }

    const buckets: Record<string, { ingresos: number; gastos: number }> = {};
    for (const k of monthKeys) buckets[k] = { ingresos: 0, gastos: 0 };

    for (const tx of state.transactions) {
      const k = tx.date.slice(0, 7);
      if (!buckets[k]) continue;
      if (tx.type === 'income') buckets[k].ingresos += tx.amount;
      else if (tx.type === 'expense') buckets[k].gastos += tx.amount;
    }

    return monthKeys.map((k) => {
      const ing = Number(buckets[k].ingresos.toFixed(2));
      const gas = Number(buckets[k].gastos.toFixed(2));
      return {
        monthKey: k,
        label: formatShortMonth(k),
        ingresos: ing,
        gastos: gas,
        neto: Number((ing - gas).toFixed(2)),
      };
    });
  }, [state.transactions, selectedMonth, trendRange]);

  // Category Breakdown for selected month
  const categoryBreakdown = useMemo(() => {
    const totals: Record<string, number> = {};
    let total = 0;
    for (const tx of monthTxs) {
      if (tx.type !== 'expense') continue;
      totals[tx.category] = (totals[tx.category] || 0) + tx.amount;
      total += tx.amount;
    }
    return Object.entries(totals)
      .map(([name, value]) => ({
        name,
        value: Number(value.toFixed(2)),
        pct: total > 0 ? (value / total) * 100 : 0,
        color: CATEGORY_COLORS[name] || '#64748B',
      }))
      .sort((a, b) => b.value - a.value);
  }, [monthTxs]);

  // Daily cumulative spend chart for selected month
  const dailyFlowData = useMemo(() => {
    const [y, m] = selectedMonth.split('-').map(Number);
    const daysInMonth = new Date(y, m, 0).getDate();
    const dailySpend = new Array<number>(daysInMonth + 1).fill(0);

    for (const tx of monthTxs) {
      if (tx.type !== 'expense') continue;
      const dayNum = Number(tx.date.slice(8, 10));
      if (dayNum >= 1 && dayNum <= daysInMonth) {
        dailySpend[dayNum] += tx.amount;
      }
    }

    let running = 0;
    const points: Array<{ day: string; diario: number; acumulado: number }> = [];
    for (let d = 1; d <= daysInMonth; d++) {
      running += dailySpend[d];
      points.push({
        day: String(d),
        diario: Number(dailySpend[d].toFixed(2)),
        acumulado: Number(running.toFixed(2)),
      });
    }
    return points;
  }, [monthTxs, selectedMonth]);

  const recentTxs = monthTxs.slice(0, 7);

  return (
    <div className="space-y-6">
      {/* Budget Alert Banner */}
      {activeAlerts.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-rose-200 bg-rose-50/75 px-4 py-3">
          <div className="flex flex-wrap items-center gap-2.5 text-sm">
            {activeAlerts.some((a) => a.status === 'exceeded') ? (
              <AlertOctagon className="h-4 w-4 shrink-0 text-rose-700" />
            ) : (
              <AlertTriangle className="h-4 w-4 shrink-0 text-amber-700" />
            )}
            <span className="font-semibold text-slate-900">
              Alertas de presupuesto ({formatMonthLabel(selectedMonth)}):
            </span>
            <span className="text-xs text-slate-700">
              {activeAlerts
                .slice(0, 3)
                .map(
                  (a) =>
                    `${a.budget.category} (${Math.round(a.percentage)}% · ${
                      a.status === 'exceeded' ? 'Límite superado' : 'Aviso'
                    })`
                )
                .join(' · ')}
              {activeAlerts.length > 3 ? ` · y ${activeAlerts.length - 3} más` : ''}
            </span>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('budgets')}
            className="inline-flex items-center gap-1 text-xs font-semibold text-rose-800 hover:underline whitespace-nowrap shrink-0"
          >
            Revisar presupuestos
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* 4-Column KPI Strip (single elevation, hairline dividers) */}
      <div className="grid grid-cols-1 divide-y divide-slate-200 rounded-xl border border-slate-200 bg-white sm:grid-cols-2 lg:grid-cols-4 lg:divide-x lg:divide-y-0">
        <div className="p-5">
          <div className="text-xs font-medium text-slate-500">Saldo total en cuentas</div>
          <div className="num mt-1.5 text-2xl font-semibold text-slate-900">
            {formatCurrency(wealthSummary.accountsTotal)}
          </div>
          <div className="mt-1.5 text-xs text-slate-500">
            {state.accounts.length} cuentas activas · Deuda:{' '}
            <span className="num font-medium text-slate-700">
              {formatCurrency(wealthSummary.totalLiabilities)}
            </span>
          </div>
        </div>

        <div className="p-5">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Ingresos · {formatShortMonth(selectedMonth)}</span>
            <ArrowUpRight className="h-4 w-4 text-emerald-600" />
          </div>
          <div className="num mt-1.5 text-2xl font-semibold text-emerald-700">
            +{formatCurrency(monthStats.income)}
          </div>
          <div className="mt-1.5 text-xs text-slate-500">
            {monthTxs.filter((t) => t.type === 'income').length} abonos registrados
          </div>
        </div>

        <div className="p-5">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Gastos · {formatShortMonth(selectedMonth)}</span>
            <ArrowDownRight className="h-4 w-4 text-rose-600" />
          </div>
          <div className="num mt-1.5 text-2xl font-semibold text-rose-700">
            -{formatCurrency(monthStats.expense)}
          </div>
          <div className="mt-1.5 text-xs text-slate-500">
            {monthTxs.filter((t) => t.type === 'expense').length} cargos · Presupuesto:{' '}
            <span className="num font-medium text-slate-700">
              {formatCurrency(totalMonthlyBudget)}
            </span>
          </div>
        </div>

        <div className="p-5">
          <div className="text-xs font-medium text-slate-500">
            Balance mensual y tasa de ahorro
          </div>
          <div
            className={`num mt-1.5 text-2xl font-semibold ${
              monthStats.netFlow >= 0 ? 'text-teal-700' : 'text-rose-700'
            }`}
          >
            {formatCurrency(monthStats.netFlow, true)}
          </div>
          <div className="mt-1.5 text-xs text-slate-500">
            Tasa ahorro:{' '}
            <strong className="num font-semibold text-slate-800">
              {monthStats.income > 0 ? `${monthStats.savingsRate.toFixed(1)}%` : '—'}
            </strong>
            {monthStats.savingsTransfers > 0 && (
              <span> · Huchas: {formatCurrency(monthStats.savingsTransfers)}</span>
            )}
          </div>
        </div>
      </div>

      {/* Charts Row 1: Monthly Income vs Expense + Category Donut */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* Monthly Evolution */}
        <div className="rounded-xl border border-slate-200 bg-white p-5 lg:col-span-7">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">
                Evolución mensual de movimientos
              </h2>
              <p className="text-xs text-slate-500">
                Comparativa de ingresos, gastos y flujo neto mensual
              </p>
            </div>
            <div className="inline-flex rounded-md border border-slate-200 bg-slate-50 p-0.5 text-xs">
              <button
                type="button"
                onClick={() => setTrendRange(6)}
                className={`rounded px-2.5 py-1 font-medium ${
                  trendRange === 6
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                6 meses
              </button>
              <button
                type="button"
                onClick={() => setTrendRange(12)}
                className={`rounded px-2.5 py-1 font-medium ${
                  trendRange === 12
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                12 meses
              </button>
            </div>
          </div>

          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart
                data={monthlyTrendData}
                margin={{ top: 8, right: 8, left: 0, bottom: 0 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                <XAxis
                  dataKey="label"
                  tick={{ fontSize: 11, fill: '#64748B' }}
                  axisLine={{ stroke: '#E2E8F0' }}
                  tickLine={false}
                />
                <YAxis
                  tick={{ fontSize: 11, fill: '#64748B' }}
                  axisLine={false}
                  tickLine={false}
                  tickFormatter={formatCompactCurrency}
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
                  dataKey="ingresos"
                  name="Ingresos"
                  fill="#0F766E"
                  radius={[4, 4, 0, 0]}
                  maxBarSize={28}
                />
                <Bar
                  dataKey="gastos"
                  name="Gastos"
                  fill="#E11D48"
                  radius={[4, 4, 0, 0]}
                  maxBarSize={28}
                />
                <Line
                  type="monotone"
                  dataKey="neto"
                  name="Balance neto"
                  stroke="#0F172A"
                  strokeWidth={2}
                  dot={{ r: 3, fill: '#0F172A' }}
                />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Category Breakdown */}
        <div className="rounded-xl border border-slate-200 bg-white p-5 lg:col-span-5">
          <div className="mb-3 flex items-center justify-between">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">
                Gastos por categoría
              </h2>
              <p className="text-xs text-slate-500">
                {formatMonthLabel(selectedMonth)} · Clic para filtrar
              </p>
            </div>
          </div>

          {categoryBreakdown.length === 0 ? (
            <div className="flex h-72 flex-col items-center justify-center text-center">
              <p className="text-sm font-medium text-slate-700">
                Sin gastos en {formatMonthLabel(selectedMonth)}
              </p>
              <button
                type="button"
                onClick={onOpenImport}
                className="mt-3 inline-flex items-center gap-1.5 rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                <Upload className="h-3.5 w-3.5 text-teal-700" />
                Importar extracto
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 items-center gap-4 sm:grid-cols-2">
              <div className="h-52 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={categoryBreakdown}
                      dataKey="value"
                      nameKey="name"
                      cx="50%"
                      cy="50%"
                      innerRadius={52}
                      outerRadius={80}
                      paddingAngle={2}
                      onClick={(entry) => {
                        if (entry?.name) onSelectCategory(String(entry.name));
                      }}
                      className="cursor-pointer focus:outline-none"
                    >
                      {categoryBreakdown.map((entry) => (
                        <Cell key={entry.name} fill={entry.color} />
                      ))}
                    </Pie>
                    <Tooltip
                      formatter={(val) => formatCurrency(Number(val ?? 0))}
                      contentStyle={{
                        borderRadius: '8px',
                        border: '1px solid #E2E8F0',
                        fontSize: '12px',
                      }}
                    />
                  </PieChart>
                </ResponsiveContainer>
              </div>

              <div className="max-h-60 space-y-2 overflow-y-auto pr-1">
                {categoryBreakdown.slice(0, 7).map((item) => (
                  <button
                    key={item.name}
                    type="button"
                    onClick={() => onSelectCategory(item.name)}
                    className="flex w-full items-center justify-between gap-2 rounded-md px-1.5 py-1 text-left text-xs transition hover:bg-slate-50"
                  >
                    <div className="flex min-w-0 items-center gap-2">
                      <span
                        className="h-2.5 w-2.5 shrink-0 rounded-xs"
                        style={{ backgroundColor: item.color }}
                      />
                      <span className="truncate font-medium text-slate-700">
                        {item.name}
                      </span>
                    </div>
                    <div className="num shrink-0 text-right">
                      <span className="font-semibold text-slate-900">
                        {formatCurrency(item.value)}
                      </span>
                      <span className="ml-1.5 text-slate-400">
                        {item.pct.toFixed(0)}%
                      </span>
                    </div>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Charts Row 2: Daily Cumulative Spending vs Monthly Budget Line */}
      <div className="rounded-xl border border-slate-200 bg-white p-5">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-semibold text-slate-900">
              Ritmo acumulado de gastos en {formatMonthLabel(selectedMonth)}
            </h2>
            <p className="text-xs text-slate-500">
              Evolución día a día frente al límite presupuestado mensual
            </p>
          </div>
          {totalMonthlyBudget > 0 && (
            <div className="text-xs text-slate-500">
              Línea de presupuesto:{' '}
              <strong className="num font-semibold text-slate-800">
                {formatCurrency(totalMonthlyBudget)}
              </strong>
            </div>
          )}
        </div>
        <div className="h-56 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={dailyFlowData} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
              <defs>
                <linearGradient id="spendFill" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#0F766E" stopOpacity={0.22} />
                  <stop offset="95%" stopColor="#0F766E" stopOpacity={0.01} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
              <XAxis
                dataKey="day"
                tick={{ fontSize: 11, fill: '#64748B' }}
                axisLine={{ stroke: '#E2E8F0' }}
                tickLine={false}
              />
              <YAxis
                tick={{ fontSize: 11, fill: '#64748B' }}
                axisLine={false}
                tickLine={false}
                tickFormatter={formatCompactCurrency}
              />
              <Tooltip
                labelFormatter={(d) => `Día ${d}`}
                formatter={(val, name) => [
                  formatCurrency(Number(val ?? 0)),
                  name === 'acumulado' ? 'Gasto acumulado' : 'Gasto del día',
                ]}
                contentStyle={{
                  borderRadius: '8px',
                  border: '1px solid #E2E8F0',
                  fontSize: '12px',
                }}
              />
              {totalMonthlyBudget > 0 && (
                <ReferenceLine
                  y={totalMonthlyBudget}
                  stroke="#BE123C"
                  strokeDasharray="4 4"
                  label={{
                    value: 'Presupuesto',
                    position: 'insideTopRight',
                    fill: '#BE123C',
                    fontSize: 11,
                  }}
                />
              )}
              <Area
                type="monotone"
                dataKey="acumulado"
                stroke="#0F766E"
                strokeWidth={2}
                fill="url(#spendFill)"
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Bottom 2-Column Grid: Recent Movements + Goals & Mortgage snapshot */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <div className="rounded-xl border border-slate-200 bg-white lg:col-span-7">
          <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5">
            <h2 className="text-sm font-semibold text-slate-900">
              Últimos movimientos de {formatMonthLabel(selectedMonth)}
            </h2>
            <button
              type="button"
              onClick={() => onNavigate('transactions')}
              className="text-xs font-semibold text-teal-700 hover:underline"
            >
              Ver todos
            </button>
          </div>
          {recentTxs.length === 0 ? (
            <div className="px-5 py-8 text-center text-sm text-slate-500">
              No hay movimientos registrados este mes.
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {recentTxs.map((tx) => (
                <div
                  key={tx.id}
                  className="flex items-center justify-between gap-3 px-5 py-2.5 text-sm hover:bg-slate-50/70"
                >
                  <div className="min-w-0">
                    <div className="truncate font-medium text-slate-900">{tx.concept}</div>
                    <div className="text-xs text-slate-500">
                      <span className="num">{formatDateES(tx.date)}</span> · {tx.category}
                    </div>
                  </div>
                  <div
                    className={`num shrink-0 font-semibold ${
                      tx.type === 'income'
                        ? 'text-emerald-700'
                        : tx.type === 'transfer'
                        ? 'text-slate-600'
                        : 'text-rose-700'
                    }`}
                  >
                    {tx.type === 'income' ? '+' : tx.type === 'expense' ? '-' : '⇄ '}
                    {formatCurrency(tx.amount)}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Goals & Mortgage Snapshot */}
        <div className="flex flex-col gap-5 lg:col-span-5">
          {/* Savings Goals */}
          <div className="rounded-xl border border-slate-200 bg-white p-5">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-sm font-semibold text-slate-900">Metas de ahorro</h2>
              <button
                type="button"
                onClick={() => onNavigate('goals')}
                className="text-xs font-semibold text-teal-700 hover:underline"
              >
                Gestionar
              </button>
            </div>
            <div className="space-y-3.5">
              {state.savingsGoals.slice(0, 3).map((g) => {
                const pct =
                  g.targetAmount > 0 ? Math.min(100, (g.currentAmount / g.targetAmount) * 100) : 0;
                return (
                  <div key={g.id}>
                    <div className="mb-1 flex justify-between text-xs">
                      <span className="font-medium text-slate-800">{g.name}</span>
                      <span className="num text-slate-600">
                        {formatCurrency(g.currentAmount)} / {formatCurrency(g.targetAmount)}
                      </span>
                    </div>
                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                      <div
                        className="h-full rounded-full bg-teal-700"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Liabilities Snapshot */}
          <div className="rounded-xl border border-slate-200 bg-white p-5">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-sm font-semibold text-slate-900">
                Hipoteca y financiaciones
              </h2>
              <button
                type="button"
                onClick={() => onNavigate('liabilities')}
                className="text-xs font-semibold text-teal-700 hover:underline"
              >
                Ver detalle
              </button>
            </div>
            <div className="divide-y divide-slate-100">
              {state.liabilities.slice(0, 3).map((l) => (
                <div
                  key={l.id}
                  className="flex items-center justify-between py-2 text-xs first:pt-0 last:pb-0"
                >
                  <div>
                    <div className="font-medium text-slate-800">{l.name}</div>
                    <div className="text-slate-500">
                      Cuota: <span className="num">{formatCurrency(l.monthlyPayment)}/mes</span>
                    </div>
                  </div>
                  <div className="num text-right font-semibold text-slate-900">
                    {formatCurrency(l.remainingBalance)}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
