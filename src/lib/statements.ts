import { restoreAmount, toCents, type Unit } from './financial-amounts';

export const EMPTY_INCOME = {
  sales: '', purchases: '', adminExpenses: '', personnelExpenses: '',
  amortizations: '', financialIncome: '', financialExpenses: '', corporateTax: '',
};

export type IncomeKey = keyof typeof EMPTY_INCOME;
export type Income = typeof EMPTY_INCOME;
export type Balance = { assets: string[]; liabilities: string[] };

export const isExpense = (key: IncomeKey) => key !== 'sales' && key !== 'financialIncome';

export function signedExpense(amount: string) {
  return Number(amount) ? '-' + amount.replace(/^-/, '') : amount;
}

export function restoreIncome(saved: Partial<Income> & { unit?: Unit }, unit: Unit) {
  const values = { ...EMPTY_INCOME };
  for (const key of Object.keys(EMPTY_INCOME) as IncomeKey[]) {
    const value = restoreAmount(saved[key] ?? '', saved.unit, unit);
    values[key] = isExpense(key) ? signedExpense(value) : value;
  }
  return { ...values, unit };
}

export function restoreBalance(saved: Partial<Balance> & { unit?: Unit }, unit: Unit) {
  const convert = (value: string) => restoreAmount(value, saved.unit, unit);
  return { assets: (saved.assets ?? []).map(convert), liabilities: (saved.liabilities ?? []).map(convert), unit };
}

export function incomeTotals(income: Income, unit: Unit) {
  const amount = (key: IncomeKey) => toCents(income[key], unit);
  const revenue = amount('sales');
  const operatingCosts = Math.abs(amount('purchases')) + Math.abs(amount('adminExpenses')) + Math.abs(amount('personnelExpenses'));
  const ebitda = revenue - operatingCosts;
  const ebit = ebitda - Math.abs(amount('amortizations'));
  const ebt = ebit + amount('financialIncome') - Math.abs(amount('financialExpenses'));
  const netIncome = ebt - Math.abs(amount('corporateTax'));
  return {
    revenue, operatingCosts, ebitda, ebit, ebt, netIncome,
    ebitdaMargin: revenue ? ebitda / revenue : null,
    ebitMargin: revenue ? ebit / revenue : null,
  };
}
