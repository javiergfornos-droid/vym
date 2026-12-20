import { IncomeStatementForm } from '@/components/income-statement-form';
import { TopNav } from '@/components/top-nav';
import { WizardStepShell } from '@/components/wizard-step-shell';
import { getWizardContext, type WizardSearchParams } from '@/lib/wizard-query';

type Props = { searchParams: WizardSearchParams };

export default function IncomeStatementPage({ searchParams }: Props) {
  const { lang, unit, fiscalYear, query } = getWizardContext(searchParams);

  return (
    <>
      <TopNav currentPath={`/wizard/income-statement?${query}`} lang={lang} />
      <WizardStepShell
        backHref={`/wizard/unit-fiscal-year?${query}`}
        description={
          lang === 'es'
            ? `Introduce la cuenta de resultados del ejercicio ${fiscalYear}.`
            : `Enter the income statement for fiscal year ${fiscalYear}.`
        }
        lang={lang}
        nextFormId="income-form"
        step={4}
        title={lang === 'es' ? 'Cuenta de resultados' : 'Income statement'}
        total={7}
      >
        <IncomeStatementForm key={unit} lang={lang} unit={unit} fiscalYear={fiscalYear} />
      </WizardStepShell>
    </>
  );
}
