import * as XLSX from 'xlsx';
import { TransactionType } from '../types/finance';
import { computeImportHash } from './formatters';

export type ImportFileFormat =
  | 'spanish_bank_csv'
  | 'moneydance_txt'
  | 'excel'
  | 'generic_delimited';

export interface ParsedTransactionDraft {
  tempId: string;
  date: string; // YYYY-MM-DD
  valueDate?: string;
  concept: string;
  amount: number; // Always positive
  type: TransactionType;
  category: string;
  subcategory?: string;
  detectedTransferTarget?: string; // e.g., 'Tarjeta prepago', 'Hucha'
  detectedGoalName?: string; // e.g., 'Verano', 'Feria Del Libro'
  detectedCardLast4?: string;
  detectedLiabilityKeyword?: string;
  runningBalance?: number;
  importHash: string;
  isDuplicate?: boolean;
  selected: boolean;
}

export interface ColumnMapping {
  dateCol: number;
  conceptCol: number;
  amountCol: number;
  valueDateCol?: number;
  categoryCol?: number;
  balanceCol?: number;
}

export interface ParseResult {
  format: ImportFileFormat;
  formatLabel: string;
  fileName: string;
  detectedAccountName?: string;
  detectedStartBalance?: number;
  rows: ParsedTransactionDraft[];
  detectedGoals: string[];
  detectedCounterparts: string[];
  warnings: string[];
  // For manual column mapping fallback (generic CSV/Excel)
  rawHeaders?: string[];
  rawRows?: string[][];
  suggestedMapping?: ColumnMapping;
  sheetNames?: string[];
}

/**
 * Normalize Spanish/European or US number strings to JS number.
 */
export function parseLocalizedNumber(raw: unknown): number | null {
  if (typeof raw === 'number') {
    return Number.isFinite(raw) ? raw : null;
  }
  if (raw === null || raw === undefined) return null;
  let str = String(raw)
    .replace(/\u00A0/g, '')
    .replace(/[€$£\s]/g, '')
    .trim();
  if (!str) return null;

  const hasComma = str.includes(',');
  const hasDot = str.includes('.');

  if (hasComma && hasDot) {
    // Check which one is the decimal separator (the rightmost one)
    if (str.lastIndexOf(',') > str.lastIndexOf('.')) {
      // European: 1.234,56
      str = str.replace(/\./g, '').replace(',', '.');
    } else {
      // US: 1,234.56
      str = str.replace(/,/g, '');
    }
  } else if (hasComma) {
    // Could be decimal comma (-7,85) or thousands separator (1,234)
    const parts = str.split(',');
    if (parts.length === 2 && parts[1].length <= 2) {
      str = str.replace(',', '.');
    } else if (parts.length === 2 && parts[1].length === 3 && parts[0].replace('-', '').length <= 3) {
      // Ambiguous; in Spanish bank files comma is almost always decimal unless 3 digits after comma
      str = str.replace(',', '');
    } else {
      str = str.replace(/,/g, '');
    }
  } else if (hasDot) {
    const parts = str.split('.');
    if (parts.length > 2) {
      // Multiple dots -> thousands separators
      str = str.replace(/\./g, '');
    }
  }

  const parsed = Number(str);
  return Number.isFinite(parsed) ? parsed : null;
}

/**
 * Parse various date representations (DD/MM/YYYY, YYYY.MM.DD, YYYY-MM-DD, Excel serial).
 */
