import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';
import {
  Account,
  Budget,
  FinanceState,
  Liability,
  SavingsGoal,
  Transaction,
} from '../types/finance';
import { generateId, getCurrentMonthKey } from '../utils/formatters';

const STORAGE_KEY = 'caudal_finance_state_v1';

function createInitialState(): FinanceState {
  const monthKey = getCurrentMonthKey(); // e.g. 2026-12
  const d = (day: number) => `${monthKey}-${String(day).padStart(2, '0')}`;

  const accounts: Account[] = [
    {
      id: 'acc_main',
      name: 'Cuenta Principal Nómina',
      type: 'checking',
      institution: 'Banco Santander',
      last4: '4821',
      initialBalance: 1850.0,
      color: '#0F766E',
    },
    {
      id: 'acc_debit',
      name: 'Tarjeta Débito Principal',
      type: 'debit_card',
      institution: 'Banco Santander',
      last4: '6565',
      initialBalance: 0,
      color: '#1E3A8A',
    },
    {
      id: 'acc_prepaid',
      name: 'Tarjeta Prepago Internet',
      type: 'prepaid_card',
      institution: 'eCash Prepago',
      last4: '9042',
      initialBalance: 120.0,
      color: '#4F46E5',
    },
    {
      id: 'acc_credit',
      name: 'Tarjeta Crédito Oro',
      type: 'credit_card',
      institution: 'El Corte Inglés / Financiera',
      last4: '3318',
      initialBalance: -249.15,
      creditLimit: 3000,
      color: '#334155',
    },
    {
      id: 'acc_savings',
      name: 'Cuenta Ahorro / Hucha',
      type: 'savings',
      institution: 'Cuenta Remunerada',
      last4: '7710',
      initialBalance: 4650.0,
      color: '#059669',
    },
  ];

  const liabilities: Liability[] = [
    {
      id: 'liab_mortgage',
      name: 'Hipoteca Vivienda Habitual',
      type: 'mortgage',
      lender: 'Banco Santander (Préstamo 0412019)',
      totalPrincipal: 135000,
      remainingBalance: 89420.5,
      monthlyPayment: 406.7,
      interestRate: 2.65,
      dueDay: 24,
      startDate: '2017-05-24',
      endDate: '2042-05-24',
      linkedAccountId: 'acc_main',
      matchKeyword: 'hipoteca',
    },
    {
      id: 'liab_car',
      name: 'Financiación Vehículo',
      type: 'car_loan',
      lender: 'Volkswagen Bank GmbH',
      totalPrincipal: 18500,
      remainingBalance: 9718.2,
      monthlyPayment: 323.94,
      interestRate: 5.9,
      dueDay: 4,
      startDate: '2024-01-04',
      endDate: '2029-01-04',
      linkedAccountId: 'acc_main',
      matchKeyword: 'volkswagen',
    },
    {
      id: 'liab_eci',
      name: 'Financiación Compras Hogar',
      type: 'financing',
      lender: 'Financiera El Corte Inglés',
      totalPrincipal: 1284.36,
      remainingBalance: 535.15,
      monthlyPayment: 107.03,
      interestRate: 0,
      dueDay: 2,
      startDate: '2025-10-02',
      endDate: '2026-10-02',
      linkedAccountId: 'acc_main',
      matchKeyword: 'financiera',
    },
  ];

  const savingsGoals: SavingsGoal[] = [
    {
      id: 'goal_emergency',
      name: 'Fondo de Emergencia',
      targetAmount: 6000,
      currentAmount: 3850,
      deadline: '2027-06-30',
      linkedAccountId: 'acc_savings',
      matchKeyword: 'emergencia',
      notes: 'Colchón equivalente a 4 meses de gastos fijos.',
    },
    {
      id: 'goal_verano',
      name: 'Verano',
      targetAmount: 1800,
      currentAmount: 620,
      deadline: '2027-07-15',
      linkedAccountId: 'acc_savings',
      matchKeyword: 'verano',
      notes: 'Hucha objetivo vacaciones de verano.',
    },
    {
      id: 'goal_libros',
      name: 'Feria Del Libro',
      targetAmount: 350,
      currentAmount: 180,
      deadline: '2027-05-25',
      linkedAccountId: 'acc_savings',
      matchKeyword: 'feria del libro',
      notes: 'Presupuesto anual para libros y cultura.',
    },
  ];

  const budgets: Budget[] = [
    { id: 'bud_alim', category: 'Alimentación', monthlyLimit: 420, alertThresholdPct: 80, active: true },
    { id: 'bud_recibos', category: 'Recibos y Suministros', monthlyLimit: 320, alertThresholdPct: 80, active: true },
    { id: 'bud_trans', category: 'Transporte y Coche', monthlyLimit: 180, alertThresholdPct: 80, active: true },
    { id: 'bud_rest', category: 'Restauración y Cafés', monthlyLimit: 140, alertThresholdPct: 80, active: true },
    { id: 'bud_compras', category: 'Compras y Hogar', monthlyLimit: 200, alertThresholdPct: 85, active: true },
    { id: 'bud_ocio', category: 'Ocio y Cultura', monthlyLimit: 100, alertThresholdPct: 80, active: true },
    { id: 'bud_salud', category: 'Salud y Farmacia', monthlyLimit: 100, alertThresholdPct: 80, active: true },
  ];

  const transactions: Transaction[] = [
    {
      id: 'tx_init_1',
      date: d(1),
      concept: 'Transferencia Nómina Mensual',
      amount: 2442.2,
      type: 'income',
      category: 'Nómina y Salarios',
      subcategory: 'Nómina mensual',
      accountId: 'acc_main',
    },
    {
      id: 'tx_init_2',
      date: d(2),
      concept: 'Recibo Comunidad Residencial',
      amount: 105.5,
      type: 'expense',
      category: 'Hipoteca y Vivienda',
      subcategory: 'Comunidad',
      accountId: 'acc_main',
    },
    {
      id: 'tx_init_3',
      date: d(4),
      concept: 'Cuota Préstamo Vehículo Volkswagen Bank',
      amount: 323.94,
      type: 'expense',
      category: 'Financiaciones y Préstamos',
      subcategory: 'Cuota coche',
      accountId: 'acc_main',
      liabilityId: 'liab_car',
    },
    {
      id: 'tx_init_4',
      date: d(5),
      concept: 'Compra Semanal Mercadona',
      amount: 118.45,
      type: 'expense',
      category: 'Alimentación',
      subcategory: 'Mercadona',
      accountId: 'acc_main',
    },
    {
      id: 'tx_init_5',
      date: d(6),
      concept: 'Recibo Luz y Gas Naturgy',
      amount: 142.3,
      type: 'expense',
      category: 'Recibos y Suministros',
      subcategory: 'Luz y Gas',
      accountId: 'acc_main',
    },
    {
      id: 'tx_init_6',
      date: d(8),
      concept: 'Recarga Tarjeta Prepago Internet',
      amount: 50.0,
      type: 'transfer',
      category: 'Recarga tarjeta prepago',
      accountId: 'acc_main',
      toAccountId: 'acc_prepaid',
    },
    {
      id: 'tx_init_7',
      date: d(10),
      concept: 'Recibo Telefónica Fibra y Móvil',
      amount: 185.0,
      type: 'expense',
      category: 'Recibos y Suministros',
      subcategory: 'Telecomunicaciones',
      accountId: 'acc_main',
    },
    {
      id: 'tx_init_8',
      date: d(12),
      concept: 'Abono Transporte Renfe Cercanías',
      amount: 38.2,
      type: 'expense',
      category: 'Transporte y Coche',
      subcategory: 'Transporte público',
      accountId: 'acc_main',
    },
    {
      id: 'tx_init_9',
      date: d(14),
      concept: 'Aportación Hucha Objetivo: Verano',
      amount: 100.0,
      type: 'transfer',
      category: 'Aportación a meta',
      subcategory: 'Verano',
      accountId: 'acc_main',
      toAccountId: 'acc_savings',
      goalId: 'goal_verano',
    },
    {
      id: 'tx_init_10',
      date: d(15),
      concept: 'Seguro Mapfre Cuota Mensual',
      amount: 122.46,
      type: 'expense',
      category: 'Seguros',
      subcategory: 'Póliza mensual',
      accountId: 'acc_main',
    },
    {
      id: 'tx_init_11',
      date: d(18),
      concept: 'Compra Carrefour y Mercado',
      amount: 94.6,
      type: 'expense',
      category: 'Alimentación',
      subcategory: 'Carrefour',
      accountId: 'acc_main',
    },
    {
      id: 'tx_init_12',
      date: d(20),
      concept: 'Liquidación Periódica Hipoteca',
      amount: 406.7,
      type: 'expense',
      category: 'Hipoteca y Vivienda',
      subcategory: 'Cuota hipoteca',
      accountId: 'acc_main',
      liabilityId: 'liab_mortgage',
    },
  ];

  return {
    accounts,
    transactions,
    liabilities,
    savingsGoals,
    budgets,
  };
}

