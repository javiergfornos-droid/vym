import { DCF_PROJECTION_YEARS, type ProjectionVector, type ProjectionYearIndex } from "./types";

export type CostMode = "keep-ratio" | "constant-growth" | "benchmark-growth" | "converge-benchmark";
export type PersonnelFteMode = "salary-and-hires" | "add-employees" | "grow-cost-per-employee" | "benchmark-cpe-growth" | "inflation-cpe-growth";
export type HiringTiming = "even" | "start";

// Percentages use input units (8.2 means 8.2%). All amounts, including cost per
// employee, use the same currency scale. The DCF subtracts positive cost amounts.
type CostInput = {
  mode: CostMode;
  historicalCost: number;
  historicalRevenue: number;
  revenue: ProjectionVector;
  growth: number;
  benchmarkRatio: number;
  benchmarkGrowth: number;
  convergeYears: number;
};

type FteInput = {
  mode: PersonnelFteMode;
  historicalCost: number;
  currentFte: number;
  additionalEmployees: readonly number[];
  hiringTiming?: HiringTiming;
  growth: number;
  benchmarkCost: number;
  benchmarkGrowth: number;
  inflation: number;
};

type FteProjection = {
  fte: ProjectionVector;
  averageFte: ProjectionVector;
  costPerEmployee: ProjectionVector;
  personnelExpenses: ProjectionVector;
};

const isAmount = (value: number) => Number.isFinite(value) && value >= 0;

function project(valueAt: (year: ProjectionYearIndex) => number): ProjectionVector | null {
  const values: ProjectionVector = [valueAt(1), valueAt(2), valueAt(3), valueAt(4), valueAt(5)];
  return values.every(isAmount) ? values : null;
}

function grow(base: number, rate: number): ProjectionVector | null {
  if (!isAmount(base) || !Number.isFinite(rate) || rate < -100) return null;
  return project(year => base * (1 + rate / 100) ** year);
}

/** Project one operating expense. Invalid active assumptions yield no forecast. */
export function projectCost(input: CostInput): ProjectionVector | null {
  const { mode, historicalCost, historicalRevenue, revenue, benchmarkRatio, convergeYears } = input;
  if (!isAmount(historicalCost) || !isAmount(historicalRevenue)) return null;
  if (!Array.isArray(revenue) || revenue.length !== DCF_PROJECTION_YEARS || !revenue.every(isAmount)) return null;
  if (mode === "constant-growth") return grow(historicalCost, input.growth);
  if (historicalRevenue === 0) return null;

  const share = historicalCost / historicalRevenue;
  if (mode === "keep-ratio") return project(year => revenue[year - 1] * share);
  if (!isAmount(benchmarkRatio)) return null;
  const target = benchmarkRatio / 100;
  if (mode === "benchmark-growth") {
    // Rebase year zero to the sector cost level, then grow that amount.
    // Applying growth on top of projected sales would count sales growth twice.
    return grow(historicalRevenue * target, input.benchmarkGrowth);
  }
  if (mode !== "converge-benchmark" || !Number.isInteger(convergeYears) ||
      convergeYears < 1 || convergeYears > DCF_PROJECTION_YEARS) return null;
  return project(year => {
    const ratio = year >= convergeYears ? target : share + (target - share) * year / convergeYears;
    return revenue[year - 1] * ratio;
  });
}

/** Closing staff carry forward; only the hiring year's cost is prorated. */
export function projectFte(input: FteInput): FteProjection | null {
  const { mode, historicalCost, currentFte, additionalEmployees } = input;
  if (!Number.isSafeInteger(currentFte) || currentFte < 1 || !isAmount(historicalCost)) return null;
  // An optional missing payroll is stored as zero. Never price new staff at that
  // placeholder; only an explicit benchmark choice supplies an independent rate.
  if (mode !== "benchmark-cpe-growth" && historicalCost === 0) return null;
  const hiring = mode === "salary-and-hires" || mode === "add-employees";
  if (hiring && (!Array.isArray(additionalEmployees) || additionalEmployees.length !== DCF_PROJECTION_YEARS ||
      !additionalEmployees.every(n => Number.isSafeInteger(n) && n >= 0))) return null;
  if (mode === "salary-and-hires" && input.hiringTiming !== "even" && input.hiringTiming !== "start") return null;
  const initialCost = historicalCost / currentFte;
  let costPerEmployee: ProjectionVector | null;
  switch (mode) {
    case "add-employees":
      costPerEmployee = project(() => initialCost);
      break;
    case "salary-and-hires":
    case "grow-cost-per-employee":
      costPerEmployee = grow(initialCost, input.growth);
      break;
    case "benchmark-cpe-growth":
      costPerEmployee = grow(input.benchmarkCost, input.benchmarkGrowth);
      break;
    case "inflation-cpe-growth":
      costPerEmployee = grow(initialCost, input.inflation);
      break;
    default:
      return null;
  }
  if (!costPerEmployee) return null;
  let employees = currentFte;
  const fte = project(year => {
    if (hiring) employees += additionalEmployees[year - 1];
    return employees;
  });
  if (!fte || !fte.every(Number.isSafeInteger)) return null;
  const averageFte = mode === "salary-and-hires" && input.hiringTiming === "even"
    ? project(year => fte[year - 1] - additionalEmployees[year - 1] / 2)
    : fte;
  if (!averageFte) return null;
  const personnelExpenses = project(year => averageFte[year - 1] * costPerEmployee[year - 1]);
  return personnelExpenses ? { fte, averageFte, costPerEmployee, personnelExpenses } : null;
}
