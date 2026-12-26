import assert from 'node:assert/strict';
import test from 'node:test';
import { calculateDcf, projectOperations, projectSales, type HistoricalFinancials } from './index';
import { targetGrowthPercent } from './operations';
import { forecastAmount } from '../financial-amounts';

const historical: HistoricalFinancials = {
  revenue: 2000, cogs: 1000, administrativeExpenses: 300, personnelExpenses: 400,
  depreciationAndAmortization: 100, financialIncome: 0, financialExpenses: 20, corporateTax: 45,
  fixedAssetsGross: 400, intangibleAssetsGross: 100, longTermInvestments: 50, inventories: 80,
  accountsReceivable: 250, otherAssets: 10, cash: 110, shareCapital: 200, reserves: 100,
  longTermFinancialDebt: 300, provisions: 0, shortTermFinancialDebt: 150, suppliers: 200, otherLiabilities: 50,
};
const sales = {
  mode: 'initial-plus-growth', growth: 8, rates: [10, -10, 0, 20, 0], firstYear: 100,
  target: 1600, constant: 2000, additional: 0,
} as const;
const purchases = { mode: 'keep-ratio', growth: 3, convergeYears: 3, benchmarkRatio: 42 } as const;
const plan = {
  sales, purchases, benchmarkGrowth: 8.2, admin: { ...purchases, benchmarkRatio: 10 },
  personnel: { ...purchases, benchmarkRatio: 18 },
};

function near(actual: number, expected: number) {
  assert.ok(Math.abs(actual - expected) < 1e-8, `${actual} vs ${expected}`);
}

test('Annual and benchmark sales growth compound on the recurring business only', () => {
  const rates = projectSales(2000, { ...sales, mode: 'year-by-year-growth', additional: 200 }, 8.2);
  assert.ok(rates);
  [2400, 2180, 2180, 2576, 2576].forEach((value, i) => near(rates[i], value));
  const benchmark = projectSales(100, { ...sales, mode: 'benchmark-growth', additional: 50 }, 10);
  assert.ok(benchmark);
  near(benchmark[4], 211.051);
  assert.deepEqual(projectSales(100, { ...sales, mode: 'constant-5y', additional: 100 }, 10),
    [2100, 2100, 2100, 2100, 2100]);
});

test('A target path has four compounding intervals, preserves endpoints and supports zero', () => {
  const target = { ...sales, mode: 'year1-year5' } as const;
  assert.deepEqual(projectSales(1000, target, 8), [100, 200, 400, 800, 1600]);
  assert.deepEqual(projectSales(1000, { ...target, firstYear: 0 }, 8), [0, 400, 800, 1200, 1600]);
});

test('Forecast inputs preserve the amount in each locale and distinguish missing sales from explicit zero', () => {
  for (const [lang, text, decimal] of [['es', '2.000', '0,5'], ['en', '2,000', '0.5']] as const) {
    const annual = (raw: string) => projectSales(2000, {
      ...sales, mode: 'constant-5y', constant: forecastAmount(raw, lang, 'k-eur'),
      additional: forecastAmount('', lang, 'k-eur', true),
    }, 8.2);
    assert.deepEqual(annual(text), [2000, 2000, 2000, 2000, 2000]);
    assert.equal(annual(decimal)?.[4], 0.5);
    assert.equal(annual('0')?.[4], 0);
    for (const raw of ['', '2x5', '-20']) assert.equal(annual(raw), null);
    assert.ok(Number.isNaN(forecastAmount('oops', lang, 'eur', true)));
  }
});

test('Target growth describes recurring sales between years 1 and 5, not the change from historical sales', () => {
  const path = projectSales(2000, { ...sales, mode: 'year1-year5', firstYear: 1000, target: 2000, additional: 200 }, 8.2);
  assert.ok(path);
  near(targetGrowthPercent(1000, 2000)!, 18.9207115002721);
  near(path[1] - 200, (path[0] - 200) * (1 + targetGrowthPercent(1000, 2000)! / 100));
  assert.equal(targetGrowthPercent(0, 2000), null);
  assert.equal(targetGrowthPercent(2000, 0), null);
});

