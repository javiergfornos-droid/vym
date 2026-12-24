import { decimalPlaces, unitLabel, type Unit } from '@/lib/financial-amounts';
import type { Language } from '@/lib/i18n';
import type { OperatingYears } from '@/lib/valuation/operations';

type Props = { years: OperatingYears; lang: Language; unit: Unit };

export function OperatingProjection({ years, lang, unit }: Props) {
  const es = lang === 'es';
  const locale = es ? 'es-ES' : 'en-US';
  const money = new Intl.NumberFormat(locale, { useGrouping: 'always', maximumFractionDigits: decimalPlaces[unit] });
  const percent = new Intl.NumberFormat(locale, { maximumFractionDigits: 2 });
  const rows = [
    ['revenue', es ? 'Ventas' : 'Revenue'],
    ['cogs', es ? 'Compras / Aprovisionamientos' : 'Purchases / COGS'],
    ['administrativeExpenses', es ? 'Gastos administrativos' : 'Administrative expenses'],
    ['personnelExpenses', es ? 'Gastos de personal' : 'Personnel expenses'],
    ['EBITDA', 'EBITDA'],
    ['margin', es ? 'Margen EBITDA' : 'EBITDA margin'],
  ] as const;
  const title = es ? 'Proyección operativa a cinco años' : 'Five-year operating forecast';
  return (
    <section className="min-w-0 rounded-2xl border border-line bg-white p-4 sm:p-5">
      <h2 className="text-[26px] leading-tight text-slateInk">{title}</h2>
      <p className="mt-2 text-sm text-mutedInk">
        {es ? 'Los gastos se muestran en positivo y se restan al calcular el EBITDA.' : 'Expenses are shown as positive amounts and subtracted from EBITDA.'}
      </p>
      <div className="mt-4 overflow-x-auto" role="region" aria-label={title} tabIndex={0}>
        <table className="w-full text-right text-sm tabular-nums text-slateInk">
          <thead>
            <tr className="bg-ivory">
              <th className="sticky left-0 bg-ivory p-2 text-left font-medium" scope="col">{unitLabel(unit, lang)}</th>
              {years.map((_, i) => <th className="whitespace-nowrap p-2 font-medium" key={i} scope="col">{es ? 'Año' : 'Year'} {i + 1}</th>)}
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
                      {value === null ? '—' : key === 'margin' ? percent.format(value) + '%' : money.format(value)}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