export function parseFlexibleDate(raw: unknown): string | null {
  if (raw === null || raw === undefined || raw === '') return null;

  if (typeof raw === 'number' && raw > 20000 && raw < 80000) {
    // Excel serial date
    const utcDays = Math.floor(raw - 25569);
    const d = new Date(utcDays * 86400 * 1000);
    if (!Number.isNaN(d.getTime())) {
      const y = d.getUTCFullYear();
      const m = String(d.getUTCMonth() + 1).padStart(2, '0');
      const day = String(d.getUTCDate()).padStart(2, '0');
      return `${y}-${m}-${day}`;
    }
  }

  if (raw instanceof Date && !Number.isNaN(raw.getTime())) {
    const y = raw.getFullYear();
    const m = String(raw.getMonth() + 1).padStart(2, '0');
    const day = String(raw.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  }

  const str = String(raw).trim();
  if (!str || str === '-') return null;

  // YYYY.MM.DD or YYYY-MM-DD or YYYY/MM/DD
  let match = str.match(/^(\d{4})[.\-/](\d{1,2})[.\-/](\d{1,2})/);
  if (match) {
    const [, y, m, d] = match;
    return `${y}-${m.padStart(2, '0')}-${d.padStart(2, '0')}`;
  }

  // DD/MM/YYYY or DD-MM-YYYY or DD.MM.YYYY
  match = str.match(/^(\d{1,2})[.\-/](\d{1,2})[.\-/](\d{2,4})/);
  if (match) {
    const [, d, m, rawY] = match;
    const y = rawY.length === 2 ? `20${rawY}` : rawY;
    const monthNum = Number(m);
    const dayNum = Number(d);
    if (monthNum >= 1 && monthNum <= 12 && dayNum >= 1 && dayNum <= 31) {
      return `${y}-${m.padStart(2, '0')}-${d.padStart(2, '0')}`;
    }
  }

  return null;
}

/**
 * Map Moneydance categories (e.g., "Alimentación:Mercadona", "Financiaciones:Hipoteca")
 * into our canonical Spanish categories while preserving the subcategory.
 */
function normalizeMoneydanceCategory(
  rawCat: string,
  signedAmount: number
): {
  type: TransactionType;
  category: string;
  subcategory?: string;
  detectedTransferTarget?: string;
  detectedGoalName?: string;
  detectedLiabilityKeyword?: string;
} {
  const trimmed = rawCat.trim();
  const lower = trimmed.toLowerCase();

  // Check counterpart accounts (no colon, matching known accounts/piggy banks)
  if (!trimmed.includes(':')) {
    if (lower.includes('prepago')) {
      return {
        type: 'transfer',
        category: 'Recarga tarjeta prepago',
        detectedTransferTarget: 'Tarjeta prepago',
      };
    }
    if (lower === 'hucha' || lower.includes('ahorro')) {
      return {
        type: 'transfer',
        category: 'Aportación a meta',
        detectedTransferTarget: 'Cuenta Ahorro / Hucha',
        detectedGoalName: trimmed === 'Hucha' ? 'Hucha General' : trimmed,
      };
    }
    if (lower === 'initial balance') {
      return {
        type: signedAmount >= 0 ? 'income' : 'expense',
        category: signedAmount >= 0 ? 'Otros Ingresos' : 'Varios',
        subcategory: 'Saldo / Ajuste',
      };
    }
    if (lower === 'rosa' || lower.includes('cuenta') || lower.includes('tarjeta')) {
      return {
        type: signedAmount >= 0 ? 'income' : 'transfer',
        category: signedAmount >= 0 ? 'Transferencias Recibidas' : 'Traspaso entre cuentas',
        detectedTransferTarget: trimmed,
      };
    }
  }

  const [parentRaw, ...rest] = trimmed.split(':');
  const parent = parentRaw.trim().toLowerCase();
  const sub = rest.join(':').trim() || undefined;
  const subLower = (sub || '').toLowerCase();

  if (signedAmount > 0) {
    if (parent.includes('salar') || parent.includes('nomina') || parent.includes('nómina')) {
      return { type: 'income', category: 'Nómina y Salarios', subcategory: sub };
    }
    if (parent.includes('transfer')) {
      return { type: 'income', category: 'Transferencias Recibidas', subcategory: sub };
    }
    return { type: 'income', category: 'Otros Ingresos', subcategory: sub || parentRaw.trim() };
  }

  if (parent.includes('aliment')) {
    return { type: 'expense', category: 'Alimentación', subcategory: sub };
  }
  if (parent.includes('hipotec') || subLower.includes('hipotec') || parent.includes('vivienda') || parent.includes('casa')) {
    return {
      type: 'expense',
      category: 'Hipoteca y Vivienda',
      subcategory: sub,
      detectedLiabilityKeyword: subLower.includes('hipotec') ? 'hipoteca' : undefined,
    };
  }
  if (parent.includes('financ') || parent.includes('prestam') || parent.includes('préstam')) {
    return {
      type: 'expense',
      category: 'Financiaciones y Préstamos',
      subcategory: sub,
      detectedLiabilityKeyword: subLower.includes('coche') ? 'volkswagen' : undefined,
    };
  }
  if (parent.includes('recib') || parent.includes('suministr') || parent.includes('luz') || parent.includes('agua')) {
    return { type: 'expense', category: 'Recibos y Suministros', subcategory: sub };
  }
  if (parent.includes('coche') || parent.includes('transport') || parent.includes('vehicul')) {
    return { type: 'expense', category: 'Transporte y Coche', subcategory: sub };
  }
  if (parent.includes('suscrip')) {
    return { type: 'expense', category: 'Suscripciones', subcategory: sub };
  }
  if (parent.includes('seguro')) {
    return { type: 'expense', category: 'Seguros', subcategory: sub };
  }
  if (parent.includes('salud') || parent.includes('farmac') || subLower.includes('fisio')) {
    return { type: 'expense', category: 'Salud y Farmacia', subcategory: sub };
  }
  if (parent.includes('ocio') || parent.includes('cultura') || subLower.includes('regalo')) {
    return { type: 'expense', category: 'Ocio y Cultura', subcategory: sub };
  }
  if (parent.includes('impuest') || parent.includes('ibi') || parent.includes('tasa')) {
    return { type: 'expense', category: 'Impuestos y Tasas', subcategory: sub };
  }
  if (parent.includes('compra') || parent.includes('hogar') || parent.includes('ropa')) {
    return { type: 'expense', category: 'Compras y Hogar', subcategory: sub };
  }

  return {
    type: 'expense',
    category: 'Varios',
    subcategory: sub || parentRaw.trim() || undefined,
  };
}

/**
 * Rule-based smart categorization for Spanish bank statements (Santander, BBVA, Caixa, ING, etc.)
 */
export function autoClassifyBankConcept(
  concept: string,
  signedAmount: number
): {
  type: TransactionType;
  category: string;
  subcategory?: string;
  detectedTransferTarget?: string;
  detectedGoalName?: string;
  detectedCardLast4?: string;
  detectedLiabilityKeyword?: string;
} {
  const c = concept.trim();
  const lower = c
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');

  // Extract card last 4 digits if present
  const cardMatch = c.match(/(?:Tarj\.?\s*:\*?|Tarjeta\s+)\d*(\d{4})\b/i);
  const detectedCardLast4 = cardMatch ? cardMatch[1] : undefined;

  // Savings goal / Hucha transfers: "Traspaso: Ahorro Hucha Objetivo: Verano"
  const goalMatch = c.match(/Ahorro\s+Hucha\s+Objetivo:\s*(.+)$/i);
  if (goalMatch || lower.includes('ahorro hucha')) {
    const goalName = goalMatch ? goalMatch[1].trim() : 'Hucha General';
    return {
      type: 'transfer',
      category: 'Aportación a meta',
      subcategory: goalName,
      detectedTransferTarget: 'Cuenta Ahorro / Hucha',
      detectedGoalName: goalName,
      detectedCardLast4,
    };
  }

  // Prepaid card top-ups
  if (lower.includes('recarga de saldo en tarjeta prepago') || lower.includes('tarjeta prepago')) {
    return {
      type: 'transfer',
      category: 'Recarga tarjeta prepago',
      subcategory: 'Recarga prepago',
      detectedTransferTarget: 'Tarjeta prepago',
      detectedCardLast4,
    };
  }

  // Positive amounts (Incomes)
  if (signedAmount > 0) {
    if (lower.includes('nomina') || lower.includes('salario') || lower.includes('seat motor')) {
      return {
        type: 'income',
        category: 'Nómina y Salarios',
        subcategory: 'Nómina mensual',
        detectedCardLast4,
      };
    }
    if (lower.includes('bizum')) {
      return {
        type: 'income',
        category: 'Bizum y Reembolsos',
        subcategory: 'Bizum recibido',
        detectedCardLast4,
      };
    }
    if (lower.includes('transferencia') || lower.includes('traspaso')) {
      return {
        type: 'income',
        category: 'Transferencias Recibidas',
        detectedCardLast4,
      };
    }
    return {
      type: 'income',
      category: 'Otros Ingresos',
      detectedCardLast4,
    };
  }

  // Mortgage / Loan periodic settlement
  if (lower.includes('liquidacion periodica prestamo') || lower.includes('hipoteca')) {
    return {
      type: 'expense',
      category: 'Hipoteca y Vivienda',
      subcategory: 'Cuota hipoteca',
      detectedLiabilityKeyword: 'hipoteca',
      detectedCardLast4,
    };
  }

  // Community fees / HOA
  if (lower.includes('residencial') || lower.includes('comunidad') || lower.includes('ateinsa')) {
    return {
      type: 'expense',
      category: 'Hipoteca y Vivienda',
      subcategory: 'Comunidad',
      detectedCardLast4,
    };
  }

  // Financing & Car Loans
  if (lower.includes('volkswagen bank') || lower.includes('cuota coche')) {
    return {
      type: 'expense',
      category: 'Financiaciones y Préstamos',
      subcategory: 'Cuota coche',
      detectedLiabilityKeyword: 'volkswagen',
      detectedCardLast4,
    };
  }
  if (lower.includes('financiera el corte ingles') || lower.includes('cofidis') || lower.includes('cetelem')) {
    return {
      type: 'expense',
      category: 'Financiaciones y Préstamos',
      subcategory: 'Financiación',
      detectedLiabilityKeyword: 'financiera',
      detectedCardLast4,
    };
  }

  // Utilities & Bills
  if (
    lower.includes('naturgy') ||
    lower.includes('gas power') ||
    lower.includes('iberdrola') ||
    lower.includes('endesa') ||
    lower.includes('canal de isabel') ||
    lower.includes('telefonica') ||
    lower.includes('movistar') ||
    lower.includes('vodafone') ||
    lower.includes('orange') ||
    lower.includes('digi') ||
    lower.includes('prosegur')
  ) {
    let sub = 'Suministros';
    if (lower.includes('naturgy') || lower.includes('gas power') || lower.includes('iberdrola')) sub = 'Luz y Gas';
    else if (lower.includes('canal de isabel')) sub = 'Agua';
    else if (lower.includes('telefonica') || lower.includes('movistar')) sub = 'Telecomunicaciones';
    return {
      type: 'expense',
      category: 'Recibos y Suministros',
      subcategory: sub,
      detectedCardLast4,
    };
  }

  // Insurance
  if (lower.includes('mapfre') || lower.includes('mutua') || lower.includes('axa') || lower.includes('seguro')) {
    return {
      type: 'expense',
      category: 'Seguros',
      subcategory: 'Póliza mensual',
      detectedCardLast4,
    };
  }

  // Taxes / Municipal
  if (lower.includes('ayuntamiento') || lower.includes('ibi') || lower.includes('agencia tributaria') || lower.includes('hacienda')) {
    return {
      type: 'expense',
      category: 'Impuestos y Tasas',
      subcategory: lower.includes('ibi') ? 'IBI' : 'Impuestos',
      detectedCardLast4,
    };
  }

  // Supermarkets / Groceries
  if (
    lower.includes('mercadona') ||
    lower.includes('carref') ||
    lower.includes('lidl') ||
    lower.includes('aldi') ||
    lower.includes('alcampo') ||
    lower.includes('ahorramas') ||
    lower.includes('dia ') ||
    lower.includes('collado selecci') ||
    lower.includes('supermercado') ||
    lower.includes('fruteria') ||
    lower.includes('carniceria')
  ) {
    let sub = 'Supermercado';
    if (lower.includes('mercadona')) sub = 'Mercadona';
    else if (lower.includes('carref')) sub = 'Carrefour';
    else if (lower.includes('collado')) sub = 'Mercado';
    return {
      type: 'expense',
      category: 'Alimentación',
      subcategory: sub,
      detectedCardLast4,
    };
  }

  // Restaurants & Coffee
  if (
    lower.includes('bar ') ||
    lower.includes('cafeteria') ||
    lower.includes('mc donalds') ||
    lower.includes('burger') ||
    lower.includes('restaurante') ||
    lower.includes('arbitrade') ||
    lower.includes('starbucks') ||
    lower.includes('vips') ||
    lower.includes('telepizza')
  ) {
    return {
      type: 'expense',
      category: 'Restauración y Cafés',
      detectedCardLast4,
    };
  }

  // Health & Pharmacy
  if (
    lower.includes('farmacia') ||
    lower.includes('fcia.') ||
    lower.includes('hospital') ||
    lower.includes('clinic') ||
    lower.includes('dental') ||
    lower.includes('optica') ||
    lower.includes('fisio')
  ) {
    return {
      type: 'expense',
      category: 'Salud y Farmacia',
      detectedCardLast4,
    };
  }

  // Transport & Car
  if (
    lower.includes('renfe') ||
    lower.includes('metro') ||
    lower.includes('parking') ||
    lower.includes('e. s.') ||
    lower.includes('e.s.') ||
    lower.includes('repsol') ||
    lower.includes('cepsa') ||
    lower.includes('galp') ||
    lower.includes('gasolin') ||
    lower.includes('peaje') ||
    lower.includes('uber') ||
    lower.includes('cabify') ||
    lower.includes('taller')
  ) {
    return {
      type: 'expense',
      category: 'Transporte y Coche',
      detectedCardLast4,
    };
  }

  // Subscriptions & Gym
  if (
    lower.includes('spotify') ||
    lower.includes('netflix') ||
    lower.includes('hbo') ||
    lower.includes('disney') ||
    lower.includes('amazon prime') ||
    lower.includes('fitness') ||
    lower.includes('gym') ||
    lower.includes('suscrip') ||
    lower.includes('apple.com') ||
    lower.includes('google')
  ) {
    return {
      type: 'expense',
      category: 'Suscripciones',
      detectedCardLast4,
    };
  }

  // Shopping & Home
  if (
    lower.includes('el corte ingles') ||
    lower.includes('leroy merlin') ||
    lower.includes('ikea') ||
    lower.includes('amazon') ||
    lower.includes('zara') ||
    lower.includes('decathlon') ||
    lower.includes('mediamarkt') ||
    lower.includes('shopping')
  ) {
    return {
      type: 'expense',
      category: 'Compras y Hogar',
      detectedCardLast4,
    };
  }

  // Leisure & Games
  if (
    lower.includes('juegos') ||
    lower.includes('cine') ||
    lower.includes('teatro') ||
    lower.includes('libreria') ||
    lower.includes('ticket') ||
    lower.includes('loteria')
  ) {
    return {
      type: 'expense',
      category: 'Ocio y Cultura',
      detectedCardLast4,
    };
  }

  return {
    type: 'expense',
    category: 'Varios',
    detectedCardLast4,
  };
}

/**
 * Simple RFC-4180 compliant delimiter line splitter
 */
function splitDelimitedLine(line: string, delimiter: string): string[] {
  const result: string[] = [];
  let current = '';
  let inQuotes = false;

  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === delimiter && !inQuotes) {
      result.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  result.push(current.trim());
  return result;
}

/**
 * Parse Moneydance Tab-Delimited TXT format (like Julio.txt)
 */
function parseMoneydanceTxt(
  text: string,
  fileName: string,
  targetAccountId: string
): ParseResult {
  const lines = text.replace(/^\uFEFF/, '').split(/\r?\n/);
  const warnings: string[] = [];
  const goalsSet = new Set<string>();
  const counterpartsSet = new Set<string>();

  let detectedAccountName: string | undefined;
  let detectedStartBalance: number | undefined;
  let inAccountSection = false;
  let inTxSection = false;

  interface RawMoneydanceEntry {
    date: string;
    description: string;
    account: string;
    memo: string;
    amount: number;
    splits: { account: string; memo: string; amount: number }[];
  }

  const entries: RawMoneydanceEntry[] = [];
  let currentEntry: RawMoneydanceEntry | null = null;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (!line.trim()) continue;

    if (line.startsWith('#Account')) {
      inAccountSection = true;
      inTxSection = false;
      continue;
    }
    if (line.startsWith('#Date')) {
      inAccountSection = false;
      inTxSection = true;
      continue;
    }
    if (line.startsWith('#')) {
      inAccountSection = false;
      inTxSection = false;
      continue;
    }

    const cols = line.split('\t');

    if (inAccountSection && !detectedAccountName && cols.length >= 5) {
      detectedAccountName = cols[0]?.trim() || undefined;
      const startBal = parseLocalizedNumber(cols[4]);
      if (startBal !== null) detectedStartBalance = startBal;
      continue;
    }

    if (!inTxSection) continue;

    const firstCol = cols[0]?.trim();
    if (firstCol === '-') {
      // Split line belonging to currentEntry
      if (currentEntry) {
        const splitAccount = (cols[6] || '').trim();
        const splitMemo = (cols[7] || '').trim();
        const splitAmount = parseLocalizedNumber(cols[8]) ?? 0;
        currentEntry.splits.push({
          account: splitAccount,
          memo: splitMemo,
          amount: splitAmount,
        });
      }
    } else {
      const isoDate = parseFlexibleDate(firstCol);
      const amount = parseLocalizedNumber(cols[8]);
      if (!isoDate || amount === null) continue;

      const description = (cols[4] || '').trim();
      const account = (cols[6] || '').trim();
      const memo = (cols[7] || '').trim();

      currentEntry = {
        date: isoDate,
        description: description || memo || 'Movimiento sin concepto',
        account,
        memo,
        amount,
        splits: [],
      };
      entries.push(currentEntry);
    }
  }

  // Deduplicate counter for identical rows on the same day within the same file
  const seqCounts = new Map<string, number>();
  const rows: ParsedTransactionDraft[] = [];

  for (let idx = 0; idx < entries.length; idx++) {
    const entry = entries[idx];
    if (entry.amount === 0) continue;

    // Pick the primary non-zero split (or first split)
    const primarySplit =
      entry.splits.find((s) => Math.abs(s.amount) > 0.001) || entry.splits[0];

    const classification = primarySplit?.account
      ? normalizeMoneydanceCategory(primarySplit.account, entry.amount)
      : autoClassifyBankConcept(entry.description, entry.amount);

    if (classification.detectedGoalName) {
      goalsSet.add(classification.detectedGoalName);
    }
    if (classification.detectedTransferTarget) {
      counterpartsSet.add(classification.detectedTransferTarget);
    }

    const absAmount = Math.abs(entry.amount);
    const seqKey = `${entry.date}|${absAmount.toFixed(2)}|${entry.description.toLowerCase()}`;
    const seq = seqCounts.get(seqKey) || 0;
    seqCounts.set(seqKey, seq + 1);

    rows.push({
      tempId: `md_${idx}`,
      date: entry.date,
      concept: entry.description,
      amount: absAmount,
      type: classification.type,
      category: classification.category,
      subcategory: classification.subcategory,
      detectedTransferTarget: classification.detectedTransferTarget,
      detectedGoalName: classification.detectedGoalName,
      detectedLiabilityKeyword: classification.detectedLiabilityKeyword,
      importHash: computeImportHash(
        entry.date,
        absAmount,
        entry.description,
        targetAccountId,
        seq
      ),
      selected: true,
    });
  }

  // Sort newest first
  rows.sort((a, b) => b.date.localeCompare(a.date));

  return {
    format: 'moneydance_txt',
    formatLabel: 'Extracto tabulado (Moneydance TXT)',
    fileName,
    detectedAccountName,
    detectedStartBalance,
    rows,
    detectedGoals: Array.from(goalsSet),
    detectedCounterparts: Array.from(counterpartsSet),
    warnings,
  };
}

