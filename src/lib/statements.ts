import { fromCents, toCents, type Unit } from './financial-amounts';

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

// Old sessions have no unit and stored positive costs. New sessions retain the scale
// with each statement so changing units never reinterprets the amounts already entered.
function rescale(value: string, previous: Unit | undefined, unit: Unit) {
  return value && previous && unit !== previous ? fromCents(toCents(value, previous), unit) : value;
}

export function restoreIncome(saved: Income & { unit?: Unit }, unit: Unit) {
  const values = { ...EMPTY_INCOME };
  for (const key of Object.keys(EMPTY_INCOME) as IncomeKey[]) {
    const value = rescale(saved[key] ?? '', saved.unit, unit);
    values[key] = isExpense(key) ? signedExpense(value) : value;
  }
  return { ...values, unit };
}

export function restoreBalance(saved: Balance & { unit?: Unit }, unit: Unit) {
  const convert = (value: string) => rescale(value, saved.unit, unit);
  return { assets: saved.assets.map(convert), liabilities: saved.liabilities.map(convert), unit };
}

export function incomeTotals(income: Income, unit: Unit) {
  const amount = (key: IncomeKey) => toCents(income[key], unit);
  const revenue = amount('sales');
  const operatingCosts = Math.abs(amount('purchases')) + Math.abs(amount('adminExpenses')) + Math.abs(amount('personnelExpenses'));
  const ebitda = revenue - operatingCosts;
  const ebit = ebitda - Math.abs(amount('amortizations'));
  return {
    revenue, operatingCosts, ebitda, ebit,
    ebitdaMargin: revenue ? ebitda / revenue : null,
    ebitMargin: revenue ? ebit / revenue : null,
  };
}