function loadState(): FinanceState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return createInitialState();
    const parsed = JSON.parse(raw) as Partial<FinanceState>;
    if (
      Array.isArray(parsed.accounts) &&
      Array.isArray(parsed.transactions) &&
      Array.isArray(parsed.liabilities) &&
      Array.isArray(parsed.savingsGoals) &&
      Array.isArray(parsed.budgets)
    ) {
      return parsed as FinanceState;
    }
  } catch {
    // Fallback to initial state if storage is corrupted
  }
  return createInitialState();
}

export interface BudgetStatus {
  budget: Budget;
  spent: number;
  remaining: number;
  percentage: number;
  status: 'ok' | 'warning' | 'exceeded';
}

interface FinanceContextValue {
  state: FinanceState;
  accountBalances: Record<string, number>;
  selectedMonth: string;
  setSelectedMonth: (month: string) => void;
  availableMonths: string[];
  // Transactions
  addTransaction: (tx: Omit<Transaction, 'id'>) => void;
  updateTransaction: (id: string, patch: Partial<Omit<Transaction, 'id'>>) => void;
  deleteTransaction: (id: string) => void;
  bulkImportTransactions: (
    txs: Omit<Transaction, 'id'>[],
    options?: {
      newGoals?: string[];
      switchToLatestMonth?: boolean;
    }
  ) => { imported: number; skippedDuplicates: number; latestMonth?: string };
  // Transfers
  createTransfer: (params: {
    fromAccountId: string;
    toAccountId: string;
    amount: number;
    date: string;
    concept: string;
    category?: string;
    goalId?: string;
  }) => void;
  // Accounts
  addAccount: (acc: Omit<Account, 'id'>) => Account;
  updateAccount: (id: string, patch: Partial<Omit<Account, 'id'>>) => void;
  deleteAccount: (id: string) => void;
  // Liabilities
  addLiability: (liab: Omit<Liability, 'id'>) => void;
  updateLiability: (id: string, patch: Partial<Omit<Liability, 'id'>>) => void;
  deleteLiability: (id: string) => void;
  payLiabilityInstallment: (liabilityId: string, amount?: number, date?: string) => void;
  // Goals
  addSavingsGoal: (goal: Omit<SavingsGoal, 'id'>) => SavingsGoal;
  updateSavingsGoal: (id: string, patch: Partial<Omit<SavingsGoal, 'id'>>) => void;
  deleteSavingsGoal: (id: string) => void;
  contributeToGoal: (params: {
    goalId: string;
    fromAccountId: string;
    amount: number;
    date: string;
    concept?: string;
  }) => void;
  // Budgets
  upsertBudget: (budget: Omit<Budget, 'id'> & { id?: string }) => void;
  deleteBudget: (id: string) => void;
  getBudgetStatusesForMonth: (monthKey: string) => BudgetStatus[];
  // Data management
  resetDemoData: () => void;
  clearAllTransactions: () => void;
}

