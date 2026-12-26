'use client';

import { Fragment, useCallback, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';

import { formatAmount, formatEuros, fromCents, revenueBand, type Unit } from '@/lib/financial-amounts';
import type { Language } from '@/lib/i18n';
import { EMPTY_INCOME, incomeTotals, isExpense, restoreIncome, type IncomeKey } from '@/lib/statements';
import { useWizardValues } from '@/lib/use-wizard-values';
import { readWizardStorage, WIZARD_STORAGE_KEYS, writeWizardStorage } from '@/lib/wizard-storage';
import { StatementHeader, StatementRow } from './statement-rows';
import { WizardResetActions } from './wizard-reset-actions';

const items: Record<IncomeKey, Record<Language, string>> = {
  sales: { es: 'Ventas / Ingresos', en: 'Sales / Revenue' },
  purchases: { es: 'Consumo de mercaderías', en: 'Cost of goods sold' },
  adminExpenses: { es: 'Gastos administrativos', en: 'Administrative expenses' },
  personnelExpenses: { es: 'Gastos de personal', en: 'Personnel expenses' },
  amortizations: { es: 'Amortizaciones', en: 'Depreciation and amortization' },
  financialIncome: { es: 'Ingresos financieros', en: 'Financial income' },
  financialExpenses: { es: 'Gastos financieros', en: 'Financial expenses' },
  corporateTax: { es: 'Impuesto sobre sociedades', en: 'Corporate income tax' },
};

type Props = { lang: Language; unit: Unit; fiscalYear: string };

export function IncomeStatementForm({ lang, unit, fiscalYear }: Props) {
  const router = useRouter();
  const es = lang === 'es';
  const initial = useMemo(() => ({ ...EMPTY_INCOME, unit }), [unit]);
  const restore = useCallback((saved: typeof initial) => restoreIncome(saved, unit), [unit]);
  const [values, setValues] = useWizardValues(WIZARD_STORAGE_KEYS.incomeStatement, initial, restore);
  const [previousBand, setPreviousBand] = useState('');
  const [resetKey, setResetKey] = useState(0);
  const question = useRef<HTMLDivElement>(null);
  const totals = incomeTotals(values, unit);
  const suggested = revenueBand(totals.revenue);
  const next = () => router.push(`/wizard/balance-sheet?unit=${unit}&fiscalYear=${fiscalYear}&lang=${lang}`);
  const companyData = () => readWizardStorage<{ revenueBand?: string }>(WIZARD_STORAGE_KEYS.company, {});
  const confirmBand = (form: HTMLFormElement | null, update: boolean) => {
    // Amounts can still be edited while the range question is visible.
    if (!form?.reportValidity()) return;
    if (update) writeWizardStorage(WIZARD_STORAGE_KEYS.company, { ...companyData(), revenueBand: suggested });
    next();
  };
  const amount = (cents: number) => formatAmount(fromCents(cents, unit), lang);
  const percentage = new Intl.NumberFormat(es ? 'es-ES' : 'en-US', {
    style: 'percent', minimumFractionDigits: 1, maximumFractionDigits: 1,
  });
  const margin = (ratio: number | null) => ratio === null ? '—' : percentage.format(ratio);
  const indicators = [
    ['EBITDA', amount(totals.ebitda)],
    ['EBIT', amount(totals.ebit)],
    [es ? 'Margen EBITDA' : 'EBITDA margin', margin(totals.ebitdaMargin)],
    [es ? 'Margen EBIT' : 'EBIT margin', margin(totals.ebitMargin)],
  ];

  return (
    <form
      id="income-form"
      className="space-y-5"
      onSubmit={(event) => {
        event.preventDefault();
        const band = companyData().revenueBand;
        if (band && band !== suggested) {
          setPreviousBand(band);
          requestAnimationFrame(() => question.current?.focus());
          return;
        }
        next();
      }}
    >
      <WizardResetActions lang={lang} onClearScreen={() => {
        setValues(initial);
        setPreviousBand('');
        setResetKey((current) => current + 1);
      }} />
      <p className="text-sm leading-relaxed text-mutedInk">
        {es
          ? 'Solo las ventas son obligatorias (*). Puedes introducir los gastos con o sin signo: VYM los mostrará en negativo al salir de cada casilla.'
          : 'Only revenue is required (*). Enter expenses with or without a minus sign. VYM will show them as negative when you leave each field.'}
      </p>
      <div key={resetKey}>
        <StatementHeader unit={unit} lang={lang} />
        {(Object.keys(items) as IncomeKey[]).map((key) => (
          <Fragment key={key}>
            <StatementRow
              lang={lang} unit={unit} label={items[key][lang]} required={key === 'sales'}
              value={values[key]} expense={isExpense(key)}
              onChange={(value) => {
                if (key === 'sales') setPreviousBand('');
                setValues((prev) => ({ ...prev, [key]: value }));
              }}
            />
            {key === 'purchases' && (
              <p className="px-2 pt-1 text-sm text-mutedInk">
                {es ? 'Usa el consumo de la cuenta de resultados, no el total de compras del ejercicio.'
                  : 'Use the cost of goods sold from the income statement, not total purchases for the year.'}
              </p>
            )}
            {key === 'personnelExpenses' && <StatementRow lang={lang} unit={unit} label="EBITDA" totalCents={totals.ebitda} />}
            {key === 'amortizations' && <StatementRow lang={lang} unit={unit} label="EBIT" totalCents={totals.ebit} />}
            {key === 'financialExpenses' && (
              <StatementRow lang={lang} unit={unit} label={es ? 'Resultado antes de impuestos (EBT)' : 'Earnings before tax (EBT)'} totalCents={totals.ebt} />
            )}
            {key === 'corporateTax' && (
              <StatementRow lang={lang} unit={unit} label={es ? 'Beneficio / pérdida neta' : 'Net profit / loss'} totalCents={totals.netIncome} />
            )}
          </Fragment>
        ))}
      </div>
      <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {indicators.map(([label, value]) => (
          <div className="min-w-0 rounded-xl border border-line px-3 py-3" key={label}>
            <dt className="text-xs uppercase tracking-[0.12em] text-mutedInk">{label}</dt>
            <dd className="mt-1 break-words text-xl tabular-nums text-slateInk">{value}</dd>
          </div>
        ))}
      </dl>
      {values.sales !== '' && totals.operatingCosts === 0 && (
        <p role="status" className="border-l-2 border-amber-600 bg-amber-50/60 px-4 py-3 text-sm text-amber-950">
          {es ? 'No has indicado gastos operativos. Si continúas, se calcularán como cero.'
            : 'No operating expenses entered. If you continue, they will count as zero.'}
        </p>
      )}
      {previousBand && (
        <div ref={question} role="group" aria-labelledby="range-question" tabIndex={-1}
          className="scroll-mt-28 space-y-3 rounded-xl border border-line bg-ivory p-4 focus:outline-accent">
          <p id="range-question">
            {es
              ? `Las ventas de ${formatEuros(totals.revenue, lang)} corresponden al rango ${suggested}, pero elegiste ${previousBand}. ¿Quieres actualizar el rango para seleccionar empresas comparables?`
              : `Revenue of ${formatEuros(totals.revenue, lang)} falls in the ${suggested} range. You chose ${previousBand}. Update the range for comparable companies?`}
          </p>
          <div className="flex flex-wrap gap-2 text-sm">
            <button type="button" className="rounded-full bg-accent px-4 py-2 text-ivory"
              onClick={(event) => confirmBand(event.currentTarget.form, true)}>
              {es ? 'Actualizar y continuar' : 'Update and continue'}
            </button>
            <button type="button" className="rounded-full border border-line bg-white px-4 py-2"
              onClick={(event) => confirmBand(event.currentTarget.form, false)}>
              {es ? 'Mantener el rango inicial' : 'Keep original range'}
            </button>
          </div>
        </div>
      )}
    </form>
  );
}
