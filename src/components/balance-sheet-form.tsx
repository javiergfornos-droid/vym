'use client';

import { useCallback, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';

import { toCents, type Unit } from '@/lib/financial-amounts';
import type { Language } from '@/lib/i18n';
import { restoreBalance } from '@/lib/statements';
import { useWizardValues } from '@/lib/use-wizard-values';
import { WIZARD_STORAGE_KEYS } from '@/lib/wizard-storage';
import { StatementHeader, StatementRow } from './statement-rows';
import { WizardResetActions } from './wizard-reset-actions';

type Props = {
  lang: Language;
  unit: Unit;
  nextHref: string;
  labels: {
    assets: string;
    equityAndLiabilities: string;
    assetsItems: string[];
    liabilitiesItems: string[];
    totalAssets: string;
    totalEquityAndLiabilities: string;
  };
};

export function BalanceSheetForm({ lang, unit, nextHref, labels }: Props) {
  const router = useRouter();
  const initial = useMemo(() => ({
    assets: Array<string>(labels.assetsItems.length).fill(''),
    liabilities: Array<string>(labels.liabilitiesItems.length).fill(''),
    unit,
  }), [unit, labels.assetsItems.length, labels.liabilitiesItems.length]);
  const restore = useCallback((saved: typeof initial) => restoreBalance(saved, unit), [unit]);
  const [values, setValues] = useWizardValues(WIZARD_STORAGE_KEYS.balanceSheet, initial, restore);
  const [resetKey, setResetKey] = useState(0);
  const sections = [
    { key: 'assets', title: labels.assets, items: labels.assetsItems, total: labels.totalAssets },
    { key: 'liabilities', title: labels.equityAndLiabilities, items: labels.liabilitiesItems, total: labels.totalEquityAndLiabilities },
  ] as const;

  return (
    <form id="balance-form" className="space-y-6" onSubmit={(event) => {
      event.preventDefault();
      router.push(nextHref);
    }}>
      <WizardResetActions lang={lang} onClearScreen={() => {
        setValues(initial);
        setResetKey((current) => current + 1);
      }} />
      <div key={resetKey} className="grid items-start gap-6 xl:grid-cols-2">
        {sections.map(({ key, title, items, total }) => (
          <section key={key} className="min-w-0 rounded-2xl border border-line bg-ivory/30 p-2 sm:p-4">
            <h2 className="mb-4 px-2 pt-1 text-2xl">{title}</h2>
            <StatementHeader unit={unit} lang={lang} />
            {items.map((item, index) => (
              <StatementRow
                key={index} label={item} lang={lang} unit={unit} value={values[key][index] ?? ''}
                onChange={(value) => setValues((prev) => {
                  const updated = [...prev[key]];
                  updated[index] = value;
                  return { ...prev, [key]: updated };
                })}
              />
            ))}
            <StatementRow label={total} unit={unit} lang={lang}
              totalCents={values[key].reduce((sum, value) => sum + toCents(value, unit), 0)} />
          </section>
        ))}
      </div>
    </form>
  );
}