test('The five operating rows feed the DCF without reapplying growth or subtracting costs twice', () => {
  const forecast = projectOperations(historical, plan);
  assert.ok(forecast.assumptions && forecast.years);
  const dcf = calculateDcf({
    historical, assumptions: {
      ...forecast.assumptions, capexFixedAssets: [5, 5, 5, 5, 5], capexIntangibleAssets: [2, 2, 2, 2, 2],
      dsoDays: 45.625, dioDays: 29.2, dpoDays: 73, wacc: 0.08, terminalGrowth: 0.02,
    },
  });
  assert.deepEqual(dcf.errors, []);
  assert.equal(dcf.cashFlowProjection.years.length, 5);
  forecast.years.forEach((y, i) => {
    near(y.EBITDA, 300 * 1.08 ** (i + 1));
    near(dcf.cashFlowProjection.years[i].EBITDA, y.EBITDA);
    near(y.margin!, 15);
  });
  near(dcf.years[5].revenue, 2938.6561536);
  near(dcf.years[5].cogs, 1469.3280768);
  near(dcf.years[5].depreciationAndAmortization, 103.5);
  // Year 1: change in NWC 9.12; NOPAT 167.475; D&A 100.7; CAPEX 7.
  near(dcf.years[1].deltaNWC, 9.12);
  near(dcf.years[1].FCFF, 252.055);
});

test('Invalid active inputs suppress the forecast; a zero projected year has no margin', () => {
  const bad = projectOperations(historical, { ...plan, sales: { ...sales, growth: -101 } });
  assert.equal(bad.assumptions, null);
  assert.equal(bad.years, null);
  assert.equal(projectOperations(historical, { ...plan, sales: { ...sales, growth: NaN } }).years, null);
  const zero = projectOperations(historical, { ...plan, sales: { ...sales, growth: -100 } });
  assert.equal(zero.years?.[0].margin, null);
  assert.equal(zero.years?.[0].EBITDA, 0);
  assert.equal(projectOperations(historical, { ...plan, purchases: { ...purchases, mode: 'converge-benchmark', convergeYears: 6 } }).assumptions, null);
});

test('Headcount selection replaces the percentage-based payroll inside the projection', () => {
  const forecast = projectOperations(historical, {
    ...plan, payroll: {
      mode: 'add-employees', currentFte: 10, additionalEmployees: [1, 0, 2, 0, 0],
      growth: 3, benchmarkCost: 78, inflation: 2,
    },
  });
  assert.deepEqual(forecast.assumptions?.personnelExpenses, [440, 440, 520, 520, 520]);
  near(forecast.years![0].EBITDA, 316);
});

test('Salary growth, mid-year hires and carry-forward reach EBITDA and DCF exactly once', () => {
  const payroll = {
    mode: 'salary-and-hires', currentFte: 10, additionalEmployees: [2, 0, 1, 0, 0],
    growth: 3, benchmarkCost: 78, inflation: 2, hiringTiming: 'even',
  } as const;
  const forecast = projectOperations(historical, { ...plan, payroll });
  assert.ok(forecast.assumptions && forecast.years && forecast.payroll);
  assert.deepEqual(forecast.payroll.fte, [12, 12, 13, 13, 13]);
  assert.deepEqual(forecast.payroll.averageFte, [11, 12, 12.5, 13, 13]);
  near(forecast.payroll.costPerEmployee[0], 41.2);
  near(forecast.years[0].personnelExpenses, 453.2);
  near(forecast.years[1].personnelExpenses, 509.232);
  near(forecast.years[2].personnelExpenses, 546.3635);
  near(forecast.years[0].EBITDA, 302.8);
  const dcf = calculateDcf({
    historical, assumptions: {
      ...forecast.assumptions, capexFixedAssets: [5, 5, 5, 5, 5], capexIntangibleAssets: [2, 2, 2, 2, 2],
      dsoDays: 45.625, dioDays: 29.2, dpoDays: 73, wacc: 0.08, terminalGrowth: 0.02,
    },
  });
  assert.deepEqual(dcf.errors, []);
  near(dcf.years[1].EBITDA, 302.8);
  const january = projectOperations(historical, { ...plan, payroll: { ...payroll, hiringTiming: 'start' } });
  near(january.years![0].personnelExpenses, 494.4);
  near(january.years![1].personnelExpenses, 509.232);
  const invalidHires = { ...payroll, additionalEmployees: [2, 0, -1, 0, 0] };
  assert.equal(projectOperations(historical, { ...plan, payroll: invalidHires }).years, null);
});