/**
 * Detect best column mapping from a header row
 */
export function detectColumnMapping(headers: string[]): ColumnMapping | null {
  const norm = headers.map((h) =>
    String(h || '')
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .trim()
  );

  const findCol = (patterns: RegExp[]): number =>
    norm.findIndex((h) => patterns.some((p) => p.test(h)));

  const dateCol = findCol([
    /^fecha\s*oper/,
    /^fecha$/,
    /^date$/,
    /fecha\s*mov/,
    /f\.\s*oper/,
  ]);
  const valueDateCol = findCol([/fecha\s*valor/, /value\s*date/]);
  const conceptCol = findCol([
    /concepto/,
    /descrip/,
    /detalle/,
    /movimiento/,
    /comercio/,
    /asunto/,
  ]);
  const amountCol = findCol([
    /importe/,
    /cantidad/,
    /monto/,
    /amount/,
    /^eur$/,
    /valor\s*eur/,
  ]);
  const categoryCol = findCol([/categ/, /rubro/, /etiqueta/]);
  const balanceCol = findCol([/saldo/, /balance/]);

  if (dateCol === -1 || conceptCol === -1 || amountCol === -1) {
    return null;
  }

  return {
    dateCol,
    conceptCol,
    amountCol,
    valueDateCol: valueDateCol !== -1 ? valueDateCol : undefined,
    categoryCol: categoryCol !== -1 ? categoryCol : undefined,
    balanceCol: balanceCol !== -1 ? balanceCol : undefined,
  };
}

