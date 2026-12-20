import { getUnit } from './financial-amounts';
import { getLanguage } from './i18n';

export type WizardSearchParams = { lang?: string; unit?: string; fiscalYear?: string };
export const YEAR_OPTIONS = ['2025', '2024'];

// Keep a single validated context for the language switcher and both navigation directions.
// The navigation components append the language themselves.
export function getWizardContext(searchParams: WizardSearchParams) {
  const lang = getLanguage(searchParams.lang);
  const unit = getUnit(searchParams.unit);
  const fiscalYear = YEAR_OPTIONS.find((year) => year === searchParams.fiscalYear) ?? YEAR_OPTIONS[0];
  const query = `unit=${unit}&fiscalYear=${fiscalYear}`;

  return { lang, unit, fiscalYear, query };
}
