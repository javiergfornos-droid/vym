import assert from 'node:assert/strict';
import test from 'node:test';
import { getWizardContext } from './wizard-query';

test('Fiscal years roll over at New Year in Madrid, defaulting to the previous year', () => {
  const before = new Date('2026-12-31T22:59:59Z');
  const after = new Date('2026-12-31T23:00:00Z');
  assert.deepEqual(getWizardContext({}, before).yearOptions, ['2026', '2025', '2024']);
  assert.equal(getWizardContext({}, before).fiscalYear, '2025');
  assert.deepEqual(getWizardContext({}, after).yearOptions, ['2027', '2026', '2025']);
  assert.equal(getWizardContext({}, after).fiscalYear, '2026');

  const selection = { unit: 'k-eur', fiscalYear: '2025', lang: 'en' };
  assert.equal(getWizardContext(selection, after).query, 'unit=k-eur&fiscalYear=2025');
  assert.equal(getWizardContext({ fiscalYear: '2024' }, after).fiscalYear, '2026');
});
