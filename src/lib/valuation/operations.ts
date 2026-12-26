import { projectCost, projectFte, type CostMode } from './operating-costs';
import type { DcfAssumptions, HistoricalFinancials, ProjectionVector } from './types';

type OperatingInputs = Pick<DcfAssumptions, 'revenue' | 'cogs' | 'administrativeExpenses' | 'personnelExpenses'>;
type OperatingBase = Pick<HistoricalFinancials, keyof OperatingInputs>;
export type RevenueMode = 'initial-plus-growth' | 'year1-year5' | 'constant-5y' | 'benchmark-growth' | 'year-by-year-growth';

type SalesPlan = {
  mode: RevenueMode;
  growth: number;
  rates: readonly number[];
  firstYear: number;
  target: number;
  constant: number;
  additional: number;
};
type CostPlan = { mode: CostMode; growth: number; convergeYears: number; benchmarkRatio: number };
type PayrollPlan = Omit<Parameters<typeof projectFte>[0], 'historicalCost' | 'benchmarkGrowth'>;
type OperatingPlan = {
  sales: SalesPlan;
  purchases: CostPlan;
  admin: CostPlan;
  personnel: CostPlan;
  payroll?: PayrollPlan;
  benchmarkGrowth: number;
};

const validAmount = (value: number) => Number.isFinite(value) && value >= 0;

// The target path spans four intervals and excludes any fixed additional line.
export function targetGrowthPercent(firstYear: number, target: number) {
  if (!validAmount(firstYear) || !validAmount(target) || !firstYear || !target) return null;
  return ((target / firstYear) ** (1 / 4) - 1) * 100;
}

export function projectSales(base: number, plan: SalesPlan, benchmarkGrowth: number): ProjectionVector | null {
  if (!validAmount(base) || !validAmount(plan.additional)) return null;
  const { mode, firstYear, target } = plan;
  if (mode === 'year1-year5' && (!validAmount(firstYear) || !validAmount(target))) return null;
  if (mode === 'year-by-year-growth' && plan.rates.length !== 5) return null;
  let recurring = base;
  const year = (index: number) => {
    if (mode === 'constant-5y') {
      if (!validAmount(plan.constant)) return NaN;
      recurring = plan.constant;
    } else if (mode === 'year1-year5') {
      // Four intervals separate the two supplied endpoints. Zero has no CAGR.
      if (index === 0) recurring = firstYear;
      else if (index === 4) recurring = target;
      else if (firstYear === 0 || target === 0) recurring = firstYear + (target - firstYear) * index / 4;
      else recurring = firstYear * (target / firstYear) ** (index / 4);
    } else {
      const rate = mode === 'year-by-year-growth' ? plan.rates[index]
        : mode === 'benchmark-growth' ? benchmarkGrowth : plan.growth;
      if (!Number.isFinite(rate) || rate < -100) return NaN;
      recurring *= 1 + rate / 100;
    }
    // The new business line is a fixed annual amount, never part of next year's growth base.
    return recurring + plan.additional;
  };
  const result: ProjectionVector = [year(0), year(1), year(2), year(3), year(4)];
  return result.every(validAmount) ? result : null;
}

export function operatingEbitda({ revenue, cogs, administrativeExpenses, personnelExpenses }: OperatingBase) {
  return revenue - cogs - administrativeExpenses - personnelExpenses;
}

// Price the active choices only. A change to a hidden field cannot override the selected policy.
export function projectOperations(base: OperatingBase, plan: OperatingPlan) {
  const revenue = projectSales(base.revenue, plan.sales, plan.benchmarkGrowth);
  const expense = (historicalCost: number, choice: CostPlan) => revenue && projectCost({
    ...choice, revenue, historicalCost, historicalRevenue: base.revenue, benchmarkGrowth: plan.benchmarkGrowth,
  });
  const cogs = expense(base.cogs, plan.purchases);
  const administrativeExpenses = expense(base.administrativeExpenses, plan.admin);
  const payroll = plan.payroll && projectFte({
    ...plan.payroll, historicalCost: base.personnelExpenses, benchmarkGrowth: plan.benchmarkGrowth,
  });
  const personnelExpenses = plan.payroll ? payroll?.personnelExpenses ?? null : expense(base.personnelExpenses, plan.personnel);
  const assumptions: OperatingInputs | null = revenue && cogs && administrativeExpenses && personnelExpenses
    ? { revenue, cogs, administrativeExpenses, personnelExpenses } : null;
  const years = assumptions?.revenue.map((sales, i) => {
    const amounts = {
      revenue: sales, cogs: assumptions.cogs[i], administrativeExpenses: assumptions.administrativeExpenses[i],
      personnelExpenses: assumptions.personnelExpenses[i],
    };
    const EBITDA = operatingEbitda(amounts);
    return { ...amounts, EBITDA, margin: sales > 0 ? EBITDA / sales * 100 : null };
  });
  const valid = years?.every(y => Number.isFinite(y.EBITDA) && (y.margin === null || Number.isFinite(y.margin)));
  return {
    revenue, cogs, administrativeExpenses, personnelExpenses, payroll,
    assumptions: valid ? assumptions : null, years: valid ? years : null,
  };
}

export type OperatingYears = NonNullable<ReturnType<typeof projectOperations>['years']>;
