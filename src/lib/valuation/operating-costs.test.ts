import assert from "node:assert/strict";
import test from "node:test";
import { projectCost, projectFte } from "./operating-costs";
import type { ProjectionVector } from "./types";

const cost = {
  mode: "keep-ratio",
  historicalCost: 1_000,
  historicalRevenue: 2_000,
  revenue: [2_160, 2_332.8, 2_519.424, 2_720.97792, 2_938.6561536],
  growth: 10,
  benchmarkRatio: 42,
  benchmarkGrowth: 8.2,
  convergeYears: 2,
} as const;

const payroll = {
  mode: "add-employees",
  historicalCost: 400,
  currentFte: 10,
  additionalEmployees: [2, 0, 3, 0, 1],
  growth: 10,
  benchmarkCost: 78,
  benchmarkGrowth: 5,
  inflation: 2,
} as const;

function check(actual: ProjectionVector | null | undefined, expected: ProjectionVector) {
  assert.ok(actual);
  expected.forEach((value, i) => {
    assert.ok(Math.abs(actual[i] - value) < 1e-8, `Year ${i + 1}: ${actual[i]} instead of ${value}`);
  });
}

test("The published Speed-track example retains 50%, 15% and 20% without rounding sales or substituting benchmarks", () => {
  const cogs = projectCost(cost);
  const admin = projectCost({ ...cost, historicalCost: 300, benchmarkRatio: 10 });
  const people = projectCost({ ...cost, historicalCost: 400, benchmarkRatio: 18 });
  check(cogs, [1080, 1166.4, 1259.712, 1360.48896, 1469.3280768]);
  assert.ok(cogs && admin && people);
  cost.revenue.forEach((sales, i) => {
    assert.ok(Math.abs(admin[i] / sales - 0.15) < 1e-12);
    assert.ok(Math.abs(people[i] / sales - 0.2) < 1e-12);
    const ebitda = sales - cogs[i] - admin[i] - people[i];
    assert.ok(Math.abs(ebitda / sales - 0.15) < 1e-12);
  });
});

test("Changing annual sales changes ratio-based costs, not constant growth", () => {
  const uneven = { ...cost, revenue: [2_000, 900, 0, 1_000, 4_000] } as const;
  check(projectCost(uneven), [1_000, 450, 0, 500, 2_000]);
  check(projectCost({ ...uneven, mode: "constant-growth" }), [1100, 1210, 1331, 1464.1, 1610.51]);
  check(projectCost({ ...uneven, mode: "constant-growth", growth: -10 }), [900, 810, 729, 656.1, 590.49]);
});

test("Sector growth applies once per year to the normalized base, not to the company's own growth", () => {
  const sector = { ...cost, mode: "benchmark-growth", benchmarkGrowth: 10 } as const;
  check(projectCost(sector), [924, 1016.4, 1118.04, 1229.844, 1352.8284]);
  check(projectCost({ ...sector, benchmarkGrowth: 0 }), [840, 840, 840, 840, 840]);
});

test("Linear convergence changes the ratio, then holds the target on each year's actual forecast sales", () => {
  const scenario = { ...cost, mode: "converge-benchmark", revenue: [1000, 2000, 3000, 4000, 5000] } as const;
  check(projectCost(scenario), [460, 840, 1260, 1680, 2100]);
  check(projectCost({ ...scenario, convergeYears: 1 }), [420, 840, 1260, 1680, 2100]);
  check(projectCost({ ...scenario, convergeYears: 5, benchmarkRatio: 60 }), [520, 1080, 1680, 2320, 3000]);
});

test("Hiring accumulates added staff; other FTE modes do not carry over hidden hires", () => {
  const hires = projectFte(payroll);
  check(hires?.fte, [12, 12, 15, 15, 16]);
  check(hires?.costPerEmployee, [40, 40, 40, 40, 40]);
  check(hires?.personnelExpenses, [480, 480, 600, 600, 640]);
  const salaries = projectFte({ ...payroll, mode: "grow-cost-per-employee" });
  check(salaries?.fte, [10, 10, 10, 10, 10]);
  check(salaries?.personnelExpenses, [440, 484, 532.4, 585.64, 644.204]);
  const inflation = projectFte({ ...payroll, mode: "inflation-cpe-growth" });
  check(inflation?.personnelExpenses, [408, 416.16, 424.4832, 432.972864, 441.63232128]);
  const sector = projectFte({ ...payroll, mode: "benchmark-cpe-growth" });
  check(sector?.personnelExpenses, [819, 859.95, 902.9475, 948.094875, 995.49961875]);
});

test("A missing payroll cannot silently turn new staff into free hires", () => {
  const noPayroll = { ...payroll, historicalCost: 0 };
  assert.equal(projectFte(noPayroll), null);
  assert.equal(projectFte({ ...noPayroll, mode: "inflation-cpe-growth" }), null);
  assert.equal(projectFte({ ...noPayroll, mode: "grow-cost-per-employee" }), null);
  check(projectFte({ ...noPayroll, mode: "benchmark-cpe-growth" })?.personnelExpenses, [819, 859.95, 902.9475, 948.094875, 995.49961875]);
});

test("Invalid active inputs and overflowing forecasts return no values; unused controls cannot change the result", () => {
  for (const convergeYears of [0, 1.5, 6, NaN]) {
    assert.equal(projectCost({ ...cost, mode: "converge-benchmark", convergeYears }), null);
  }
  assert.equal(projectCost({ ...cost, historicalRevenue: 0 }), null);
  assert.equal(projectCost({ ...cost, revenue: [1, 2, Infinity, 4, 5] }), null);
  assert.equal(projectCost({ ...cost, mode: "constant-growth", growth: -101 }), null);
  assert.equal(projectCost({ ...cost, mode: "constant-growth", growth: 1e100 }), null);
  assert.equal(projectFte({ ...payroll, currentFte: 0 }), null);
  assert.equal(projectFte({ ...payroll, additionalEmployees: [1, 2] }), null);
  assert.equal(projectFte({ ...payroll, additionalEmployees: [1, 2, -1, 0, 0] }), null);
  assert.equal(projectFte({ ...payroll, additionalEmployees: [0, 0.5, 0, 0, 0] }), null);
  assert.deepEqual(projectCost({ ...cost, growth: NaN, convergeYears: 0 }), projectCost(cost));
  check(projectCost({ ...cost, historicalCost: 0 }), [0, 0, 0, 0, 0]);
});
