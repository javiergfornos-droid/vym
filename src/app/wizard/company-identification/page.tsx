import { TopNav } from '@/components/top-nav';
import { CompanyIdentificationForm } from '@/components/company-identification-form';
import { WizardStepShell } from '@/components/wizard-step-shell';
import { REVENUE_OPTIONS } from '@/lib/financial-amounts';
import { getWizardContext, type WizardSearchParams } from '@/lib/wizard-query';

type Props = { searchParams: WizardSearchParams };

const PROVINCES = [
  'Álava',
  'Albacete',
  'Alicante',
  'Almería',
  'Asturias',
  'Ávila',
  'Badajoz',
  'Barcelona',
  'Burgos',
  'Cáceres',
  'Cádiz',
  'Cantabria',
  'Castellón',
  'Ciudad Real',
  'Córdoba',
  'Cuenca',
  'Girona',
  'Granada',
  'Guadalajara',
  'Guipúzcoa',
  'Huelva',
  'Huesca',
  'Illes Balears',
  'Jaén',
  'La Coruña',
  'La Rioja',
  'Las Palmas',
  'León',
  'Lleida',
  'Lugo',
  'Madrid',
  'Málaga',
  'Murcia',
  'Navarra',
  'Ourense',
  'Palencia',
  'Pontevedra',
  'Salamanca',
  'Santa Cruz de Tenerife',
  'Segovia',
  'Sevilla',
  'Soria',
  'Tarragona',
  'Teruel',
  'Toledo',
  'Valencia',
  'Valladolid',
  'Vizcaya',
  'Zamora',
  'Zaragoza',
];

export default function CompanyIdentificationPage({ searchParams }: Props) {
  const { lang, query, yearOptions } = getWizardContext(searchParams);
  const currentYear = Number(yearOptions[0]);
  const foundationYears = Array.from({ length: currentYear - 1960 + 1 }, (_, index) => String(currentYear - index));
  const labels =
    lang === 'es'
      ? {
          title: 'Cuéntanos algo sobre tu empresa',
          subtitle: 'Solo necesitamos tu sector y tu rango de facturación.',
          privacy: 'No es necesario identificar a tu empresa.',
          companyName: 'Nombre de la empresa',
          website: 'Sitio web',
          nace: 'Código NACE',
          sector: 'Sector',
          province: 'Provincia',
          revenue: 'Facturación aproximada',
          foundingYear: 'Año de fundación',
          businessType: 'Tipo de empresa',
          selectPlaceholder: 'Selecciona una opción',
          single: 'Único Accionista',
          multiple: 'Múltiples Accionistas',
          sidebar: 'El sector y la facturación nos ayudan a seleccionar empresas comparables y a proponerte hipótesis de valoración.',
          requiredHint: '* Campos obligatorios',
          sectorError: 'Indica el sector de actividad de tu empresa.',
          revenueError: 'Selecciona un rango de facturación.',
        }
      : {
          title: 'Tell us something about your company',
          subtitle: 'We only need your sector and revenue range.',
          privacy: 'You don’t need to identify your company.',
          companyName: 'Company name',
          website: 'Website',
          nace: 'NACE',
          sector: 'Sector',
          province: 'Province',
          revenue: 'Approximate revenue',
          foundingYear: 'Founding year',
          businessType: 'Business type',
          selectPlaceholder: 'Select one option',
          single: 'Single Shareholder',
          multiple: 'Multiple Shareholders',
          sidebar: 'Your sector and revenue help us select comparable companies and suggest valuation assumptions.',
          requiredHint: '* Required fields',
          sectorError: 'Enter your company’s sector.',
          revenueError: 'Select a revenue range.',
        };

  return (
    <>
      <TopNav currentPath={`/wizard/company-identification?${query}`} lang={lang} />
      <WizardStepShell
        backHref="/"
        description={
          <>
            {labels.subtitle} <strong>{labels.privacy}</strong>
          </>
        }
        lang={lang}
        nextFormId="company-form"
        step={1}
        title={labels.title}
        total={5}
      >
        <CompanyIdentificationForm
          foundationYears={foundationYears}
          lang={lang}
          labels={labels}
          nextHref={`/wizard/income-statement?${query}&lang=${lang}`}
          provinces={PROVINCES}
          revenueOptions={REVENUE_OPTIONS}
        />
      </WizardStepShell>
    </>
  );
}
