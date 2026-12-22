import { TopNav } from '@/components/top-nav';
import { BalanceSheetForm } from '@/components/balance-sheet-form';
import { WizardStepShell } from '@/components/wizard-step-shell';
import { getWizardContext, type WizardSearchParams } from '@/lib/wizard-query';

type Props = { searchParams: WizardSearchParams };

export default function BalanceSheetPage({ searchParams }: Props) {
  const { lang, unit, fiscalYear, query } = getWizardContext(searchParams);

  const labels =
    lang === 'es'
      ? {
          title: 'Balance de situación',
          description: `Introduce el activo, el patrimonio neto y el pasivo al cierre del ejercicio ${fiscalYear}.`,
          assets: 'Activo',
          equityAndLiabilities: 'Patrimonio neto y pasivo',
          totalAssets: 'Activo Total',
          totalEquityAndLiabilities: 'Patrimonio Neto y Pasivo Total',
          assetsItems: [
            'Inmovilizado Fijo',
            'Activos Intangibles',
            'Inversiones Largo Plazo',
            'Inventarios',
            'Cuentas por Cobrar',
            'Otros saldos de activo',
            'Efectivo',
          ],
          liabilitiesItems: [
            'Capital',
            'Reservas',
            'Deudas Financieras Largo Plazo',
            'Provisiones',
            'Deudas Financieras Corto Plazo',
            'Proveedores',
            'Otras cuentas de Pasivo',
          ],
        }
      : {
          title: 'Balance sheet',
          description: `Enter assets, equity and liabilities at the end of fiscal year ${fiscalYear}.`,
          assets: 'Assets',
          equityAndLiabilities: 'Equity and liabilities',
          totalAssets: 'Total Assets',
          totalEquityAndLiabilities: 'Total Equity and Liabilities',
          assetsItems: [
            'Fixed Assets',
            'Intangible Assets',
            'Long-term Investments',
            'Inventories',
            'Accounts Receivable',
            'Other Asset Balances',
            'Cash',
          ],
          liabilitiesItems: [
            'Capital',
            'Reserves',
            'Long-term Financial Debt',
            'Provisions',
            'Short-term Financial Debt',
            'Suppliers',
            'Other Liabilities',
          ],
        };

  return (
    <>
      <TopNav currentPath={`/wizard/balance-sheet?${query}`} lang={lang} />
      <WizardStepShell
        backHref={`/wizard/income-statement?${query}`}
        description={labels.description}
        lang={lang}
        nextFormId="balance-form"
        step={5}
        title={labels.title}
        total={7}
        wide
      >
        <BalanceSheetForm key={unit} lang={lang} labels={labels} unit={unit}
          nextHref={`/wizard/transition-assumptions?${query}&lang=${lang}`} />
      </WizardStepShell>
    </>
  );
}
