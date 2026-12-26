'use client';

import { useState } from 'react';
import { unitLabel, type Unit } from '@/lib/financial-amounts';
import type { Language } from '@/lib/i18n';
import type { OperatingYears } from '@/lib/valuation/operations';

type Props = { years: OperatingYears; lang: Language; unit: Unit };

type ChartProps = {
  label: string;
  unit: string;
  yearLabel: string;
  values: number[];
  format: (value: number) => string;
};

function ProjectionChart({ label, unit, yearLabel, values, format }: ChartProps) {
  // Both signs share one zero line. Keep the plot in the original scale, even
  // when the user requests equivalent euro labels.
  const low = Math.min(0, ...values);
  const span = Math.max(0, ...values) - low || 1;
  const zero = -low / span * 100;
  return (
    <figure className="min-w-0">
      <figcaption className="mb-2 flex flex-wrap items-baseline justify-between gap-x-3">
        <span className="text-lg font-semibold text-accent">{label}</span>
        <span className="text-xs text-mutedInk">{unit}</span>
      </figcaption>
      <dl className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-3 text-sm tabular-nums">
        {values.map((value, i) => {
          const width = Math.abs(value) / span * 100;
          return (
            <div className="contents" key={i}>
              <dt className="text-mutedInk">{yearLabel} {i + 1}</dt>
              <dd aria-hidden="true" className="relative h-7">
                <span className="absolute inset-y-0 w-px bg-line" style={{ left: `${zero}%` }} />
                <span
                  className={`absolute top-2 h-3 rounded-sm ${value < 0 ? 'bg-red-800' : 'bg-accent'}`}
                  style={{ left: `${value < 0 ? zero - width : zero}%`, width: `${width}%` }}
                />
              </dd>
              <dd className="max-w-36 break-words text-right">{format(value)}</dd>
            </div>
          );
        })}
      </dl>
    </figure>
  );
}

export function OperatingProjection({ years, lang, unit }: Props) {
  const [showEuros, setShowEuros] = useState(false);
  const es = lang === 'es';
  const yearLabel = es ? 'Año' : 'Year';
  const displayUnit = unitLabel(showEuros ? 'eur' : unit, lang);
  const scale = showEuros ? { eur: 1, 'k-eur': 1_000, 'm-eur': 1_000_000 }[unit] : 1;
  const number = new Intl.NumberFormat(es ? 'es-ES' : 'en-US', {
    useGrouping: 'always', minimumFractionDigits: 1, maximumFractionDigits: 1,
  });
  const money = (value: number) => Number.isFinite(value * scale) ? number.format(value * scale) : '—';
  const rows = [
    ['revenue', es ? 'Ventas' : 'Revenue'],
    ['cogs', es ? 'Consumo de mercaderías' : 'Cost of goods sold'],
    ['administrativeExpenses', es ? 'Gastos administrativos' : 'Administrative expenses'],
    ['personnelExpenses', es ? 'Gastos de personal' : 'Personnel expenses'],
    ['EBITDA', 'EBITDA'],
    ['margin', es ? 'Margen EBITDA' : 'EBITDA margin'],
  ] as const;
  const title = es ? 'Proyección operativa a cinco años' : 'Five-year operating forecast';
  return (
    <section className="min-w-0 rounded-2xl border border-line bg-white p-4 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-[26px] leading-tight text-slateInk">{title}</h2>
        {unit !== 'eur' && (
          <div className="inline-flex rounded-full border border-line p-0.5" role="group"
            aria-label={es ? 'Unidad de la proyección' : 'Forecast unit'}>
            {([unit, 'eur'] as const).map(choice => {
              const active = showEuros === (choice === 'eur');
              return (
                <button key={choice} type="button" aria-pressed={active} onClick={() => setShowEuros(choice === 'eur')}
                  className={`rounded-full px-3 py-2 text-sm ${active ? 'bg-accent text-ivory' : 'text-slateInk hover:bg-ivory'}`}>
                  {unitLabel(choice, lang)}
                </button>
              );
            })}
          </div>
        )}
      </div>
      <p className="mt-2 text-sm text-mutedInk">
        {es ? 'Los gastos se muestran en positivo y se restan al calcular el EBITDA.' : 'Expenses are shown as positive amounts and subtracted from EBITDA.'}
      </p>
      <div className="mt-4 overflow-x-auto" role="region" aria-label={title} tabIndex={0}>
        <table className="w-full text-right text-sm tabular-nums text-slateInk">
          <thead>
            <tr className="bg-ivory">
              <th className="sticky left-0 bg-ivory p-2 text-left font-medium" scope="col">{displayUnit}</th>
              {years.map((_, i) => <th className="whitespace-nowrap p-2 font-medium" key={i} scope="col">{yearLabel} {i + 1}</th>)}
            </tr>
          </thead>
          <tbody>
            {rows.map(([key, label]) => (
              <tr className={key === 'EBITDA' ? 'border-t-2 border-accent font-semibold' : 'border-t border-line'} key={key}>
                <th scope="row" className="sticky left-0 max-w-36 break-words bg-white px-2 py-3 text-left [font-weight:inherit]">{label}</th>
                {years.map((year, i) => {
                  const value = year[key];
                  return (
                    <td key={i} className="whitespace-nowrap p-2">
                      {value === null ? '—' : key === 'margin' ? number.format(value) + '%' : money(value)}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="mt-4 grid gap-6 border-t border-line pt-4 md:grid-cols-2 md:gap-10">
        <ProjectionChart label={es ? 'Ventas' : 'Revenue'} unit={displayUnit} yearLabel={yearLabel}
          values={years.map(year => year.revenue)} format={money} />
        <ProjectionChart label="EBITDA" unit={displayUnit} yearLabel={yearLabel}
          values={years.map(year => year.EBITDA)} format={money} />
      </div>
    </section>
  );
}
