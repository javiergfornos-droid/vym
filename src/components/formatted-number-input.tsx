'use client';

import { useId, useRef, useState } from 'react';
import { formatAmount, parseAmount, type Unit } from '@/lib/financial-amounts';
import type { Language } from '@/lib/i18n';
import { signedExpense } from '@/lib/statements';

type Props = {
  lang: Language;
  unit: Unit;
  value: string;
  onChange: (value: string) => void;
  label: string;
  expense?: boolean;
  required?: boolean;
};

export function FormattedNumberInput({ lang, unit, value, onChange, label, expense, required }: Props) {
  const id = useId();
  const beforeEdit = useRef(value);
  const [draft, setDraft] = useState<string | null>(null);
  const [showError, setShowError] = useState(false);
  const invalid = draft !== null && parseAmount(draft, lang, unit) === null;
  const missing = required && !value;
  const negativeSales = required && Number(value) < 0;
  const error = invalid
    ? lang === 'es' ? 'Revisa el importe. Ejemplo: 1.250,50' : 'Check the amount. Example: 1,250.50'
    : negativeSales ? lang === 'es' ? 'Las ventas no pueden ser negativas.' : 'Revenue cannot be negative.'
      : missing ? lang === 'es' ? 'Introduce las ventas del ejercicio.' : 'Enter revenue for the year.' : '';

  return (
    <div className="min-w-0">
      <input
        id={id}
        aria-label={label}
        aria-invalid={Boolean(error && showError)}
        aria-describedby={error && showError ? id + '-error' : undefined}
        required={required}
        ref={(input) => input?.setCustomValidity(error)}
        className="w-full min-w-0 scroll-mt-28 rounded-lg border border-line bg-white px-2.5 py-2 text-right tabular-nums text-slateInk outline-none focus:border-accent focus:ring-2 focus:ring-accent/10 aria-invalid:border-red-700"
        inputMode="decimal"
        type="text"
        value={draft ?? formatAmount(value, lang)}
        onFocus={() => {
          if (draft !== null) return;
          beforeEdit.current = value;
          setDraft(lang === 'es' ? value.replace('.', ',') : value);
        }}
        onInvalid={(event) => {
          event.preventDefault();
          setShowError(true);
          if (event.currentTarget.form?.querySelector(':invalid') === event.currentTarget) event.currentTarget.focus();
        }}
        onBlur={() => {
          if (invalid || negativeSales) setShowError(true);
          if (!invalid) setDraft(null);
        }}
        onChange={(event) => {
          const raw = event.target.value;
          const parsed = parseAmount(raw, lang, unit);
          setDraft(raw);
          setShowError(false);
          // A typo must not save a partial value (e.g. the first digit of "1o00").
          if (parsed === null) onChange(beforeEdit.current);
          else onChange(expense ? signedExpense(parsed) : parsed);
        }}
      />
      {error && showError && <p id={id + '-error'} role="alert" className="mt-1 text-sm text-red-800">{error}</p>}
    </div>
  );
}