const FinanceContext = createContext<FinanceContextValue | null>(null);

export const FinanceProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [state, setState] = useState<FinanceState>(() => loadState());

  const availableMonths = useMemo(() => {
    const months = new Set<string>([getCurrentMonthKey()]);
    for (const tx of state.transactions) {
      if (tx.date && tx.date.length >= 7) {
        months.add(tx.date.slice(0, 7));
      }
    }
    return Array.from(months).sort((a, b) => b.localeCompare(a));
  }, [state.transactions]);

  const [selectedMonth, setSelectedMonth] = useState<string>(() => {
    const loaded = loadState();
    const months = loaded.transactions
      .map((t) => t.date.slice(0, 7))
      .filter((m) => /^\d{4}-\d{2}$/.test(m))
      .sort((a, b) => b.localeCompare(a));
    return months[0] || getCurrentMonthKey();
  });

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // Ignore quota exceeded silently
    }
  }, [state]);

  // Compute live mathematically consistent balances per account
  const accountBalances = useMemo(() => {
    const balances: Record<string, number> = {};
    for (const acc of state.accounts) {
      balances[acc.id] = acc.initialBalance;
    }
    for (const tx of state.transactions) {
      if (tx.type === 'income') {
        if (balances[tx.accountId] !== undefined) {
          balances[tx.accountId] += tx.amount;
        }
      } else if (tx.type === 'expense') {
        if (balances[tx.accountId] !== undefined) {
          balances[tx.accountId] -= tx.amount;
        }
      } else if (tx.type === 'transfer') {
        if (balances[tx.accountId] !== undefined) {
          balances[tx.accountId] -= tx.amount;
        }
        if (tx.toAccountId && balances[tx.toAccountId] !== undefined) {
          balances[tx.toAccountId] += tx.amount;
        }
      }
    }
    return balances;
  }, [state.accounts, state.transactions]);

  const addTransaction = (tx: Omit<Transaction, 'id'>) => {
    const newTx: Transaction = { ...tx, id: generateId('tx') };
    setState((prev) => ({
      ...prev,
      transactions: [newTx, ...prev.transactions].sort((a, b) => b.date.localeCompare(a.date)),
    }));
  };

  const updateTransaction = (id: string, patch: Partial<Omit<Transaction, 'id'>>) => {
    setState((prev) => ({
      ...prev,
      transactions: prev.transactions
        .map((tx) => (tx.id === id ? { ...tx, ...patch } : tx))
        .sort((a, b) => b.date.localeCompare(a.date)),
    }));
  };

  const deleteTransaction = (id: string) => {
    setState((prev) => ({
      ...prev,
      transactions: prev.transactions.filter((tx) => tx.id !== id),
    }));
  };

  const bulkImportTransactions: FinanceContextValue['bulkImportTransactions'] = (
    txs,
    options
  ) => {
    const existingHashes = new Set(
      state.transactions.map((t) => t.importHash).filter(Boolean) as string[]
    );

    const toInsert: Transaction[] = [];
    let skippedDuplicates = 0;

    // Auto-create requested savings goals if they don't exist yet
    const createdGoals: SavingsGoal[] = [];
    const existingGoalMap = new Map<string, SavingsGoal>();
    for (const g of state.savingsGoals) {
      existingGoalMap.set(g.name.toLowerCase(), g);
      if (g.matchKeyword) existingGoalMap.set(g.matchKeyword.toLowerCase(), g);
    }

    if (options?.newGoals && options.newGoals.length > 0) {
      const savingsAccount = state.accounts.find((a) => a.type === 'savings') || state.accounts[0];
      for (const goalName of options.newGoals) {
        const key = goalName.toLowerCase().trim();
        if (!key || existingGoalMap.has(key)) continue;
        const newGoal: SavingsGoal = {
          id: generateId('goal'),
          name: goalName.trim(),
          targetAmount: 1000,
          currentAmount: 0,
          linkedAccountId: savingsAccount?.id,
          matchKeyword: key,
          notes: 'Meta creada automáticamente al importar extracto.',
        };
        createdGoals.push(newGoal);
        existingGoalMap.set(key, newGoal);
      }
    }

    // Track goal increments from imported transactions
    const goalIncrements = new Map<string, number>();

    for (const tx of txs) {
      if (tx.importHash && existingHashes.has(tx.importHash)) {
        skippedDuplicates++;
        continue;
      }
      if (tx.importHash) existingHashes.add(tx.importHash);

      let resolvedGoalId = tx.goalId;
      if (!resolvedGoalId && tx.category === 'Aportación a meta' && tx.subcategory) {
        const matched = existingGoalMap.get(tx.subcategory.toLowerCase().trim());
        if (matched) resolvedGoalId = matched.id;
      }

      if (resolvedGoalId) {
        goalIncrements.set(
          resolvedGoalId,
          (goalIncrements.get(resolvedGoalId) || 0) + tx.amount
        );
      }

      toInsert.push({
        ...tx,
        goalId: resolvedGoalId,
        id: generateId('tx'),
      });
    }

    let latestMonth: string | undefined;
    if (toInsert.length > 0) {
      const sorted = [...toInsert].sort((a, b) => b.date.localeCompare(a.date));
      latestMonth = sorted[0].date.slice(0, 7);

      setState((prev) => {
        const mergedGoals = [...prev.savingsGoals, ...createdGoals].map((g) => {
          const inc = goalIncrements.get(g.id);
          return inc ? { ...g, currentAmount: Number((g.currentAmount + inc).toFixed(2)) } : g;
        });

        return {
          ...prev,
          savingsGoals: mergedGoals,
          transactions: [...toInsert, ...prev.transactions].sort((a, b) =>
            b.date.localeCompare(a.date)
          ),
        };
      });

      if (options?.switchToLatestMonth !== false && latestMonth) {
        setSelectedMonth(latestMonth);
      }
    }

    return {
      imported: toInsert.length,
      skippedDuplicates,
      latestMonth,
    };
  };

  const createTransfer: FinanceContextValue['createTransfer'] = ({
    fromAccountId,
    toAccountId,
    amount,
    date,
    concept,
    category = 'Traspaso entre cuentas',
    goalId,
  }) => {
    if (fromAccountId === toAccountId || amount <= 0) return;
    const tx: Transaction = {
      id: generateId('tr'),
      date,
      concept: concept.trim() || 'Transferencia entre cuentas',
      amount: Math.abs(amount),
      type: 'transfer',
      category,
      accountId: fromAccountId,
      toAccountId,
      goalId,
    };

    setState((prev) => ({
      ...prev,
      transactions: [tx, ...prev.transactions].sort((a, b) => b.date.localeCompare(a.date)),
    }));
  };

  const addAccount = (acc: Omit<Account, 'id'>): Account => {
    const newAcc: Account = { ...acc, id: generateId('acc') };
    setState((prev) => ({
      ...prev,
      accounts: [...prev.accounts, newAcc],
    }));
    return newAcc;
  };

  const updateAccount = (id: string, patch: Partial<Omit<Account, 'id'>>) => {
    setState((prev) => ({
      ...prev,
      accounts: prev.accounts.map((a) => (a.id === id ? { ...a, ...patch } : a)),
    }));
  };

  const deleteAccount = (id: string) => {
    setState((prev) => ({
      ...prev,
      accounts: prev.accounts.filter((a) => a.id !== id),
    }));
  };

  const addLiability = (liab: Omit<Liability, 'id'>) => {
    setState((prev) => ({
      ...prev,
      liabilities: [...prev.liabilities, { ...liab, id: generateId('liab') }],
    }));
  };

  const updateLiability = (id: string, patch: Partial<Omit<Liability, 'id'>>) => {
    setState((prev) => ({
      ...prev,
      liabilities: prev.liabilities.map((l) => (l.id === id ? { ...l, ...patch } : l)),
    }));
  };

  const deleteLiability = (id: string) => {
    setState((prev) => ({
      ...prev,
      liabilities: prev.liabilities.filter((l) => l.id !== id),
    }));
  };

  const payLiabilityInstallment = (liabilityId: string, customAmount?: number, customDate?: string) => {
    const liab = state.liabilities.find((l) => l.id === liabilityId);
    if (!liab) return;
    const payAmount = customAmount ?? liab.monthlyPayment;
    if (payAmount <= 0) return;

    // Estimate monthly interest portion to compute principal reduction
    const monthlyInterest = (liab.remainingBalance * (liab.interestRate / 100)) / 12;
    const principalReduction = Math.max(0, payAmount - monthlyInterest);
    const nextBalance = Math.max(0, Number((liab.remainingBalance - principalReduction).toFixed(2)));

    const date = customDate || new Date().toISOString().slice(0, 10);
    const category =
      liab.type === 'mortgage' ? 'Hipoteca y Vivienda' : 'Financiaciones y Préstamos';

    const tx: Transaction = {
      id: generateId('tx'),
      date,
      concept: `Cuota ${liab.name}`,
      amount: payAmount,
      type: 'expense',
      category,
      subcategory: liab.lender,
      accountId: liab.linkedAccountId || state.accounts[0]?.id || '',
      liabilityId: liab.id,
      notes: `Amortización estimada: ${principalReduction.toFixed(2)} € · Intereses: ${monthlyInterest.toFixed(2)} €`,
    };

    setState((prev) => ({
      ...prev,
      liabilities: prev.liabilities.map((l) =>
        l.id === liabilityId ? { ...l, remainingBalance: nextBalance } : l
      ),
      transactions: [tx, ...prev.transactions].sort((a, b) => b.date.localeCompare(a.date)),
    }));
  };

  const addSavingsGoal = (goal: Omit<SavingsGoal, 'id'>): SavingsGoal => {
    const newGoal: SavingsGoal = { ...goal, id: generateId('goal') };
    setState((prev) => ({
      ...prev,
      savingsGoals: [...prev.savingsGoals, newGoal],
    }));
    return newGoal;
  };

  const updateSavingsGoal = (id: string, patch: Partial<Omit<SavingsGoal, 'id'>>) => {
    setState((prev) => ({
      ...prev,
      savingsGoals: prev.savingsGoals.map((g) => (g.id === id ? { ...g, ...patch } : g)),
    }));
  };

  const deleteSavingsGoal = (id: string) => {
    setState((prev) => ({
      ...prev,
      savingsGoals: prev.savingsGoals.filter((g) => g.id !== id),
    }));
  };

  const contributeToGoal: FinanceContextValue['contributeToGoal'] = ({
    goalId,
    fromAccountId,
    amount,
    date,
    concept,
  }) => {
    const goal = state.savingsGoals.find((g) => g.id === goalId);
    if (!goal || amount <= 0) return;

    const toAccountId =
      goal.linkedAccountId && goal.linkedAccountId !== fromAccountId
        ? goal.linkedAccountId
        : undefined;

    const tx: Transaction = {
      id: generateId('tx'),
      date,
      concept: concept?.trim() || `Aportación meta: ${goal.name}`,
      amount: Math.abs(amount),
      type: toAccountId ? 'transfer' : 'expense',
      category: toAccountId ? 'Aportación a meta' : 'Ahorro y Huchas',
      subcategory: goal.name,
      accountId: fromAccountId,
      toAccountId,
      goalId: goal.id,
    };

    setState((prev) => ({
      ...prev,
      savingsGoals: prev.savingsGoals.map((g) =>
        g.id === goalId
          ? { ...g, currentAmount: Number((g.currentAmount + amount).toFixed(2)) }
          : g
      ),
      transactions: [tx, ...prev.transactions].sort((a, b) => b.date.localeCompare(a.date)),
    }));
  };

  const upsertBudget: FinanceContextValue['upsertBudget'] = (budget) => {
    setState((prev) => {
      if (budget.id) {
        return {
          ...prev,
          budgets: prev.budgets.map((b) =>
            b.id === budget.id ? { ...b, ...budget, id: b.id } : b
          ),
        };
      }
      const existingByCategory = prev.budgets.find((b) => b.category === budget.category);
      if (existingByCategory) {
        return {
          ...prev,
          budgets: prev.budgets.map((b) =>
            b.id === existingByCategory.id
              ? {
                  ...b,
                  monthlyLimit: budget.monthlyLimit,
                  alertThresholdPct: budget.alertThresholdPct,
                  active: budget.active,
                }
              : b
          ),
        };
      }
      return {
        ...prev,
        budgets: [...prev.budgets, { ...budget, id: generateId('bud') }],
      };
    });
  };

  const deleteBudget = (id: string) => {
    setState((prev) => ({
      ...prev,
      budgets: prev.budgets.filter((b) => b.id !== id),
    }));
  };

  const getBudgetStatusesForMonth = (monthKey: string): BudgetStatus[] => {
    const spentByCategory: Record<string, number> = {};
    for (const tx of state.transactions) {
      if (tx.type === 'expense' && tx.date.startsWith(monthKey)) {
        spentByCategory[tx.category] = (spentByCategory[tx.category] || 0) + tx.amount;
      }
    }

    return state.budgets
      .filter((b) => b.active)
      .map((budget) => {
        const spent = Number((spentByCategory[budget.category] || 0).toFixed(2));
        const remaining = Number((budget.monthlyLimit - spent).toFixed(2));
        const percentage = budget.monthlyLimit > 0 ? (spent / budget.monthlyLimit) * 100 : 0;
        let status: BudgetStatus['status'] = 'ok';
        if (percentage > 100) status = 'exceeded';
        else if (percentage >= budget.alertThresholdPct) status = 'warning';

        return { budget, spent, remaining, percentage, status };
      })
      .sort((a, b) => b.percentage - a.percentage);
  };

  const resetDemoData = () => {
    const fresh = createInitialState();
    setState(fresh);
    setSelectedMonth(getCurrentMonthKey());
  };

  const clearAllTransactions = () => {
    setState((prev) => ({
      ...prev,
      transactions: [],
    }));
  };

  return (
    <FinanceContext.Provider
      value={{
        state,
        accountBalances,
        selectedMonth,
        setSelectedMonth,
        availableMonths,
        addTransaction,
        updateTransaction,
        deleteTransaction,
        bulkImportTransactions,
        createTransfer,
        addAccount,
        updateAccount,
        deleteAccount,
        addLiability,
        updateLiability,
        deleteLiability,
        payLiabilityInstallment,
        addSavingsGoal,
        updateSavingsGoal,
        deleteSavingsGoal,
        contributeToGoal,
        upsertBudget,
        deleteBudget,
        getBudgetStatusesForMonth,
        resetDemoData,
        clearAllTransactions,
      }}
    >
      {children}
    </FinanceContext.Provider>
  );
};

export function useFinance(): FinanceContextValue {
  const ctx = useContext(FinanceContext);
  if (!ctx) throw new Error('useFinance must be used inside FinanceProvider');
  return ctx;
}
