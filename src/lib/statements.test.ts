import assert from 'node:assert/strict';
import test from 'node:test';
import { formatAmount, formatEuros, fromCents, parseAmount, revenueBand, toCents } from './financial-amounts';
import { EMPTY_INCOME, incomeTotals, restoreBalance, restoreIncome, signedExpense } from './statements';

test('Local thousands, decimals and pasted signs preserve the amount', () => {
  for (const [lang, text, display] of [['es', '1.250.000,50', '1.250.000,50'], ['en', '1,250,000.50', '1,250,000.50']] as const) {
    const value = parseAmount(text, lang, 'eur');
    assert.equal(value, '1250000.50');
    assert.equal(formatAmount(value!, lang), display);
    assert.equal(parseAmount('−' + text, lang, 'eur'), '-1250000.50');
  }
  assert.equal(parseAmount('1.000', 'es', 'k-eur'), '1000');
  assert.equal(parseAmount('1,000', 'en', 'k-eur'), '1000');
  assert.equal(parseAmount('1..200', 'es', 'eur'), null);
  assert.equal(parseAmount('2,5M', 'es', 'm-eur'), null);
  assert.equal(parseAmount('1,25', 'es', 'm-eur'), '1.25');
  assert.equal(formatEuros(toCents('-0.00000001', 'm-eur'), 'es'), '-0,01 €');
  assert.equal(formatEuros(toCents('-1.25', 'k-eur'), 'en'), '-€1,250');
});

test('Mixed signs and previous sessions produce the same results across scales', () => {
  const historical = {
    ...EMPTY_INCOME, sales: '2000', purchases: '1000', adminExpenses: '-300',
    personnelExpenses: '400', amortizations: '100', financialExpenses: '20', corporateTax: '45',
  };
  const migrated = restoreIncome(historical, 'k-eur');
  assert.equal(migrated.adminExpenses, '-300');
  assert.equal(signedExpense('300'), signedExpense('-300'));
  assert.equal(signedExpense('0'), '0');
  for (const unit of ['eur', 'k-eur', 'm-eur'] as const) {
    const values = restoreIncome(migrated, unit);
    const totals = incomeTotals(values, unit);
    assert.equal(totals.ebitda, 30_000_000);
    assert.equal(totals.ebit, 20_000_000);
    assert.equal(totals.ebt, 18_000_000);
    assert.equal(totals.netIncome, 13_500_000);
    assert.equal(totals.ebitdaMargin, 0.15);
    assert.equal(totals.ebitMargin, 0.1);
    assert.equal(fromCents(totals.revenue, unit), values.sales);
    assert.equal(revenueBand(totals.revenue), '1-3m');
  }
  assert.deepEqual(restoreBalance({ assets: ['12.34', ''], liabilities: ['-1.5'], unit: 'k-eur' }, 'eur'),
    { assets: ['12340', ''], liabilities: ['-1500'], unit: 'eur' });
});

test('Financing and tax affect only the appropriate subtotals, including a loss of one cent', () => {
  for (const sign of ['', '-']) {
    const income = {
      ...EMPTY_INCOME, sales: '1000', purchases: '-700', amortizations: '100',
      financialIncome: '10.05', financialExpenses: sign + '209.99', corporateTax: sign + '0.07',
    };
    const totals = incomeTotals(income, 'eur');
    assert.equal(totals.ebitda, 30_000);
    assert.equal(totals.ebit, 20_000);
    assert.equal(totals.ebt, 6);
    assert.equal(totals.netIncome, -1);
  }
  const loss = { ...EMPTY_INCOME, sales: '1', purchases: '-1.1', financialExpenses: '-0.00000001', unit: 'm-eur' } as const;
  for (const unit of ['eur', 'k-eur', 'm-eur'] as const) {
    const totals = incomeTotals(restoreIncome(loss, unit), unit);
    assert.equal(totals.ebt, -10_000_001);
    assert.equal(totals.netIncome, totals.ebt);
  }
});

test('Legacy decimal strings retain their scale after loading and reloading', () => {
  const saved = restoreIncome({ sales: '1000.000', purchases: '500' }, 'eur');
  assert.equal(saved.sales, '1000');
  assert.equal(saved.purchases, '-500');
  assert.equal(incomeTotals(restoreIncome(saved, 'eur'), 'eur').ebitda, 50_000);
  assert.equal(restoreIncome(saved, 'k-eur').sales, '1');
  assert.equal(restoreIncome({ sales: '1250.50', unit: 'eur' }, 'eur').sales, '1250.50');
  assert.deepEqual(restoreBalance({ assets: ['1.005', '1.0049'], liabilities: ['-1.005', '-0.005'] }, 'eur'),
    { assets: ['1.01', '1'], liabilities: ['-1.01', '-0.01'], unit: 'eur' });
});

test('Statements saved in different units keep amounts and ratios in any display unit', () => {
  const income = { sales: '2000.000010', purchases: '-1000', unit: 'k-eur' } as const;
  const balance = { assets: ['0.25'], liabilities: ['0.20'], unit: 'm-eur' as const };
  for (const unit of ['eur', 'k-eur', 'm-eur'] as const) {
    const restored = restoreIncome(income, unit);
    const { assets, liabilities } = restoreBalance(balance, unit);
    assert.equal(incomeTotals(restored, unit).revenue, 200_000_001);
    assert.equal(toCents(assets[0], unit), 25_000_000);
    assert.equal((Number(liabilities[0]) / Math.abs(Number(restored.purchases))) * 365, 73);
  }
});

test('Revenue thresholds are unambiguous to the cent, including exactly €10m', () => {
  for (const [euros, band] of [
    ['999999.99', '<1m'], ['1000000', '1-3m'], ['2999999.99', '1-3m'], ['3000000', '3-5m'],
    ['5000000', '5-10m'], ['10000000', '5-10m'], ['10000000.01', '>10m'],
  ]) assert.equal(revenueBand(toCents(euros, 'eur')), band);
});

test('Blank operating expenses count as zero and zero revenue does not create infinite margins', () => {
  const totals = incomeTotals({ ...EMPTY_INCOME, sales: '150', financialExpenses: '-10' }, 'eur');
  assert.equal(totals.ebitda, 15000);
  assert.equal(totals.operatingCosts, 0);
  assert.equal(incomeTotals({ ...EMPTY_INCOME, sales: '0' }, 'eur').ebitMargin, null);
});
