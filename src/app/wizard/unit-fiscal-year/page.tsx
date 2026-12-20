import Link from 'next/link';

import { TopNav } from '@/components/top-nav';
import { WizardStepShell } from '@/components/wizard-step-shell';
import { unitLabel } from '@/lib/financial-amounts';
import { getWizardContext, type WizardSearchParams, YEAR_OPTIONS } from '@/lib/wizard-query';

type Props = { searchParams: WizardSearchParams };

const UNIT_OPTIONS = ['eur', 'k-eur', 'm-eur'] as const;

export default function UnitFiscalYearPage({ searchParams }: Props) {
  const { lang, unit: selectedUnit, fiscalYear: selectedYear, query } = getWizardContext(searchParams);

  const labels =
    lang === 'es'
      ? {
          title: 'Unidad y último ejercicio fiscal',
          description: 'Define la unidad y el último ejercicio fiscal para normalizar la información cargada.',
          unit: 'Unidad',
          latestFiscalYear: 'Último ejercicio fiscal',
        }
      : {
          title: 'Unit and latest fiscal year',
          description: 'Set unit and latest fiscal year to normalize loaded information.',
          unit: 'Unit',
          latestFiscalYear: 'Latest fiscal year',
        };

  return (
    <>
      <TopNav currentPath={`/wizard/unit-fiscal-year?${query}`} lang={lang} />
      <WizardStepShell
        backHref={`/wizard/company-identification?${query}`}
        description={labels.description}
        lang={lang}
        nextHref={`/wizard/income-statement?${query}`}
        step={3}
        title={labels.title}
        total={7}
      >
        <div className="space-y-8">
          <section>
            <h2 className="mb-3 text-sm text-mutedInk">{labels.unit}</h2>
            <div className="flex flex-wrap gap-3">
              {UNIT_OPTIONS.map((option) => {
                const active = option === selectedUnit;
                const href = `/wizard/unit-fiscal-year?lang=${lang}&unit=${option}&fiscalYear=${selectedYear}`;
                return (
                  <Link
                    key={option}
                    className={`rounded-full px-4 py-2 text-sm transition ${
                      active
                        ? 'border border-accent bg-accent text-ivory'
                        : 'border border-line text-slateInk hover:border-accent'
                    }`}
                    href={href}
                  >
                    {unitLabel(option, lang)}
                  </Link>
                );
              })}
            </div>
          </section>

          <section>
            <h2 className="mb-3 text-sm text-mutedInk">{labels.latestFiscalYear}</h2>
            <div className="flex flex-wrap gap-3">
              {YEAR_OPTIONS.map((year) => {
                const active = year === selectedYear;
                const href = `/wizard/unit-fiscal-year?lang=${lang}&unit=${selectedUnit}&fiscalYear=${year}`;
                return (
                  <Link
                    key={year}
                    className={`rounded-full px-4 py-2 text-sm transition ${
                      active
                        ? 'border border-accent bg-accent text-ivory'
                        : 'border border-line text-slateInk hover:border-accent'
                    }`}
                    href={href}
                  >
                    {year}
                  </Link>
                );
              })}
            </div>
          </section>
        </div>
      </WizardStepShell>
    </>
  );
}