/**
 * Convert tabular rows + column mapping into ParsedTransactionDraft[]
 */
export function buildDraftsFromMatrix(
  rawRows: unknown[][],
  mapping: ColumnMapping,
  targetAccountId: string
): {
  rows: ParsedTransactionDraft[];
  detectedGoals: string[];
  detectedCounterparts: string[];
  skippedRows: number;
} {
  const seqCounts = new Map<string, number>();
  const rows: ParsedTransactionDraft[] = [];
  const goalsSet = new Set<string>();
  const counterpartsSet = new Set<string>();
  let skippedRows = 0;

  for (let i = 0; i < rawRows.length; i++) {
    const r = rawRows[i];
    if (!r || r.length === 0) continue;

    const isoDate = parseFlexibleDate(r[mapping.dateCol]);
    const signedAmount = parseLocalizedNumber(r[mapping.amountCol]);
    const concept = String(r[mapping.conceptCol] ?? '').trim();

    if (!isoDate || signedAmount === null || signedAmount === 0 || !concept) {
      skippedRows++;
      continue;
    }

    const valueDate =
      mapping.valueDateCol !== undefined
        ? parseFlexibleDate(r[mapping.valueDateCol]) || undefined
        : undefined;
    const runningBalance =
      mapping.balanceCol !== undefined
        ? parseLocalizedNumber(r[mapping.balanceCol]) ?? undefined
        : undefined;

    const explicitCategory =
      mapping.categoryCol !== undefined
        ? String(r[mapping.categoryCol] ?? '').trim()
        : '';

    const classification = autoClassifyBankConcept(concept, signedAmount);
    const category = explicitCategory || classification.category;

    if (classification.detectedGoalName) {
      goalsSet.add(classification.detectedGoalName);
    }
    if (classification.detectedTransferTarget) {
      counterpartsSet.add(classification.detectedTransferTarget);
    }

    const absAmount = Math.abs(signedAmount);
    const seqKey = `${isoDate}|${absAmount.toFixed(2)}|${concept.toLowerCase()}`;
    const seq = seqCounts.get(seqKey) || 0;
    seqCounts.set(seqKey, seq + 1);

    rows.push({
      tempId: `row_${i}`,
      date: isoDate,
      valueDate,
      concept,
      amount: absAmount,
      type: classification.type,
      category,
      subcategory: classification.subcategory,
      detectedTransferTarget: classification.detectedTransferTarget,
      detectedGoalName: classification.detectedGoalName,
      detectedCardLast4: classification.detectedCardLast4,
      detectedLiabilityKeyword: classification.detectedLiabilityKeyword,
      runningBalance,
      importHash: computeImportHash(isoDate, absAmount, concept, targetAccountId, seq),
      selected: true,
    });
  }

  rows.sort((a, b) => b.date.localeCompare(a.date));

  return {
    rows,
    detectedGoals: Array.from(goalsSet),
    detectedCounterparts: Array.from(counterpartsSet),
    skippedRows,
  };
}

