export type AccountType =
  | 'checking'
  | 'savings'
  | 'debit_card'
  | 'credit_card'
  | 'prepaid_card'
  | 'cash';

export interface Account {
  id: string;
  name: string;
  type: AccountType;
  institution: string;
  last4?: string;
  initialBalance: number;
  creditLimit?: number;
  color: string;
  archived?: boolean;
}

export type TransactionType = 'expense' | 'income' | 'transfer';

export interface Transaction {
  id: string;
  date: string; // YYYY-MM-DD
  valueDate?: string; // YYYY-MM-DD
  concept: string;
  amount: number; // Always positive; direction is determined by type
  type: TransactionType;
  category: string;
  subcategory?: string;
  accountId: string;
  toAccountId?: string; // Used when type === 'transfer'
  goalId?: string; // Optional link to a SavingsGoal
  liabilityId?: string; // Optional link to a Liability (mortgage/loan)
  notes?: string;
  importHash?: string;
}

export type LiabilityType = 'mortgage' | 'car_loan' | 'financing' | 'personal_loan';

export interface Liability {
  id: string;
  name: string;
  type: LiabilityType;
  lender: string;
  totalPrincipal: number;
  remainingBalance: number;
  monthlyPayment: number;
  interestRate: number; // Annual percentage e.g. 2.85
  dueDay: number; // 1-31
  startDate: string; // YYYY-MM-DD
  endDate?: string; // YYYY-MM-DD
  linkedAccountId: string;
  matchKeyword?: string;
}

export interface SavingsGoal {
  id: string;
  name: string;
  targetAmount: number;
  currentAmount: number;
  deadline?: string; // YYYY-MM-DD
  linkedAccountId?: string;
  matchKeyword?: string;
  notes?: string;
}

export interface Budget {
  id: string;
  category: string;
  monthlyLimit: number;
  alertThresholdPct: number; // e.g. 80
  active: boolean;
}

export interface FinanceState {
  accounts: Account[];
  transactions: Transaction[];
  liabilities: Liability[];
  savingsGoals: SavingsGoal[];
  budgets: Budget[];
}

export type AppView =
  | 'dashboard'
  | 'transactions'
  | 'accounts'
  | 'liabilities'
  | 'budgets'
  | 'goals';

export const EXPENSE_CATEGORIES = [
  'Alimentación',
  'Hipoteca y Vivienda',
  'Financiaciones y Préstamos',
  'Recibos y Suministros',
  'Transporte y Coche',
  'Restauración y Cafés',
  'Salud y Farmacia',
  'Seguros',
  'Suscripciones',
  'Compras y Hogar',
  'Ocio y Cultura',
  'Impuestos y Tasas',
  'Ahorro y Huchas',
  'Varios',
] as const;

export const INCOME_CATEGORIES = [
  'Nómina y Salarios',
  'Transferencias Recibidas',
  'Bizum y Reembolsos',
  'Intereses e Inversiones',
  'Otros Ingresos',
] as const;

export const TRANSFER_CATEGORIES = [
  'Traspaso entre cuentas',
  'Recarga tarjeta prepago',
  'Aportación a meta',
] as const;

export const ACCOUNT_TYPE_LABELS: Record<AccountType, string> = {
  checking: 'Cuenta corriente',
  savings: 'Cuenta de ahorro',
  debit_card: 'Tarjeta de débito',
  credit_card: 'Tarjeta de crédito',
  prepaid_card: 'Tarjeta prepago',
  cash: 'Efectivo',
};

export const LIABILITY_TYPE_LABELS: Record<LiabilityType, string> = {
  mortgage: 'Hipoteca',
  car_loan: 'Préstamo vehículo',
  financing: 'Financiación',
  personal_loan: 'Préstamo personal',
};

export const CATEGORY_COLORS: Record<string, string> = {
  'Alimentación': '#0F766E',
  'Hipoteca y Vivienda': '#1E3A8A',
  'Financiaciones y Préstamos': '#7C3AED',
  'Recibos y Suministros': '#0284C7',
  'Transporte y Coche': '#D97706',
  'Restauración y Cafés': '#E11D48',
  'Salud y Farmacia': '#059669',
  'Seguros': '#4F46E5',
  'Suscripciones': '#9333EA',
  'Compras y Hogar': '#EA580C',
  'Ocio y Cultura': '#DB2777',
  'Impuestos y Tasas': '#475569',
  'Ahorro y Huchas': '#0D9488',
  'Varios': '#64748B',
  'Nómina y Salarios': '#15803D',
  'Transferencias Recibidas': '#047857',
  'Bizum y Reembolsos': '#0D9488',
  'Intereses e Inversiones': '#0369A1',
  'Otros Ingresos': '#16A34A',
  'Traspaso entre cuentas': '#334155',
  'Recarga tarjeta prepago': '#475569',
  'Aportación a meta': '#0F766E',
};
