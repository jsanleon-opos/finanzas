import React, { useMemo, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Download,
  Pencil,
  Plus,
  Search,
  Trash2,
  Upload,
} from 'lucide-react';
import { useFinance } from '../store/financeStore';
import {
  CATEGORY_COLORS,
  Transaction,
  TransactionType,
} from '../types/finance';
import {
  exportTransactionsToCSV,
  exportTransactionsToExcel,
} from '../utils/importParsers';
import { formatCurrency, formatDateES, formatMonthLabel } from '../utils/formatters';

interface TransactionsViewProps {
  initialCategoryFilter?: string;
  onClearInitialCategory?: () => void;
  onOpenNewTx: () => void;
  onEditTx: (tx: Transaction) => void;
  onOpenImport: () => void;
  onToast: (msg: string) => void;
}

const PAGE_SIZE = 30;

export const TransactionsView: React.FC<TransactionsViewProps> = ({
  initialCategoryFilter,
  onClearInitialCategory,
  onOpenNewTx,
  onEditTx,
  onOpenImport,
  onToast,
}) => {
  const { state, selectedMonth, availableMonths, deleteTransaction } = useFinance();

  const [search, setSearch] = useState('');
  const [monthScope, setMonthScope] = useState<string>('selected'); // 'selected' | 'all' | YYYY-MM
  const [typeFilter, setTypeFilter] = useState<'all' | TransactionType>('all');
  const [accountFilter, setAccountFilter] = useState<string>('all');
  const [categoryFilter, setCategoryFilter] = useState<string>(initialCategoryFilter || 'all');
  const [page, setPage] = useState(1);

  React.useEffect(() => {
    if (initialCategoryFilter) {
      setCategoryFilter(initialCategoryFilter);
      setMonthScope('selected');
      setPage(1);
    }
  }, [initialCategoryFilter]);

  const activeMonthFilter = monthScope === 'selected' ? selectedMonth : monthScope;

  const allCategories = useMemo(() => {
    const set = new Set<string>();
    for (const tx of state.transactions) set.add(tx.category);
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'es'));
  }, [state.transactions]);

  const accountNameMap = useMemo(() => {
    const map: Record<string, string> = {};
    for (const a of state.accounts) map[a.id] = a.name;
    return map;
  }, [state.accounts]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return state.transactions.filter((tx) => {
      if (activeMonthFilter !== 'all' && !tx.date.startsWith(activeMonthFilter)) return false;
      if (typeFilter !== 'all' && tx.type !== typeFilter) return false;
      if (
        accountFilter !== 'all' &&
        tx.accountId !== accountFilter &&
        tx.toAccountId !== accountFilter
      ) {
        return false;
      }
      if (categoryFilter !== 'all' && tx.category !== categoryFilter) return false;
      if (q) {
        const hay = `${tx.concept} ${tx.category} ${tx.subcategory || ''} ${
          tx.notes || ''
        }`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [state.transactions, activeMonthFilter, typeFilter, accountFilter, categoryFilter, search]);

  const totals = useMemo(() => {
    let income = 0;
    let expense = 0;
    let transfer = 0;
    for (const tx of filtered) {
      if (tx.type === 'income') income += tx.amount;
      else if (tx.type === 'expense') expense += tx.amount;
      else transfer += tx.amount;
    }
    return { income, expense, transfer, net: income - expense };
  }, [filtered]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const paginated = filtered.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  const buildExportRows = () =>
    filtered.map((tx) => ({
      Fecha: formatDateES(tx.date),
      Tipo:
        tx.type === 'income' ? 'Ingreso' : tx.type === 'expense' ? 'Gasto' : 'Transferencia',
      Concepto: tx.concept,
      Categoría: tx.category,
      Subcategoría: tx.subcategory || '',
      Cuenta:
        tx.type === 'transfer' && tx.toAccountId
          ? `${accountNameMap[tx.accountId] || ''} → ${accountNameMap[tx.toAccountId] || ''}`
          : accountNameMap[tx.accountId] || '',
      Importe: tx.type === 'expense' ? -tx.amount : tx.amount,
    }));

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-slate-900">Libro de movimientos</h1>
          <p className="text-sm text-slate-500">
            Consulta, filtra, edita o exporta todos tus ingresos, gastos y transferencias.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              exportTransactionsToCSV(buildExportRows());
              onToast('Exportado a CSV correctamente.');
            }}
            disabled={filtered.length === 0}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40"
          >
            <Download className="h-3.5 w-3.5" />
            CSV
          </button>
          <button
            type="button"
            onClick={() => {
              exportTransactionsToExcel(buildExportRows());
              onToast('Exportado a Excel (.xlsx) correctamente.');
            }}
            disabled={filtered.length === 0}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40"
          >
            <Download className="h-3.5 w-3.5" />
            Excel
          </button>
          <button
            type="button"
            onClick={onOpenImport}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
          >
            <Upload className="h-3.5 w-3.5 text-teal-700" />
            Importar
          </button>
          <button
            type="button"
            onClick={onOpenNewTx}
            className="inline-flex items-center gap-1.5 rounded-lg bg-teal-700 px-3.5 py-2 text-xs font-medium text-white hover:bg-teal-800 whitespace-nowrap shrink-0"
          >
            <Plus className="h-3.5 w-3.5" />
            Nuevo movimiento
          </button>
        </div>
      </div>

      {/* Filters bar */}
      <div className="space-y-3 rounded-xl border border-slate-200 bg-white p-4">
        <div className="grid grid-cols-1 gap-3 md:grid-cols-4">
          <div className="relative md:col-span-2">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              placeholder="Buscar por concepto, comercio, categoría o nota..."
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              className="w-full rounded-lg border border-slate-300 py-2 pr-3 pl-9 text-sm text-slate-900 focus:border-teal-600 focus:outline-none"
            />
          </div>

          <select
            value={monthScope}
            onChange={(e) => {
              setMonthScope(e.target.value);
              setPage(1);
            }}
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-800 focus:border-teal-600 focus:outline-none"
          >
            <option value="selected">Mes actual ({formatMonthLabel(selectedMonth)})</option>
            <option value="all">Todo el histórico ({state.transactions.length})</option>
            {availableMonths.map((m) => (
              <option key={m} value={m}>
                {formatMonthLabel(m)}
              </option>
            ))}
          </select>

          <select
            value={accountFilter}
            onChange={(e) => {
              setAccountFilter(e.target.value);
              setPage(1);
            }}
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-800 focus:border-teal-600 focus:outline-none"
          >
            <option value="all">Todas las cuentas</option>
            {state.accounts.map((a) => (
              <option key={a.id} value={a.id}>
                {a.name}
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          {/* Segmented type tabs */}
          <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5 text-xs">
            {(
              [
                { id: 'all', label: 'Todos' },
                { id: 'expense', label: 'Gastos' },
                { id: 'income', label: 'Ingresos' },
                { id: 'transfer', label: 'Transferencias' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  setTypeFilter(tab.id);
                  setPage(1);
                }}
                className={`rounded-md px-3 py-1.5 font-medium transition ${
                  typeFilter === tab.id
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2">
            <select
              value={categoryFilter}
              onChange={(e) => {
                setCategoryFilter(e.target.value);
                if (e.target.value === 'all') onClearInitialCategory?.();
                setPage(1);
              }}
              className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-800 focus:border-teal-600 focus:outline-none"
            >
              <option value="all">Todas las categorías</option>
              {allCategories.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>

            {(search || typeFilter !== 'all' || accountFilter !== 'all' || categoryFilter !== 'all') && (
              <button
                type="button"
                onClick={() => {
                  setSearch('');
                  setTypeFilter('all');
                  setAccountFilter('all');
                  setCategoryFilter('all');
                  onClearInitialCategory?.();
                  setPage(1);
                }}
                className="text-xs font-medium text-teal-700 hover:underline"
              >
                Limpiar filtros
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Filtered totals summary */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-slate-200 bg-white px-5 py-3 text-xs">
        <span className="font-medium text-slate-600">
          {filtered.length} movimientos en esta selección
        </span>
        <div className="flex flex-wrap items-center gap-5">
          <span className="text-slate-500">
            Ingresos:{' '}
            <strong className="num font-semibold text-emerald-700">
              +{formatCurrency(totals.income)}
            </strong>
          </span>
          <span className="text-slate-500">
            Gastos:{' '}
            <strong className="num font-semibold text-rose-700">
              -{formatCurrency(totals.expense)}
            </strong>
          </span>
          <span className="text-slate-500">
            Balance neto:{' '}
            <strong
              className={`num font-semibold ${
                totals.net >= 0 ? 'text-slate-900' : 'text-rose-700'
              }`}
            >
              {formatCurrency(totals.net, true)}
            </strong>
          </span>
        </div>
      </div>

      {/* Data table */}
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
        {paginated.length === 0 ? (
          <div className="px-6 py-12 text-center">
            <p className="text-sm font-medium text-slate-800">
              No se encontraron movimientos con los filtros seleccionados.
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Cambia el mes o importa un extracto bancario en Excel, CSV o TXT.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/80 text-xs text-slate-500">
                  <th className="px-4 py-2.5 font-semibold">Fecha</th>
                  <th className="px-4 py-2.5 font-semibold">Concepto</th>
                  <th className="px-4 py-2.5 font-semibold">Categoría</th>
                  <th className="px-4 py-2.5 font-semibold">Cuenta</th>
                  <th className="px-4 py-2.5 text-right font-semibold">Importe</th>
                  <th className="w-20 px-4 py-2.5 text-right font-semibold">Acciones</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {paginated.map((tx) => (
                  <tr key={tx.id} className="hover:bg-slate-50/70">
                    <td className="num whitespace-nowrap px-4 py-2.5 text-xs text-slate-500">
                      {formatDateES(tx.date)}
                    </td>
                    <td className="max-w-md px-4 py-2.5">
                      <div className="truncate font-medium text-slate-900" title={tx.concept}>
                        {tx.concept}
                      </div>
                      {tx.notes && (
                        <div className="truncate text-xs text-slate-400">{tx.notes}</div>
                      )}
                    </td>
                    <td className="whitespace-nowrap px-4 py-2.5 text-xs text-slate-700">
                      <span className="inline-flex items-center gap-1.5">
                        <span
                          className="h-2 w-2 shrink-0 rounded-xs"
                          style={{
                            backgroundColor: CATEGORY_COLORS[tx.category] || '#64748B',
                          }}
                        />
                        <span>{tx.category}</span>
                        {tx.subcategory && (
                          <span className="text-slate-400">· {tx.subcategory}</span>
                        )}
                      </span>
                    </td>
                    <td className="whitespace-nowrap px-4 py-2.5 text-xs text-slate-600">
                      {tx.type === 'transfer' && tx.toAccountId
                        ? `${accountNameMap[tx.accountId] || '—'} → ${
                            accountNameMap[tx.toAccountId] || '—'
                          }`
                        : accountNameMap[tx.accountId] || '—'}
                    </td>
                    <td
                      className={`num whitespace-nowrap px-4 py-2.5 text-right font-semibold ${
                        tx.type === 'income'
                          ? 'text-emerald-700'
                          : tx.type === 'transfer'
                          ? 'text-slate-600'
                          : 'text-rose-700'
                      }`}
                    >
                      {tx.type === 'income' ? '+' : tx.type === 'expense' ? '-' : '⇄ '}
                      {formatCurrency(tx.amount)}
                    </td>
                    <td className="whitespace-nowrap px-4 py-2.5 text-right">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => onEditTx(tx)}
                          className="rounded p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                          title="Editar"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            deleteTransaction(tx.id);
                            onToast('Movimiento eliminado.');
                          }}
                          className="rounded p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-700"
                          title="Eliminar"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* Pagination */}
        {totalPages > 1 && (
          <div className="flex items-center justify-between border-t border-slate-200 bg-slate-50/70 px-4 py-2.5 text-xs text-slate-600">
            <span>
              Página {safePage} de {totalPages} ({filtered.length} registros)
            </span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={safePage <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="inline-flex items-center gap-1 rounded border border-slate-300 bg-white px-2.5 py-1 font-medium hover:bg-slate-50 disabled:opacity-40"
              >
                <ChevronLeft className="h-3.5 w-3.5" />
                Anterior
              </button>
              <button
                type="button"
                disabled={safePage >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                className="inline-flex items-center gap-1 rounded border border-slate-300 bg-white px-2.5 py-1 font-medium hover:bg-slate-50 disabled:opacity-40"
              >
                Siguiente
                <ChevronRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