/**
 * Parse plain text CSV or TXT files
 */
export function parseTextImport(
  text: string,
  fileName: string,
  targetAccountId: string
): ParseResult {
  const cleanText = text.replace(/^\uFEFF/, '');

  // 1. Check for Moneydance TXT format
  if (
    cleanText.includes('#Date\t') ||
    (cleanText.includes('#Currency\t') && cleanText.includes('#Account\t'))
  ) {
    return parseMoneydanceTxt(cleanText, fileName, targetAccountId);
  }

  const lines = cleanText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0);

  if (lines.length < 2) {
    return {
      format: 'generic_delimited',
      formatLabel: 'Archivo de texto / CSV',
      fileName,
      rows: [],
      detectedGoals: [],
      detectedCounterparts: [],
      warnings: ['El archivo no contiene suficientes filas para importar.'],
    };
  }

  // Detect delimiter from first 5 non-empty lines
  const sample = lines.slice(0, 5).join('\n');
  const semiCount = (sample.match(/;/g) || []).length;
  const tabCount = (sample.match(/\t/g) || []).length;
  const commaCount = (sample.match(/,/g) || []).length;

  let delimiter = ';';
  if (tabCount >= semiCount && tabCount >= commaCount && tabCount > 0) {
    delimiter = '\t';
  } else if (semiCount >= commaCount && semiCount > 0) {
    delimiter = ';';
  } else {
    delimiter = ',';
  }

  const matrix = lines.map((line) => splitDelimitedLine(line, delimiter));

  // Scan first 10 lines for header row
  let headerIdx = 0;
  let mapping: ColumnMapping | null = null;
  for (let i = 0; i < Math.min(10, matrix.length); i++) {
    const detected = detectColumnMapping(matrix[i]);
    if (detected) {
      headerIdx = i;
      mapping = detected;
      break;
    }
  }

  const isSpanishBank =
    delimiter === ';' &&
    matrix[headerIdx]?.some((h) => /fecha\s*oper/i.test(h)) &&
    matrix[headerIdx]?.some((h) => /importe/i.test(h));

  const rawHeaders = matrix[headerIdx].map((h, idx) => h || `Columna ${idx + 1}`);
  const dataMatrix = matrix.slice(headerIdx + 1);

  if (!mapping) {
    // Fallback heuristic: col 0 date, col 1 concept, col 2 amount
    const fallback: ColumnMapping = {
      dateCol: 0,
      conceptCol: Math.min(1, rawHeaders.length - 1),
      amountCol: Math.min(2, rawHeaders.length - 1),
    };
    const built = buildDraftsFromMatrix(dataMatrix, fallback, targetAccountId);
    return {
      format: 'generic_delimited',
      formatLabel: 'CSV / TXT genérico (revisa columnas)',
      fileName,
      rows: built.rows,
      detectedGoals: built.detectedGoals,
      detectedCounterparts: built.detectedCounterparts,
      warnings: [
        'No se detectaron encabezados estándar automáticamente. Puedes ajustar el mapeo de columnas.',
      ],
      rawHeaders,
      rawRows: dataMatrix,
      suggestedMapping: fallback,
    };
  }

  const built = buildDraftsFromMatrix(dataMatrix, mapping, targetAccountId);

  return {
    format: isSpanishBank ? 'spanish_bank_csv' : 'generic_delimited',
    formatLabel: isSpanishBank
      ? 'Extracto bancario español (CSV ;)'
      : `Archivo delimitado (${delimiter === '\t' ? 'TAB' : delimiter})`,
    fileName,
    rows: built.rows,
    detectedGoals: built.detectedGoals,
    detectedCounterparts: built.detectedCounterparts,
    warnings: [],
    rawHeaders,
    rawRows: dataMatrix,
    suggestedMapping: mapping,
  };
}

