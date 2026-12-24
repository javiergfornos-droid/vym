import { getUnit } from './financial-amounts';
import { getLanguage } from './i18n';

export type WizardSearchParams = { lang?: string; unit?: string; fiscalYear?: string };

// Resolve on each request so the choices also roll over in a warm server process.
const madridYear = new Intl.DateTimeFormat('es-ES', { year: 'numeric', timeZone: 'Europe/Madrid' });

// Keep a single validated context for the language switcher and both navigation directions.
// The navigation components append the language themselves.
export function getWizardContext(searchParams: WizardSearchParams, now = new Date()) {
  const lang = getLanguage(searchParams.lang);
  const unit = getUnit(searchParams.unit);
  const year = Number(madridYear.format(now));
  const yearOptions = [String(year), String(year - 1), String(year - 2)];
  const fiscalYear = yearOptions.find((option) => option === searchParams.fiscalYear) ?? yearOptions[1];
  const query = `unit=${unit}&fiscalYear=${fiscalYear}`;

  return { lang, unit, fiscalYear, yearOptions, query };
}
