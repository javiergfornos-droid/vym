import Link from 'next/link';

import { IncomeStatementForm } from '@/components/income-statement-form';
import { TopNav } from '@/components/top-nav';
import { WizardStepShell } from '@/components/wizard-step-shell';
import { unitLabel } from '@/lib/financial-amounts';
import { getWizardContext, type WizardSearchParams } from '@/lib/wizard-query';

type Props = { searchParams: WizardSearchParams };

export default function IncomeStatementPage({ searchParams }: Props) {
  const { lang, unit, fiscalYear, yearOptions, query } = getWizardContext(searchParams);
  const groups = [
    {
      label: lang === 'es' ? 'Unidad' : 'Unit',
      choices: (['eur', 'k-eur', 'm-eur'] as const).map((value) => ({
        label: unitLabel(value, lang), unit: value, fiscalYear,
      })),
    },
    {
      label: lang === 'es' ? 'Último ejercicio fiscal' : 'Latest fiscal year',
      choices: yearOptions.map((value) => ({ label: value, unit, fiscalYear: value })),
    },
  ];

  return (
    <>
      <TopNav currentPath={`/wizard/income-statement?${query}`} lang={lang} />
      <WizardStepShell
        backHref={`/wizard/company-identification?${query}`}
        description={
          lang === 'es'
            ? `Introduce la cuenta de resultados del ejercicio ${fiscalYear}.`
            : `Enter the income statement for fiscal year ${fiscalYear}.`
        }
        lang={lang}
        nextFormId="income-form"
        step={2}
        title={lang === 'es' ? 'Cuenta de resultados' : 'Income statement'}
        total={5}
      >
        <div className="mb-5 flex flex-wrap justify-between gap-5 border-b border-line pb-5">
          {groups.map(({ label, choices }) => (
            <section key={label}>
              <h2 className="mb-2 text-sm text-mutedInk">{label}</h2>
              <div className="flex flex-wrap gap-2">
                {choices.map((choice) => (
                  <Link
                    key={choice.label}
                    href={`/wizard/income-statement?unit=${choice.unit}&fiscalYear=${choice.fiscalYear}&lang=${lang}`}
                    replace
                    scroll={false}
                    aria-current={choice.unit === unit && choice.fiscalYear === fiscalYear}
                    className="rounded-full border border-line px-3 py-2 text-sm text-slateInk transition hover:border-accent aria-[current=true]:border-accent aria-[current=true]:bg-accent aria-[current=true]:text-ivory"
                  >
                    {choice.label}
                  </Link>
                ))}
              </div>
            </section>
          ))}
        </div>
        <IncomeStatementForm key={unit} lang={lang} unit={unit} fiscalYear={fiscalYear} />
      </WizardStepShell>
    </>
  );
}