/**
 * Parse Excel (.xlsx / .xls) ArrayBuffer using SheetJS
 */
export function parseExcelImport(
  buffer: ArrayBuffer,
  fileName: string,
  targetAccountId: string,
  sheetIndex = 0
): ParseResult {
  const workbook = XLSX.read(buffer, { type: 'array', cellDates: false });
  const sheetNames = workbook.SheetNames;
  const targetSheetName = sheetNames[sheetIndex] || sheetNames[0];
  const worksheet = workbook.Sheets[targetSheetName];

  const matrix = XLSX.utils.sheet_to_json<unknown[]>(worksheet, {
    header: 1,
    raw: true,
    defval: '',
  });

  const nonEmpty = matrix.filter(
    (row) => Array.isArray(row) && row.some((cell) => String(cell ?? '').trim() !== '')
  );

  if (nonEmpty.length < 2) {
    return {
      format: 'excel',
      formatLabel: 'Libro de Excel',
      fileName,
      rows: [],
      detectedGoals: [],
      detectedCounterparts: [],
      warnings: ['La hoja de Excel seleccionada no contiene movimientos.'],
      sheetNames,
    };
  }

  let headerIdx = 0;
  let mapping: ColumnMapping | null = null;
  for (let i = 0; i < Math.min(15, nonEmpty.length); i++) {
    const rowStrings = nonEmpty[i].map((c) => String(c ?? ''));
    const detected = detectColumnMapping(rowStrings);
    if (detected) {
      headerIdx = i;
      mapping = detected;
      break;
    }
  }

  const rawHeaders = nonEmpty[headerIdx].map(
    (h, idx) => String(h ?? '').trim() || `Columna ${idx + 1}`
  );
  const dataRows = nonEmpty.slice(headerIdx + 1);
  const stringifiedDataRows = dataRows.map((r) => r.map((c) => String(c ?? '')));

  if (!mapping) {
    const fallback: ColumnMapping = {
      dateCol: 0,
      conceptCol: Math.min(1, rawHeaders.length - 1),
      amountCol: Math.min(2, rawHeaders.length - 1),
    };
    const built = buildDraftsFromMatrix(dataRows, fallback, targetAccountId);
    return {
      format: 'excel',
      formatLabel: `Excel (${targetSheetName}) — revisa columnas`,
      fileName,
      rows: built.rows,
      detectedGoals: built.detectedGoals,
      detectedCounterparts: built.detectedCounterparts,
      warnings: [
        'No se reconocieron automáticamente todas las columnas. Ajusta el mapeo inferior si es necesario.',
      ],
      rawHeaders,
      rawRows: stringifiedDataRows,
      suggestedMapping: fallback,
      sheetNames,
    };
  }

  const built = buildDraftsFromMatrix(dataRows, mapping, targetAccountId);

  return {
    format: 'excel',
    formatLabel: `Excel (${targetSheetName})`,
    fileName,
    rows: built.rows,
    detectedGoals: built.detectedGoals,
    detectedCounterparts: built.detectedCounterparts,
    warnings: [],
    rawHeaders,
    rawRows: stringifiedDataRows,
    suggestedMapping: mapping,
    sheetNames,
  };
}

