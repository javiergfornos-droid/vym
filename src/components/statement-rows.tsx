import { formatAmount, formatEuros, fromCents, toCents, unitLabel, type Unit } from '@/lib/financial-amounts';
import type { Language } from '@/lib/i18n';
import { FormattedNumberInput } from './formatted-number-input';

type Context = { unit: Unit; lang: Language };
type RowProps = Context & { label: string } & (
  | { value: string; onChange: (value: string) => void; expense?: boolean; required?: boolean }
  | { totalCents: number }
);

function columns(unit: Unit) {
  return unit === 'eur'
    ? 'grid-cols-1 sm:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]'
    : 'grid-cols-2 sm:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)_minmax(0,1fr)]';
}

export function StatementHeader({ unit, lang }: Context) {
  return (
    <div className={`grid items-end gap-x-3 border-b border-line px-2 pb-2 text-right text-sm text-mutedInk ${columns(unit)}`}>
      <span className="hidden text-left sm:block">{lang === 'es' ? 'Concepto' : 'Item'}</span>
      <span>{unitLabel(unit, lang)}</span>
      {unit !== 'eur' && <span>{lang === 'es' ? 'Equivalente en €' : 'Euro equivalent'}</span>}
    </div>
  );
}

export function StatementRow(props: RowProps) {
  const { unit, lang, label } = props;
  const total = 'totalCents' in props;
  const cents = total ? props.totalCents : toCents(props.value, unit);
  const title = label + (!total && props.required ? ' *' : '');
  return (
    <div className={`grid items-center gap-x-3 gap-y-1.5 px-2 ${columns(unit)} ${
      total ? 'rounded-lg bg-accent/[0.065] py-3 font-semibold text-accent' : 'border-b border-line/60 py-2.5'
    }`}>
      <div className="col-span-full min-w-0 leading-snug sm:col-span-1">{title}</div>
      {total ? (
        <span className="break-words pr-2.5 text-right tabular-nums">{formatAmount(fromCents(cents, unit), lang)}</span>
      ) : (
        <FormattedNumberInput
          lang={lang}
          unit={unit}
          label={label + ' (' + unitLabel(unit, lang) + ')'}
          expense={props.expense}
          required={props.required}
          value={props.value}
          onChange={props.onChange}
        />
      )}
      {unit !== 'eur' && (
        <span className="min-w-0 break-words text-right text-sm tabular-nums text-mutedInk">
          {!total && !props.value ? '—' : formatEuros(cents, lang)}
        </span>
      )}
    </div>
  );
}
