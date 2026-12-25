import React, { useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  FileSpreadsheet,
  FileText,
  Upload,
  X,
  ArrowRightLeft,
  Target,
  SlidersHorizontal,
} from 'lucide-react';
import { useFinance } from '../store/financeStore';
import {
  EXPENSE_CATEGORIES,
  INCOME_CATEGORIES,
  TRANSFER_CATEGORIES,
  Transaction,
} from '../types/finance';
import {
  ColumnMapping,
  ParsedTransactionDraft,
  ParseResult,
  buildDraftsFromMatrix,
  parseExcelImport,
  parseTextImport,
} from '../utils/importParsers';
import { formatCurrency, formatDateES, formatMonthLabel } from '../utils/formatters';

interface ImportModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccessToast: (msg: string) => void;
}

export const ImportModal: React.FC<ImportModalProps> = ({
  isOpen,
  onClose,
  onSuccessToast,
}) => {
  const { state, bulkImportTransactions } = useFinance();
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [targetAccountId, setTargetAccountId] = useState<string>(
    state.accounts[0]?.id || ''
  );
  const [parseResult, setParseResult] = useState<ParseResult | null>(null);
  const [drafts, setDrafts] = useState<ParsedTransactionDraft[]>([]);
  const [mapping, setMapping] = useState<ColumnMapping | null>(null);
  const [showMapper, setShowMapper] = useState(false);
  const [autoLinkTransfers, setAutoLinkTransfers] = useState(true);
  const [autoCreateGoals, setAutoCreateGoals] = useState(true);
  const [isLoading, setIsLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [previewFilter, setPreviewFilter] = useState<'all' | 'new' | 'duplicates'>('all');

  const existingHashes = useMemo(
    () =>
      new Set(
        state.transactions.map((t) => t.importHash).filter(Boolean) as string[]
      ),
    [state.transactions]
  );

  const prepaidAccount = useMemo(
    () => state.accounts.find((a) => a.type === 'prepaid_card'),
    [state.accounts]
  );
  const savingsAccount = useMemo(
    () => state.accounts.find((a) => a.type === 'savings'),
    [state.accounts]
  );

  if (!isOpen) return null;

  const hydrateDrafts = (result: ParseResult) => {
    const marked = result.rows.map((row) => {
      const dup = existingHashes.has(row.importHash);
      return {
        ...row,
        isDuplicate: dup,
        selected: !dup,
      };
    });
    setParseResult(result);
    setDrafts(marked);
    setMapping(result.suggestedMapping || null);
    setShowMapper(Boolean(result.warnings.length > 0 && result.rawHeaders));
  };

  const processFile = async (file: File) => {
    setErrorMsg(null);
    setIsLoading(true);
    try {
      const nameLower = file.name.toLowerCase();
      if (nameLower.endsWith('.xlsx') || nameLower.endsWith('.xls')) {
        const buffer = await file.arrayBuffer();
        const parsed = parseExcelImport(buffer, file.name, targetAccountId);
        hydrateDrafts(parsed);
      } else if (nameLower.endsWith('.csv') || nameLower.endsWith('.txt')) {
        const text = await file.text();
        const parsed = parseTextImport(text, file.name, targetAccountId);
        hydrateDrafts(parsed);
      } else {
        setErrorMsg(
          'Formato no compatible. Selecciona un archivo Excel (.xlsx, .xls), CSV (.csv) o TXT (.txt).'
        );
      }
    } catch {
      setErrorMsg('No se pudo leer el archivo. Comprueba que no esté dañado o protegido.');
    } finally {
      setIsLoading(false);
    }
  };

  const loadSampleFile = async (url: string, fileName: string) => {
    setErrorMsg(null);
    setIsLoading(true);
    try {
      const res = await fetch(url);
      if (!res.ok) throw new Error('Error al cargar archivo de ejemplo');
      const text = await res.text();
      const parsed = parseTextImport(text, fileName, targetAccountId);
      hydrateDrafts(parsed);
    } catch {
      setErrorMsg('No se pudo cargar el archivo de ejemplo adjunto.');
    } finally {
      setIsLoading(false);
    }
  };

  const handleApplyMapping = (nextMapping: ColumnMapping) => {
    setMapping(nextMapping);
    if (!parseResult?.rawRows) return;
    const rebuilt = buildDraftsFromMatrix(
      parseResult.rawRows,
      nextMapping,
      targetAccountId
    );
    const marked = rebuilt.rows.map((r) => {
      const dup = existingHashes.has(r.importHash);
      return { ...r, isDuplicate: dup, selected: !dup };
    });
    setDrafts(marked);
    setParseResult({
      ...parseResult,
      rows: rebuilt.rows,
      detectedGoals: rebuilt.detectedGoals,
      detectedCounterparts: rebuilt.detectedCounterparts,
      warnings: [],
    });
  };

  const summary = useMemo(() => {
    let selectedCount = 0;
    let duplicateCount = 0;
    let totalIncome = 0;
    let totalExpense = 0;
    let totalTransfer = 0;

    for (const r of drafts) {
      if (r.isDuplicate) duplicateCount++;
      if (!r.selected) continue;
      selectedCount++;
      if (r.type === 'income') totalIncome += r.amount;
      else if (r.type === 'expense') totalExpense += r.amount;
      else totalTransfer += r.amount;
    }

    return { selectedCount, duplicateCount, totalIncome, totalExpense, totalTransfer };
  }, [drafts]);

  const visibleDrafts = useMemo(() => {
    const filtered = drafts.filter((d) => {
      if (previewFilter === 'new') return !d.isDuplicate;
      if (previewFilter === 'duplicates') return Boolean(d.isDuplicate);
      return true;
    });
    return filtered.slice(0, 120);
  }, [drafts, previewFilter]);

  const handleConfirmImport = () => {
    const selectedRows = drafts.filter((d) => d.selected);
    if (selectedRows.length === 0) return;

    const liabilitiesByKeyword = state.liabilities.filter((l) => l.matchKeyword);

    const payload: Omit<Transaction, 'id'>[] = selectedRows.map((row) => {
      let toAccountId: string | undefined;
      if (autoLinkTransfers && row.type === 'transfer') {
        const targetLower = (row.detectedTransferTarget || '').toLowerCase();
        if (targetLower.includes('prepago') && prepaidAccount && prepaidAccount.id !== targetAccountId) {
          toAccountId = prepaidAccount.id;
        } else if (
          (targetLower.includes('ahorro') || targetLower.includes('hucha')) &&
          savingsAccount &&
          savingsAccount.id !== targetAccountId
        ) {
          toAccountId = savingsAccount.id;
        }
      }

      let liabilityId: string | undefined;
      if (row.detectedLiabilityKeyword) {
        const matchedLiab = liabilitiesByKeyword.find(
          (l) =>
            l.matchKeyword &&
            row.detectedLiabilityKeyword?.toLowerCase().includes(l.matchKeyword.toLowerCase())
        );
        if (matchedLiab) liabilityId = matchedLiab.id;
      }

      return {
        date: row.date,
        valueDate: row.valueDate,
        concept: row.concept,
        amount: row.amount,
        type: row.type,
        category: row.category,
        subcategory: row.subcategory,
        accountId: targetAccountId,
        toAccountId,
        liabilityId,
        importHash: row.importHash,
      };
    });

    const res = bulkImportTransactions(payload, {
      newGoals: autoCreateGoals ? parseResult?.detectedGoals : [],
      switchToLatestMonth: true,
    });

    const monthHint = res.latestMonth ? ` (${formatMonthLabel(res.latestMonth)})` : '';
    onSuccessToast(
      `Se importaron ${res.imported} movimientos${monthHint}${
        res.skippedDuplicates > 0 ? ` · ${res.skippedDuplicates} duplicados omitidos` : ''
      }.`
    );
    resetAndClose();
  };

  const resetAndClose = () => {
    setParseResult(null);
    setDrafts([]);
    setErrorMsg(null);
    setShowMapper(false);
    onClose();
  };

  const updateRowCategory = (tempId: string, newCat: string) => {
    setDrafts((prev) =>
      prev.map((r) => (r.tempId === tempId ? { ...r, category: newCat } : r))
    );
  };

  const toggleRowSelection = (tempId: string) => {
    setDrafts((prev) =>
      prev.map((r) => (r.tempId === tempId ? { ...r, selected: !r.selected } : r))
    );
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-[1px]">
      <div className="flex max-h-[92vh] w-full max-w-5xl flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
          <div>
            <h2 className="text-lg font-semibold text-slate-900">
              Importación masiva de movimientos
            </h2>
            <p className="text-sm text-slate-500">
              Compatible con Excel (.xlsx, .xls), extractos bancarios CSV (;) y archivos tabulados TXT.
            </p>
          </div>
          <button
            onClick={resetAndClose}
            className="rounded-lg p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
            aria-label="Cerrar"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-6 py-5">
          {/* Account destination selector */}
          <div className="mb-5 grid grid-cols-1 gap-4 rounded-lg border border-slate-200 bg-slate-50/70 p-4 sm:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-600">
                Cuenta o tarjeta de destino
              </label>
              <select
                value={targetAccountId}
                onChange={(e) => setTargetAccountId(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/15"
              >
                {state.accounts.map((acc) => (
                  <option key={acc.id} value={acc.id}>
                    {acc.name} {acc.last4 ? `(••${acc.last4})` : ''}
                  </option>
                ))}
              </select>
            </div>
            <div className="flex flex-col justify-center gap-2 text-xs text-slate-600">
              <label className="flex cursor-pointer items-center gap-2">
                <input
                  type="checkbox"
                  checked={autoLinkTransfers}
                  onChange={(e) => setAutoLinkTransfers(e.target.checked)}
                  className="h-4 w-4 rounded border-slate-300 text-teal-700 focus:ring-teal-600"
                />
                <span>
                  Vincular recargas prepago y traspasos de ahorro con cuentas internas
                </span>
              </label>
              <label className="flex cursor-pointer items-center gap-2">
                <input
                  type="checkbox"
                  checked={autoCreateGoals}
                  onChange={(e) => setAutoCreateGoals(e.target.checked)}
                  className="h-4 w-4 rounded border-slate-300 text-teal-700 focus:ring-teal-600"
                />
                <span>
                  Crear o actualizar metas de ahorro (huchas) detectadas en el extracto
                </span>
              </label>
            </div>
          </div>

          {errorMsg && (
            <div className="mb-4 flex items-center gap-2.5 rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          {!parseResult ? (
            <div className="space-y-5">
              {/* Dropzone */}
              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  setIsDragging(true);
                }}
                onDragLeave={() => setIsDragging(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setIsDragging(false);
                  const file = e.dataTransfer.files?.[0];
                  if (file) processFile(file);
                }}
                onClick={() => fileInputRef.current?.click()}
                className={`flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed px-6 py-10 text-center transition-colors ${
                  isDragging
                    ? 'border-teal-600 bg-teal-50/50'
                    : 'border-slate-300 bg-white hover:border-teal-500 hover:bg-slate-50/60'
                }`}
              >
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".xlsx,.xls,.csv,.txt"
                  className="hidden"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) processFile(file);
                    e.target.value = '';
                  }}
                />
                <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-lg border border-slate-200 bg-slate-50 text-teal-700">
                  <Upload className="h-5 w-5" />
                </div>
                <p className="text-sm font-semibold text-slate-900">
                  {isLoading
                    ? 'Analizando movimientos...'
                    : 'Arrastra tu archivo aquí o haz clic para seleccionarlo'}
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  Soporta Excel (.xlsx, .xls), CSV bancario español (;) y exportaciones tabuladas (.txt)
                </p>
              </div>

              {/* Direct loaders for the two user-provided sample files */}
              <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-4">
                <p className="mb-3 text-xs font-semibold uppercase tracking-wide text-slate-600">
                  Cargar archivos de ejemplo adjuntos (1 clic)
                </p>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <button
                    type="button"
                    disabled={isLoading}
                    onClick={() =>
                      loadSampleFile(
                        '/assets/aistudio/HISTORICO_JULIO_7e6abe37.csv',
                        'HISTORICO JULIO.csv'
                      )
                    }
                    className="flex items-start gap-3 rounded-lg border border-slate-200 bg-white p-3.5 text-left transition hover:border-teal-600 hover:bg-teal-50/30 disabled:opacity-50"
                  >
                    <FileSpreadsheet className="mt-0.5 h-5 w-5 shrink-0 text-teal-700" />
                    <div>
                      <div className="text-sm font-semibold text-slate-900">
                        HISTORICO JULIO.csv
                      </div>
                      <div className="mt-0.5 text-xs text-slate-500">
                        Extracto bancario español (;) · 714 movimientos · Auto-clasificación de nómina, hipoteca, recibos y huchas
                      </div>
                    </div>
                  </button>

                  <button
                    type="button"
                    disabled={isLoading}
                    onClick={() =>
                      loadSampleFile(
                        '/assets/aistudio/Julio_8decbe87.txt',
                        'Julio.txt'
                      )
                    }
                    className="flex items-start gap-3 rounded-lg border border-slate-200 bg-white p-3.5 text-left transition hover:border-teal-600 hover:bg-teal-50/30 disabled:opacity-50"
                  >
                    <FileText className="mt-0.5 h-5 w-5 shrink-0 text-slate-700" />
                    <div>
                      <div className="text-sm font-semibold text-slate-900">
                        Julio.txt
                      </div>
                      <div className="mt-0.5 text-xs text-slate-500">
                        Exportación tabulada con categorías y subcategorías · Histórico multianual completo
                      </div>
                    </div>
                  </button>
                </div>
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              {/* Detected summary strip */}
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-200 bg-slate-50 px-4 py-3">
                <div className="flex items-center gap-3">
                  <CheckCircle2 className="h-5 w-5 text-emerald-700" />
                  <div>
                    <div className="text-sm font-semibold text-slate-900">
                      {parseResult.fileName}
                    </div>
                    <div className="text-xs text-slate-500">
                      {parseResult.formatLabel} · {drafts.length} filas leídas
                      {parseResult.detectedAccountName
                        ? ` · Cuenta origen: ${parseResult.detectedAccountName}`
                        : ''}
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  {parseResult.rawHeaders && (
                    <button
                      type="button"
                      onClick={() => setShowMapper((v) => !v)}
                      className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                    >
                      <SlidersHorizontal className="h-3.5 w-3.5" />
                      Mapear columnas
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setParseResult(null);
                      setDrafts([]);
                    }}
                    className="rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                  >
                    Cambiar archivo
                  </button>
                </div>
              </div>

              {/* Optional Column Mapper for generic CSV/Excel */}
              {showMapper && parseResult.rawHeaders && mapping && (
                <div className="rounded-lg border border-amber-200 bg-amber-50/70 p-4">
                  <p className="mb-3 text-xs font-semibold uppercase tracking-wide text-amber-900">
                    Mapeo manual de columnas
                  </p>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                    <div>
                      <label className="mb-1 block text-xs font-medium text-slate-700">
                        Columna Fecha
                      </label>
                      <select
                        value={mapping.dateCol}
                        onChange={(e) =>
                          handleApplyMapping({ ...mapping, dateCol: Number(e.target.value) })
                        }
                        className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                      >
                        {parseResult.rawHeaders.map((h, i) => (
                          <option key={i} value={i}>
                            {i + 1}. {h}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-medium text-slate-700">
                        Columna Concepto
                      </label>
                      <select
                        value={mapping.conceptCol}
                        onChange={(e) =>
                          handleApplyMapping({ ...mapping, conceptCol: Number(e.target.value) })
                        }
                        className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                      >
                        {parseResult.rawHeaders.map((h, i) => (
                          <option key={i} value={i}>
                            {i + 1}. {h}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-medium text-slate-700">
                        Columna Importe
                      </label>
                      <select
                        value={mapping.amountCol}
                        onChange={(e) =>
                          handleApplyMapping({ ...mapping, amountCol: Number(e.target.value) })
                        }
                        className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                      >
                        {parseResult.rawHeaders.map((h, i) => (
                          <option key={i} value={i}>
                            {i + 1}. {h}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                </div>
              )}

              {/* KPI Totals */}
              <div className="grid grid-cols-2 divide-x divide-slate-200 rounded-lg border border-slate-200 bg-white sm:grid-cols-4">
                <div className="p-3.5">
                  <div className="text-xs text-slate-500">Seleccionados</div>
                  <div className="num mt-0.5 text-base font-semibold text-slate-900">
                    {summary.selectedCount}{' '}
                    <span className="font-sans text-xs font-normal text-slate-400">
                      ({summary.duplicateCount} dup.)
                    </span>
                  </div>
                </div>
                <div className="p-3.5">
                  <div className="text-xs text-slate-500">Ingresos</div>
                  <div className="num mt-0.5 text-base font-semibold text-emerald-700">
                    +{formatCurrency(summary.totalIncome)}
                  </div>
                </div>
                <div className="p-3.5">
                  <div className="text-xs text-slate-500">Gastos</div>
                  <div className="num mt-0.5 text-base font-semibold text-rose-700">
                    -{formatCurrency(summary.totalExpense)}
                  </div>
                </div>
                <div className="p-3.5">
                  <div className="text-xs text-slate-500">Traspasos / Ahorro</div>
                  <div className="num mt-0.5 text-base font-semibold text-slate-700">
                    {formatCurrency(summary.totalTransfer)}
                  </div>
                </div>
              </div>

              {/* Smart detections bar */}
              {(parseResult.detectedGoals.length > 0 ||
                parseResult.detectedCounterparts.length > 0) && (
                <div className="flex flex-wrap items-center gap-x-6 gap-y-2 rounded-lg border border-teal-200 bg-teal-50/50 px-4 py-2.5 text-xs text-teal-950">
                  {parseResult.detectedGoals.length > 0 && (
                    <div className="flex items-center gap-1.5">
                      <Target className="h-3.5 w-3.5 text-teal-700" />
                      <span className="font-semibold">Metas detectadas:</span>
                      <span>{parseResult.detectedGoals.join(' · ')}</span>
                    </div>
                  )}
                  {parseResult.detectedCounterparts.length > 0 && (
                    <div className="flex items-center gap-1.5">
                      <ArrowRightLeft className="h-3.5 w-3.5 text-teal-700" />
                      <span className="font-semibold">Traspasos detectados:</span>
                      <span>{parseResult.detectedCounterparts.join(' · ')}</span>
                    </div>
                  )}
                </div>
              )}

              {/* Preview filter tabs */}
              <div className="flex items-center justify-between">
                <div className="inline-flex rounded-md border border-slate-200 bg-slate-50 p-0.5 text-xs">
                  {(['all', 'new', 'duplicates'] as const).map((tab) => (
                    <button
                      key={tab}
                      type="button"
                      onClick={() => setPreviewFilter(tab)}
                      className={`rounded px-2.5 py-1 font-medium transition ${
                        previewFilter === tab
                          ? 'bg-white text-slate-900 shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {tab === 'all'
                        ? `Todos (${drafts.length})`
                        : tab === 'new'
                        ? `Nuevos (${drafts.length - summary.duplicateCount})`
                        : `Duplicados (${summary.duplicateCount})`}
                    </button>
                  ))}
                </div>
                {drafts.length > 120 && (
                  <span className="text-xs text-slate-500">
                    Mostrando primeros 120 de {drafts.length} registros
                  </span>
                )}
              </div>

              {/* Preview table */}
              <div className="overflow-x-auto rounded-lg border border-slate-200">
                <table className="w-full border-collapse text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50 text-slate-600">
                      <th className="w-9 px-3 py-2.5 text-center">Inc.</th>
                      <th className="px-3 py-2.5 font-semibold">Fecha</th>
                      <th className="px-3 py-2.5 font-semibold">Concepto</th>
                      <th className="px-3 py-2.5 font-semibold">Categoría</th>
                      <th className="px-3 py-2.5 text-right font-semibold">Importe</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {visibleDrafts.map((row) => {
                      const cats =
                        row.type === 'income'
                          ? INCOME_CATEGORIES
                          : row.type === 'transfer'
                          ? TRANSFER_CATEGORIES
                          : EXPENSE_CATEGORIES;

                      return (
                        <tr
                          key={row.tempId}
                          className={
                            row.isDuplicate
                              ? 'bg-slate-50/80 text-slate-400'
                              : 'hover:bg-slate-50/70'
                          }
                        >
                          <td className="px-3 py-2 text-center">
                            <input
                              type="checkbox"
                              checked={row.selected}
                              onChange={() => toggleRowSelection(row.tempId)}
                              className="h-3.5 w-3.5 rounded border-slate-300 text-teal-700"
                            />
                          </td>
                          <td className="num whitespace-nowrap px-3 py-2 text-slate-600">
                            {formatDateES(row.date)}
                          </td>
                          <td className="max-w-xs truncate px-3 py-2 font-medium text-slate-800">
                            {row.concept}
                            {row.isDuplicate && (
                              <span className="ml-2 font-normal text-amber-700">
                                · Duplicado
                              </span>
                            )}
                          </td>
                          <td className="px-3 py-2">
                            <select
                              value={row.category}
                              onChange={(e) => updateRowCategory(row.tempId, e.target.value)}
                              className="max-w-[190px] rounded border border-slate-200 bg-white px-2 py-1 text-xs text-slate-700 focus:border-teal-600 focus:outline-none"
                            >
                              {!cats.includes(row.category as never) && (
                                <option value={row.category}>{row.category}</option>
                              )}
                              {cats.map((c) => (
                                <option key={c} value={c}>
                                  {c}
                                </option>
                              ))}
                            </select>
                          </td>
                          <td
                            className={`num whitespace-nowrap px-3 py-2 text-right font-semibold ${
                              row.type === 'income'
                                ? 'text-emerald-700'
                                : row.type === 'transfer'
                                ? 'text-slate-600'
                                : 'text-rose-700'
                            }`}
                          >
                            {row.type === 'income' ? '+' : row.type === 'expense' ? '-' : '⇄ '}
                            {formatCurrency(row.amount)}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between border-t border-slate-200 bg-slate-50 px-6 py-3.5">
          <span className="text-xs text-slate-500">
            Los movimientos duplicados se detectan y omiten automáticamente.
          </span>
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={resetAndClose}
              className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Cancelar
            </button>
            <button
              type="button"
              disabled={!parseResult || summary.selectedCount === 0}
              onClick={handleConfirmImport}
              className="rounded-lg bg-teal-700 px-4 py-2 text-sm font-medium text-white transition hover:bg-teal-800 disabled:cursor-not-allowed disabled:opacity-50"
            >
              Importar {summary.selectedCount > 0 ? `${summary.selectedCount} movimientos` : ''}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