/**
 * Export transactions array to an Excel (.xlsx) download
 */
export function exportTransactionsToExcel(
  rows: Array<{
    Fecha: string;
    Tipo: string;
    Concepto: string;
    Categoría: string;
    Subcategoría: string;
    Cuenta: string;
    Importe: number;
  }>,
  fileName = 'caudal_movimientos.xlsx'
) {
  const ws = XLSX.utils.json_to_sheet(rows);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Movimientos');
  XLSX.writeFile(wb, fileName);
}

/**
 * Export transactions array to a Spanish CSV (semicolon-delimited)
 */
export function exportTransactionsToCSV(
  rows: Array<{
    Fecha: string;
    Tipo: string;
    Concepto: string;
    Categoría: string;
    Subcategoría: string;
    Cuenta: string;
    Importe: number;
  }>,
  fileName = 'caudal_movimientos.csv'
) {
  const header = 'FECHA;TIPO;CONCEPTO;CATEGORIA;SUBCATEGORIA;CUENTA;IMPORTE EUR;';
  const lines = rows.map((r) => {
    const clean = (s: string) => s.replace(/;/g, ',').replace(/\r?\n/g, ' ');
    const amt = r.Importe.toFixed(2).replace('.', ',');
    return `${clean(r.Fecha)};${clean(r.Tipo)};${clean(r.Concepto)};${clean(r.Categoría)};${clean(r.Subcategoría)};${clean(r.Cuenta)};${amt};`;
  });
  const csv = '\uFEFF' + [header, ...lines].join('\r\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  a.click();
  URL.revokeObjectURL(url);
}
