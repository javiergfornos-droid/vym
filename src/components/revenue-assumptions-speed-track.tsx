'use client';

import { type ReactNode, useEffect, useMemo, useState } from 'react';

import { WizardStepShell } from '@/components/wizard-step-shell';
import { OperatingProjection } from '@/components/operating-projection';
import { projectOperations, targetGrowthPercent, type RevenueMode } from '@/lib/valuation/operations';
import type { CostMode, HiringTiming, PersonnelFteMode } from '@/lib/valuation/operating-costs';
import { decimalPlaces, forecastAmount, unitLabel, type Unit } from '@/lib/financial-amounts';
import { type Language } from '@/lib/i18n';
import { restoreBalance, restoreIncome, type Balance, type Income } from '@/lib/statements';
import { WIZARD_STORAGE_KEYS, readWizardStorage } from '@/lib/wizard-storage';

type Props = {
  lang: Language;
  backHref: string;
  unit: Unit;
};

type CapexMode = 'investment-plan' | 'reinvest-maintain' | 'constant-ratio' | 'converge-benchmark-5y';
type WorkingCapitalMode = 'confirmed' | 'manual';

const YEARS = [1, 2, 3, 4, 5] as const;

const BENCHMARK_RATE = 8.2;
const BENCHMARK_PEOPLE_COST = 78_000;
const INFLATION_REF = 2;

const BENCHMARK_PURCHASES_RATIO = 42;
const BENCHMARK_ADMIN_RATIO = 10;
const BENCHMARK_PERSONNEL_RATIO = 18;
const BENCHMARK_FIXED_RATIO = 8;
const BENCHMARK_INTANGIBLE_RATIO = 3;
const BENCHMARK_COLLECTION_DAYS = 60;
const BENCHMARK_INVENTORY_DAYS = 45;
const BENCHMARK_PAYMENT_DAYS = 50;

const formatNumber = (value: number, lang: Language, max = 2) =>
  !Number.isFinite(value) ? '—' : new Intl.NumberFormat(lang === 'es' ? 'es-ES' : 'en-US', {
    useGrouping: 'always',
    minimumFractionDigits: 0,
    maximumFractionDigits: max,
  }).format(value);

const formatOneDecimal = (value: number, lang: Language) =>
  !Number.isFinite(value) ? '—' : new Intl.NumberFormat(lang === 'es' ? 'es-ES' : 'en-US', {
    useGrouping: 'always',
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  }).format(value);

const parseNumericInput = (value: string | undefined) => Number(value?.replace(',', '.') || 0);

const getSentenceUnitLabel = (unitLabel: string) => `${unitLabel.charAt(0).toLocaleLowerCase()}${unitLabel.slice(1)}`;
const normalizePercentageInput = (value: string) => value.replace(',', '.').replace(/^0+(?=\d)/, '');
const readRate = (value: string) => /^[-+]?(?:\d+\.?\d*|\.\d+)$/.test(value.trim()) ? Number(value) : NaN;
const parseNumericInputOrFallback = (value: string | undefined, fallback: number) => (value === undefined || value === '' ? fallback : parseNumericInput(value));
const calculateDays = (numerator: number, denominator: number) => (denominator > 0 ? (numerator / denominator) * 365 : 0);


function inEuros(value: number, unit: Unit, lang: Language) {
  const scale = { eur: 1, 'k-eur': 1_000, 'm-eur': 1_000_000 }[unit];
  if (!Number.isFinite(value * scale)) return '—';
  return new Intl.NumberFormat(lang === 'es' ? 'es-ES' : 'en-US', {
    style: 'currency', currency: 'EUR', useGrouping: 'always', minimumFractionDigits: 0, maximumFractionDigits: 2,
  }).format(value * scale);
}

function ForecastAmountInput({ label, value, onChange, lang, unit, optional = false, readOnly = false, compact = false }: {
  label: string;
  value: number;
  onChange?: (value: number) => void;
  lang: Language;
  unit: Unit;
  optional?: boolean;
  readOnly?: boolean;
  compact?: boolean;
}) {
  // Keep the draft in the editing locale; only parsed numbers reach the forecast.
  const [draft, setDraft] = useState<string | null>(null);
  const invalid = !Number.isFinite(value) || value < 0;
  const display = invalid || (optional && !value) ? '' : formatNumber(value, lang, decimalPlaces[unit]);
  const scaled = unit !== 'eur';
  return (
    <div className={scaled && !compact ? 'grid min-w-0 grid-cols-2 gap-3' : 'min-w-0'}>
      <label className="block min-w-0 text-sm text-mutedInk">
        {label} ({unitLabel(unit, lang)})
        <input
          className="mt-1 block w-full min-w-0 rounded-lg border border-line px-3 py-2 text-right tabular-nums text-slateInk read-only:bg-ivory aria-invalid:border-red-700"
          inputMode="decimal"
          type="text"
          readOnly={readOnly}
          placeholder={optional ? '0' : undefined}
          aria-invalid={invalid}
          required={!optional && !readOnly}
          value={draft ?? display}
          onChange={event => {
            const raw = event.target.value.replace(/^0+(?=\d)/, '');
            setDraft(raw);
            onChange?.(forecastAmount(raw, lang, unit, optional));
          }}
          onBlur={() => { if (!invalid) setDraft(null); }}
        />
      </label>
      {scaled && (
        <div className={compact ? 'mt-1 break-words text-right text-xs text-mutedInk' : 'flex min-w-0 flex-col justify-end text-right text-sm text-mutedInk'}>
          {!compact && <span>{lang === 'es' ? 'Equivalente en euros' : 'Euro equivalent'}</span>}
          <span className={compact ? '' : 'mt-1 block break-words rounded-lg border border-line bg-ivory px-3 py-2 tabular-nums text-slateInk'}>
            {invalid ? '—' : inEuros(value, unit, lang)}
          </span>
        </div>
      )}
      {invalid && <span className="col-span-full mt-1 block text-sm text-red-800">
        {lang === 'es' ? 'Introduce un importe de cero o más. Ejemplo: 1.250,50.' : 'Enter a non-negative amount. Example: 1,250.50.'}
      </span>}
    </div>
  );
}

function PercentInput({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <label className="font-editorial text-sm text-mutedInk">
      {label}
      <span className="relative mt-1 block">
        <input
          className="w-full rounded-lg border border-line px-3 py-2 pr-9 font-editorial aria-invalid:border-red-700"
          inputMode="decimal"
          aria-invalid={!Number.isFinite(readRate(value)) || readRate(value) < -100}
          onChange={(e) => onChange(normalizePercentageInput(e.target.value))}
          type="text"
          value={value}
        />
        <span className="pointer-events-none absolute inset-y-0 right-3 flex items-center font-editorial text-sm text-mutedInk">%</span>
      </span>
    </label>
  );
}

function SectionCard({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="rounded-2xl border border-line bg-white p-5 shadow-whisper">
      <h2 className="font-editorial text-[28px] leading-tight tracking-premium text-slateInk">{title}</h2>
      <div className="mt-4 space-y-4">{children}</div>
    </section>
  );
}

function SummaryGrid({
  labels,
  current,
  assumption,
  benchmark,
  year5,
}: {
  labels: { current: string; assumption: string; benchmark: string; year5: string };
  current: ReactNode;
  assumption: ReactNode;
  benchmark: ReactNode;
  year5: ReactNode;
}) {
  return (
    <div className="grid gap-3 md:grid-cols-4">
      {[
        { label: labels.current, content: current },
        { label: labels.assumption, content: assumption },
        { label: labels.benchmark, content: benchmark },
        { label: labels.year5, content: year5 },
      ].map((item) => (
        <div className="min-w-0 break-words rounded-xl border border-line bg-ivory p-3" key={item.label}>
          <p className="font-editorial text-sm text-mutedInk">{item.label}</p>
          <div className="mt-1 space-y-1 font-editorial text-sm text-slateInk">{item.content}</div>
        </div>
      ))}
    </div>
  );
}

function OptionCard({
  selected,
  title,
  subtext,
  onClick,
}: {
  selected: boolean;
  title: string;
  subtext: string;
  onClick: () => void;
}) {
  return (
    <button
      className={`rounded-xl border p-3 text-left ${selected ? 'border-accent bg-ivory' : 'border-line bg-white'}`}
      aria-pressed={selected}
      onClick={onClick}
      type="button"
    >
      <p className="font-editorial text-[15px] text-slateInk">{title}</p>
      <p className="mt-1 text-sm text-mutedInk">{subtext}</p>
    </button>
  );
}

type RevenueAssumptionsTranslations = {
  summary: { current: string; assumption: string; benchmark: string; year5: string };
  workingCapital: {
    title: string;
    body: string;
    formula: string;
    confirmationQuestion: string;
    confirmButton: string;
    manualButton: string;
    manualTitle: string;
    benchmarkTitle: string;
  };
  labels: Record<string, string>;
  revenueTitle: string;
  revenueQuestion: string;
  addLinesQuestion: string;
  viewImpact: string;
  yes: string;
  no: string;
  purchasesQuestion: string;
  adminQuestion: string;
  personnelQuestion: string;
  fteQuestion: string;
  capexQuestion: string;
  amortizationQuestion: string;
};

type FastTrackBaseFinancials = {
  revenue: number;
  cogs: number;
  administrativeExpenses: number;
  personnelExpenses: number;
  depreciationAndAmortization: number;
  financialIncome: number;
  financialExpenses: number;
  corporateTax: number;
  fixedAssets: number;
  intangibleAssets: number;
  longTermInvestments: number;
  inventories: number;
  accountsReceivable: number;
  otherAssets: number;
  cash: number;
  shareCapital: number;
  reserves: number;
  longTermFinancialDebt: number;
  provisions: number;
  shortTermFinancialDebt: number;
  suppliers: number;
  otherLiabilities: number;
};

const readStatementValue = (value: string | undefined) => parseNumericInputOrFallback(value, 0);

const getFastTrackBaseFinancials = (
  incomeStatement: Partial<Income>,
  balanceSheet: Partial<Balance>,
): FastTrackBaseFinancials => ({
  revenue: readStatementValue(incomeStatement.sales),
  // The statement displays signed expenses; the projection model expects cost magnitudes.
  cogs: Math.abs(readStatementValue(incomeStatement.purchases)),
  administrativeExpenses: Math.abs(readStatementValue(incomeStatement.adminExpenses)),
  personnelExpenses: Math.abs(readStatementValue(incomeStatement.personnelExpenses)),
  depreciationAndAmortization: Math.abs(readStatementValue(incomeStatement.amortizations)),
  financialIncome: readStatementValue(incomeStatement.financialIncome),
  financialExpenses: Math.abs(readStatementValue(incomeStatement.financialExpenses)),
  corporateTax: Math.abs(readStatementValue(incomeStatement.corporateTax)),
  fixedAssets: readStatementValue(balanceSheet.assets?.[0]),
  intangibleAssets: readStatementValue(balanceSheet.assets?.[1]),
  longTermInvestments: readStatementValue(balanceSheet.assets?.[2]),
  inventories: readStatementValue(balanceSheet.assets?.[3]),
  accountsReceivable: readStatementValue(balanceSheet.assets?.[4]),
  otherAssets: readStatementValue(balanceSheet.assets?.[5]),
  cash: readStatementValue(balanceSheet.assets?.[6]),
  shareCapital: readStatementValue(balanceSheet.liabilities?.[0]),
  reserves: readStatementValue(balanceSheet.liabilities?.[1]),
  longTermFinancialDebt: readStatementValue(balanceSheet.liabilities?.[2]),
  provisions: readStatementValue(balanceSheet.liabilities?.[3]),
  shortTermFinancialDebt: readStatementValue(balanceSheet.liabilities?.[4]),
  suppliers: readStatementValue(balanceSheet.liabilities?.[5]),
  otherLiabilities: readStatementValue(balanceSheet.liabilities?.[6]),
});

export function RevenueAssumptionsSpeedTrack({ lang, unit, backHref }: Props) {
  const selectedUnitLabel = unitLabel(unit, lang);
  const amount = (value?: number) => value === undefined || !Number.isFinite(value)
    ? '—' : `${formatNumber(value, lang, decimalPlaces[unit])} ${selectedUnitLabel}`;
  const projectedAmount = (value?: number) => {
    if (value === undefined || !Number.isFinite(value)) return '—';
    const formatted = `${formatOneDecimal(value, lang)} ${selectedUnitLabel}`;
    // A non-zero cost per employee can otherwise look like zero in millions.
    return unit !== 'eur' && value !== 0 && Math.abs(value) < 0.05
      ? `${formatted} (${inEuros(value, unit, lang)})` : formatted;
  };
  const ratio = (value?: number, sales?: number) => value !== undefined && sales && sales > 0 && Number.isFinite(value / sales * 100)
    ? `${formatOneDecimal(value / sales * 100, lang)}%` : '—';
  const sentenceUnitLabel = getSentenceUnitLabel(selectedUnitLabel);
  const t: RevenueAssumptionsTranslations = {
    summary: { current: lang === 'es' ? 'Actual' : 'Current', assumption: lang === 'es' ? 'Hipótesis' : 'Assumption', benchmark: 'Benchmark', year5: lang === 'es' ? 'Año 5' : 'Year 5' },
    workingCapital: {
      title: lang === 'es' ? 'Capital circulante' : 'Working capital',
      body:
        lang === 'es'
          ? 'Calculamos los días de cobro, inventario y pago a partir de los datos de balance y cuenta de resultados que has introducido.'
          : 'We calculate collection, inventory and payment days based on the balance sheet and income statement data you entered.',
      formula:
        lang === 'es'
          ? 'Capital circulante operativo = Cuentas por Cobrar + Inventarios - Proveedores'
          : 'Operating working capital = Accounts Receivable + Inventories - Suppliers',
      confirmationQuestion: lang === 'es' ? '¿Confirmas los días calculados?' : 'Do you confirm the calculated days?',
      confirmButton: lang === 'es' ? 'Confirmar días calculados' : 'Confirm calculated days',
      manualButton: lang === 'es' ? 'Introducir manualmente' : 'Enter manually',
      manualTitle: lang === 'es' ? 'Introduce manualmente los días de capital circulante' : 'Enter working capital days manually',
      benchmarkTitle: lang === 'es' ? 'Benchmark sectorial' : 'Sector benchmark',
    },
    labels: {
      baseRevenue: lang === 'es' ? 'Ventas base' : 'base revenue',
      annualGrowth: lang === 'es' ? 'Crecimiento anual' : 'annual growth',
      additionalRevenue: lang === 'es' ? 'Ingresos adicionales' : 'additional revenue',
      currentRevenue: lang === 'es' ? 'Ventas actuales' : 'current revenue',
      projectedYear5Revenue: lang === 'es' ? 'Ventas proyectadas en el año 5' : 'projected Year 5 revenue',
      year5Revenue: lang === 'es' ? 'Ventas año 5' : 'year 5 revenue',
      impliedCagr: lang === 'es' ? 'CAGR de ventas totales (histórico a año 5)' : 'Total revenue CAGR (historical to year 5)',
      benchmarkPosition: lang === 'es' ? 'posición frente a las empresas comparables' : 'benchmark position',
      benchmarkGrowth3y: lang === 'es' ? 'Crecimiento de empresas comparables de los últimos 3 años' : 'benchmark growth over the last 3 years',
      currentPurchases: lang === 'es' ? 'Consumo actual' : 'current cost of goods sold',
      purchasesRevenue: lang === 'es' ? 'Consumo / ventas' : 'cost of goods sold / revenue',
      currentAdmin: lang === 'es' ? 'Otros Gastos de Explotación actuales' : 'current administrative expenses',
      adminRevenue: lang === 'es' ? 'Ratio [Otros Gastos de Explotación/Ventas]' : 'administrative expenses / revenue',
      currentFte: lang === 'es' ? 'Número de empleados actuales' : 'current FTE',
      currentPersonnelExpense: lang === 'es' ? 'Gastos de personal actuales' : 'current personnel expense',
      currentCostPerEmployee: lang === 'es' ? 'Coste actual por empleado' : 'current cost per employee',
      benchmarkCostPerEmployee: lang === 'es' ? 'Coste por empleado de empresas comparables' : 'benchmark cost per employee',
      inflationRef: lang === 'es' ? 'Inflación de referencia' : 'inflation reference',
      year5Fte: lang === 'es' ? 'Plantilla al cierre del año 5' : 'Year 5 closing headcount',
      year5CostPerEmployee: lang === 'es' ? 'Coste por empleado en el año 5' : 'Year 5 cost per employee',
      year5TotalPersonnelExpense: lang === 'es' ? 'Gasto total de personal en el año 5' : 'Year 5 total personnel expense',
      costPerEmployeeGrowth: lang === 'es' ? 'Crecimiento del coste por empleado' : 'cost-per-employee growth',

      currentRatio: lang === 'es' ? 'Porcentaje actual sobre ventas' : 'current ratio',
      growthRate: lang === 'es' ? 'Crecimiento anual' : 'growth rate',
      benchmarkPlusGrowth: lang === 'es' ? 'Ratio sectorial y crecimiento anual' : 'Sector ratio and annual growth',
      linearConvergenceXYears: lang === 'es' ? 'Años hasta la referencia sectorial' : 'Years to sector benchmark',
      linearConvergence: lang === 'es' ? 'Convergencia lineal' : 'linear convergence',
      benchmarkPurchasesRevenue: lang === 'es' ? 'Consumo / ventas del sector' : 'sector cost of goods sold / revenue',
      year5Purchases: lang === 'es' ? 'Consumo en el año 5' : 'Year 5 cost of goods sold',
      year5PurchasesRevenue: lang === 'es' ? 'Consumo / ventas en el año 5' : 'Year 5 cost of goods sold / revenue',
      benchmarkAdminRevenue: lang === 'es' ? 'Ratio [Otros Gastos de Explotación/Ventas] de empresas comparables' : 'benchmark Administrative Expenses / Revenue',
      year5AdminExpenses: lang === 'es' ? 'Otros Gastos de Explotación en el año 5' : 'Year 5 administrative expenses',
      year5AdminRevenue: lang === 'es' ? 'Ratio [Otros Gastos de Explotación/Ventas] en el año 5' : 'Year 5 Administrative Expenses / Revenue',
      currentPersonnelRevenue: lang === 'es' ? 'Ratio [Gastos de personal/Ventas] actual' : 'current Personnel Expenses / Revenue',
      benchmarkPersonnelRevenue: lang === 'es' ? 'Ratio [Gastos de personal/Ventas] de empresas comparables' : 'benchmark Personnel Expenses / Revenue',
      year5PersonnelExpense: lang === 'es' ? 'Gastos de personal en el año 5' : 'Year 5 personnel expense',
      year5PersonnelRevenue: lang === 'es' ? 'Ratio [Gastos de personal/Ventas] en el año 5' : 'Year 5 Personnel Expenses / Revenue',
      benchmarkFixedRevenue: lang === 'es' ? 'Ratio [Activo Fijo/Ventas] de empresas comparables' : 'benchmark Fixed Assets / Revenue',
      benchmarkIntangibleRevenue: lang === 'es' ? 'Ratio [Activo Intangible/Ventas] de empresas comparables' : 'benchmark Intangible Assets / Revenue',
      currentFixedAssets: lang === 'es' ? 'Activo Fijo actual' : 'current Fixed Assets',
      currentIntangibleAssets: lang === 'es' ? 'Activos intangibles actuales' : 'current Intangible Assets',
      fixedAssetsRevenue: lang === 'es' ? 'Ratio [Activo Fijo/Ventas]' : 'fixed assets / revenue',
      intangibleAssetsRevenue: lang === 'es' ? 'Ratio [Activo Intangibles/Ventas]' : 'intangible assets / revenue',
      year5Capex: lang === 'es' ? 'CAPEX en el año 5' : 'Year 5 CAPEX',
      cumulative5yCapex: lang === 'es' ? 'CAPEX acumulado a los 5 años' : 'cumulative 5-year CAPEX',
      year5FixedRevenue: lang === 'es' ? 'Ratio [Activo Fijo/Ventas] en el año 5' : 'year 5 fixed assets / revenue',
      year5IntangibleRevenue: lang === 'es' ? 'Ratio [Activo Intangible/Ventas] en el año 5' : 'year 5 intangible assets / revenue',
      benchmarkGrowthLast3y: lang === 'es' ? 'Crecimiento del benchmark en los últimos 3 años' : 'benchmark growth over the last 3 years',
      xYears: lang === 'es' ? 'X años' : 'X years',
      yearLabel: lang === 'es' ? 'Año' : 'Year',
      fixedAssets: lang === 'es' ? 'Activo Fijo' : 'Fixed Assets',
      intangibleAssets: lang === 'es' ? 'Activos Intangibles' : 'Intangible Assets',
      fixedAssetsRevenueLabel: lang === 'es' ? 'Ratio [Activo Fijo/Ventas]' : 'Fixed Assets / Revenue',
      intangibleAssetsRevenueLabel: lang === 'es' ? 'Ratio [Activos Intangibles/Ventas]' : 'Intangible Assets / Revenue',
      investmentPlan: lang === 'es' ? 'Plan de Inversiones' : 'investment plan',
      currentAmortization: lang === 'es' ? 'Amortizaciones actuales' : 'Current depreciation and amortization',
      currentAmortizableAssets: lang === 'es' ? 'Activos amortizables actuales' : 'Current amortizable assets',
      amortizationOverAmortizableAssets:
        lang === 'es' ? 'Amortizaciones / activos amortizables' : 'Depreciation and amortization / amortizable assets',
      amortizationOverRevenue: lang === 'es' ? 'Amortizaciones / ventas' : 'Depreciation and amortization / revenue',
      amortizationRatioAssumption: lang === 'es' ? 'Ratio sobre activos amortizables' : 'Ratio over amortizable assets',
      amortizationOverRevenueBenchmark:
        lang === 'es' ? 'Amortizaciones / ventas benchmark' : 'Benchmark depreciation and amortization / revenue',
      year5Amortization: lang === 'es' ? 'Amortizaciones año 5' : 'Year 5 depreciation and amortization',
      year5AmortizationOverRevenue:
        lang === 'es' ? 'Amortizaciones / ventas año 5' : 'Year 5 depreciation and amortization / revenue',
      manualCollectionDays: lang === 'es' ? 'Días de cobro' : 'Collection days',
      manualInventoryDays: lang === 'es' ? 'Días de inventario' : 'Inventory days',
      manualPaymentDays: lang === 'es' ? 'Días de pago' : 'Payment days',
      benchmarkCollectionDays: lang === 'es' ? 'Días de cobro benchmark' : 'Benchmark collection days',
      benchmarkInventoryDays: lang === 'es' ? 'Días de inventario benchmark' : 'Benchmark inventory days',
      benchmarkPaymentDays: lang === 'es' ? 'Días de pago benchmark' : 'Benchmark payment days',
      calculatedCollectionDays: lang === 'es' ? 'Días de cobro calculados' : 'Calculated collection days',
      calculatedInventoryDays: lang === 'es' ? 'Días de inventario calculados' : 'Calculated inventory days',
      calculatedPaymentDays: lang === 'es' ? 'Días de pago calculados' : 'Calculated payment days',
      currentOperatingWorkingCapital:
        lang === 'es' ? 'Capital circulante operativo actual' : 'Current operating working capital',
    },
    revenueTitle: lang === 'es' ? 'Hipótesis de ingresos' : 'Revenue assumptions',
    revenueQuestion: lang === 'es' ? '¿Cómo quieres proyectar tus ingresos?' : 'How would you like to project your revenue?',
    addLinesQuestion:
      lang === 'es'
        ? 'Ingresos de una nueva línea de negocio'
        : 'Revenue from a new business line',
    viewImpact: lang === 'es' ? 'Ver impacto' : 'View impact',
    yes: lang === 'es' ? 'Sí' : 'Yes',
    no: lang === 'es' ? 'No' : 'No',
    purchasesQuestion:
      lang === 'es'
        ? '¿Cómo quieres proyectar el consumo de mercaderías?'
        : 'How would you like to forecast your cost of goods sold?',
    adminQuestion:
      lang === 'es'
        ? '¿Cómo quieres proyectar tus gastos administrativos?'
        : 'How would you like to project your administrative expenses?',
    personnelQuestion:
      lang === 'es' ? '¿Cómo quieres proyectar tus gastos de personal?' : 'How would you like to project your personnel expenses?',
    fteQuestion:
      lang === 'es'
        ? '¿Quieres calcular el gasto a partir del número de empleados?'
        : 'Do you want to calculate personnel costs using headcount?',
    capexQuestion:
      lang === 'es' ? '¿Cómo quieres proyectar tus inversiones / CAPEX?' : 'How would you like to project your investments / CAPEX?',
    amortizationQuestion:
      lang === 'es'
        ? '¿Cómo quieres proyectar las amortizaciones?'
        : 'How would you like to project depreciation and amortization?',
  };

  const [showImpact, setShowImpact] = useState(false);

  const [revenueMode, setRevenueMode] = useState<RevenueMode>('initial-plus-growth');
  const [revenueGrowth, setRevenueGrowth] = useState('8');
  const [yearByYearGrowthRates, setYearByYearGrowthRates] = useState(['8', '8', '8', '8', '8']);
  const [year1Revenue, setYear1Revenue] = useState(0);
  const [year5RevenueTarget, setYear5RevenueTarget] = useState(0);
  const [constantRevenue, setConstantRevenue] = useState(0);
  const [additionalRevenueAmount, setAdditionalRevenueAmount] = useState(0);

  const [purchasesMode, setPurchasesMode] = useState<CostMode>('keep-ratio');
  const [purchasesGrowth, setPurchasesGrowth] = useState('3');
  const [purchasesConvergeYears, setPurchasesConvergeYears] = useState(3);

  const [adminMode, setAdminMode] = useState<CostMode>('keep-ratio');
  const [adminGrowth, setAdminGrowth] = useState('3');
  const [adminConvergeYears, setAdminConvergeYears] = useState(3);

  const [useFtePath, setUseFtePath] = useState(false);
  const [personnelMode, setPersonnelMode] = useState<CostMode>('keep-ratio');
  const [personnelGrowth, setPersonnelGrowth] = useState('3');
  const [personnelConvergeYears, setPersonnelConvergeYears] = useState(3);

  const [headcount, setHeadcount] = useState('');
  const currentFte = Number(headcount);
  const [fteMode, setFteMode] = useState<PersonnelFteMode>('salary-and-hires');
  const [hiringTiming, setHiringTiming] = useState<HiringTiming>('even');
  const [hireInputs, setHireInputs] = useState(['', '', '', '', '']);
  const additionalEmployees = hireInputs.map(value => /^\d*$/.test(value) ? Number(value) : NaN);
  const usesHires = fteMode === 'salary-and-hires' || fteMode === 'add-employees';
  const usesSalaryGrowth = fteMode === 'salary-and-hires' || fteMode === 'grow-cost-per-employee';
  const [costPerEmployeeGrowth, setCostPerEmployeeGrowth] = useState('3');

  const [capexMode, setCapexMode] = useState<CapexMode>('investment-plan');
  const [fixedPlan, setFixedPlan] = useState([5, 5, 5, 5, 5]);
  const [intangiblePlan, setIntangiblePlan] = useState([2, 2, 2, 2, 2]);
  const [fixedRatio, setFixedRatio] = useState(0);
  const [intangibleRatio, setIntangibleRatio] = useState(0);
  const totalInvestmentPlan = [...fixedPlan, ...intangiblePlan].reduce((total, value) => total + value, 0);

  const [workingCapitalMode, setWorkingCapitalMode] = useState<WorkingCapitalMode>('confirmed');
  const [manualWorkingCapitalDays, setManualWorkingCapitalDays] = useState({ collection: '', inventory: '', payment: '' });
  const [loaded, setLoaded] = useState(false);
  const [baseFinancials, setBaseFinancials] = useState<FastTrackBaseFinancials>(() => getFastTrackBaseFinancials({}, {}));
  const [workingCapitalInputs, setWorkingCapitalInputs] = useState({
    revenue: 0,
    purchases: 0,
    inventories: 0,
    accountsReceivable: 0,
    suppliers: 0,
  });

  useEffect(() => {
    // A previous link can request a different display unit from either stored statement.
    const incomeStatement = restoreIncome(readWizardStorage(WIZARD_STORAGE_KEYS.incomeStatement, {}), unit);
    const balanceSheet = restoreBalance(readWizardStorage(WIZARD_STORAGE_KEYS.balanceSheet, {}), unit);

    const financials = getFastTrackBaseFinancials(incomeStatement, balanceSheet);

    setBaseFinancials(financials);
    setLoaded(true);
    setYear1Revenue(Number((financials.revenue * 1.08).toFixed(decimalPlaces[unit])));
    setYear5RevenueTarget(Number((financials.revenue * 1.08 ** 5).toFixed(decimalPlaces[unit])));
    setConstantRevenue(financials.revenue);
    setFixedRatio(financials.revenue > 0 ? (financials.fixedAssets / financials.revenue) * 100 : 0);
    setIntangibleRatio(financials.revenue > 0 ? (financials.intangibleAssets / financials.revenue) * 100 : 0);

    setWorkingCapitalInputs({
      revenue: financials.revenue,
      purchases: financials.cogs,
      inventories: financials.inventories,
      accountsReceivable: financials.accountsReceivable,
      suppliers: financials.suppliers,
    });
  }, [unit]);

  const baseRevenue = baseFinancials.revenue;
  const eurosPerUnit = { eur: 1, 'k-eur': 1_000, 'm-eur': 1_000_000 }[unit];
  const benchmarkEmployeeCost = BENCHMARK_PEOPLE_COST / eurosPerUnit;
  const targetGrowth = targetGrowthPercent(year1Revenue, year5RevenueTarget);
  const invalidFte = !Number.isSafeInteger(currentFte) || currentFte < 1;
  const missingPayroll = fteMode !== 'benchmark-cpe-growth' && baseFinancials.personnelExpenses === 0;
  const forecast = projectOperations(baseFinancials, {
    sales: {
      mode: revenueMode, growth: readRate(revenueGrowth), rates: yearByYearGrowthRates.map(readRate),
      firstYear: year1Revenue, target: year5RevenueTarget, constant: constantRevenue, additional: additionalRevenueAmount,
    },
    benchmarkGrowth: BENCHMARK_RATE,
    purchases: { mode: purchasesMode, growth: readRate(purchasesGrowth), convergeYears: purchasesConvergeYears, benchmarkRatio: BENCHMARK_PURCHASES_RATIO },
    admin: { mode: adminMode, growth: readRate(adminGrowth), convergeYears: adminConvergeYears, benchmarkRatio: BENCHMARK_ADMIN_RATIO },
    personnel: { mode: personnelMode, growth: readRate(personnelGrowth), convergeYears: personnelConvergeYears, benchmarkRatio: BENCHMARK_PERSONNEL_RATIO },
    payroll: useFtePath ? {
      mode: fteMode, currentFte, additionalEmployees, hiringTiming, growth: readRate(costPerEmployeeGrowth),
      benchmarkCost: benchmarkEmployeeCost, inflation: INFLATION_REF,
    } : undefined,
  });
  const salesYear5 = forecast.revenue?.[4];
  const currentAmortization = baseFinancials.depreciationAndAmortization;
  const currentAmortizableAssets = baseFinancials.fixedAssets + baseFinancials.intangibleAssets;
  const currentAmortizationRatio = currentAmortizableAssets > 0 ? currentAmortization / currentAmortizableAssets : 0;
  const currentAmortizationRevenueRatio = baseRevenue > 0 ? (currentAmortization / baseRevenue) * 100 : 0;
  const projectedYear5AmortizableAssets = currentAmortizableAssets + fixedPlan.reduce((a, b) => a + b, 0) + intangiblePlan.reduce((a, b) => a + b, 0);
  const projectedYear5Amortization = projectedYear5AmortizableAssets * currentAmortizationRatio;
  const benchmarkAmortizationRevenueRatio = currentAmortizationRevenueRatio;

  const impliedRevenueCagr = useMemo(() => {
    if (baseRevenue <= 0 || salesYear5 === undefined) return null;
    return (Math.pow(salesYear5 / baseRevenue, 1 / 5) - 1) * 100;
  }, [baseRevenue, salesYear5]);

  const revenueBenchmarkPosition = useMemo(() => {
    if (impliedRevenueCagr === null) return '—';
    if (Math.abs(impliedRevenueCagr - BENCHMARK_RATE) < 0.2) return lang === 'es' ? 'en línea' : 'in line';
    return impliedRevenueCagr > BENCHMARK_RATE ? (lang === 'es' ? 'por encima' : 'above') : lang === 'es' ? 'por debajo' : 'below';
  }, [impliedRevenueCagr, lang]);

  const personnelCostPerEmployeeCurrent = !invalidFte ? baseFinancials.personnelExpenses / currentFte : undefined;

  const calculatedWorkingCapitalDays = useMemo(
    () => ({
      collection: calculateDays(workingCapitalInputs.accountsReceivable, workingCapitalInputs.revenue),
      inventory: calculateDays(workingCapitalInputs.inventories, workingCapitalInputs.purchases),
      payment: calculateDays(workingCapitalInputs.suppliers, workingCapitalInputs.purchases),
    }),
    [workingCapitalInputs],
  );
  const selectedWorkingCapitalDays = {
    collection:
      workingCapitalMode === 'manual' && manualWorkingCapitalDays.collection !== ''
        ? parseNumericInput(manualWorkingCapitalDays.collection)
        : calculatedWorkingCapitalDays.collection,
    inventory:
      workingCapitalMode === 'manual' && manualWorkingCapitalDays.inventory !== ''
        ? parseNumericInput(manualWorkingCapitalDays.inventory)
        : calculatedWorkingCapitalDays.inventory,
    payment:
      workingCapitalMode === 'manual' && manualWorkingCapitalDays.payment !== ''
        ? parseNumericInput(manualWorkingCapitalDays.payment)
        : calculatedWorkingCapitalDays.payment,
  };
  const currentOperatingWorkingCapital = workingCapitalInputs.accountsReceivable + workingCapitalInputs.inventories - workingCapitalInputs.suppliers;

  const impliedPolicyFlags = useMemo(() => {
    const flags: string[] = [];
    if (impliedRevenueCagr !== null && impliedRevenueCagr < 0) {
      flags.push(lang === 'es' ? 'Las ventas proyectadas del año 5 son inferiores a las actuales. Revisa si es lo previsto.' : 'Year 5 sales are below current sales. Check that this is intentional.');
    }
    if (purchasesMode === 'converge-benchmark' && BENCHMARK_PURCHASES_RATIO < 0) {
      flags.push('Purchases benchmark convergence result is negative. [APPROVAL REQUIRED]');
    }
    if (adminMode === 'converge-benchmark' && BENCHMARK_ADMIN_RATIO < 0) {
      flags.push('Administrative expenses benchmark convergence result is negative. [APPROVAL REQUIRED]');
    }
    if (!useFtePath && personnelMode === 'converge-benchmark' && BENCHMARK_PERSONNEL_RATIO < 0) {
      flags.push('Personnel expenses benchmark convergence result is negative. [APPROVAL REQUIRED]');
    }
    if (capexMode === 'converge-benchmark-5y' && (BENCHMARK_FIXED_RATIO < 0 || BENCHMARK_INTANGIBLE_RATIO < 0)) {
      flags.push('CAPEX benchmark convergence result is negative. [APPROVAL REQUIRED]');
    }
    return flags;
  }, [lang, adminMode, capexMode, impliedRevenueCagr, personnelMode, purchasesMode, useFtePath]);

  return (
    <WizardStepShell
      backHref={backHref}
      description=""
      lang={lang}
      step={5}
      title={t.revenueTitle}
      total={5}
    >
      <div className="space-y-5">
        <SectionCard title={t.revenueTitle}>
          <p className="font-editorial text-lg text-slateInk">{t.revenueQuestion}</p>
          <div className="grid gap-2 md:grid-cols-2">
            {[
              lang === 'es' ? 'Proyectar un crecimiento anual constante a una tasa' : 'Project a constant annual growth rate',
              lang === 'es' ? 'Tengo un objetivo de ventas que alcanzar dentro de 5 años' : 'I have a revenue target to reach within 5 years',
              lang === 'es' ? 'No preveo ningún crecimiento' : 'I do not expect any growth',
              lang === 'es' ? 'Utilizaré el crecimiento del benchmark' : 'I will use benchmark growth',
              lang === 'es' ? 'Quiero definir un crecimiento diferente para cada año' : 'I want to define a different growth rate for each year',
            ].map((copy, index) => (
              <button
                className={`rounded-xl border px-3 py-2 text-left font-editorial text-sm ${
                  (index === 0 && revenueMode === 'initial-plus-growth') ||
                  (index === 1 && revenueMode === 'year1-year5') ||
                  (index === 2 && revenueMode === 'constant-5y') ||
                  (index === 3 && revenueMode === 'benchmark-growth') ||
                  (index === 4 && revenueMode === 'year-by-year-growth')
                    ? 'border-accent bg-ivory'
                    : 'border-line bg-white'
                }`}
                key={copy}
                onClick={() =>
                  setRevenueMode(
                    index === 0
                      ? 'initial-plus-growth'
                      : index === 1
                        ? 'year1-year5'
                        : index === 2
                          ? 'constant-5y'
                          : index === 3
                            ? 'benchmark-growth'
                            : 'year-by-year-growth',
                  )
                }
                type="button"
              >
                {copy}
              </button>
            ))}
          </div>

          <div className="grid items-end gap-3 md:grid-cols-2">
            <ForecastAmountInput label={t.labels.baseRevenue} value={baseRevenue} unit={unit} lang={lang} readOnly />
            {revenueMode === 'initial-plus-growth' && (
              <PercentInput label={t.labels.annualGrowth} onChange={setRevenueGrowth} value={revenueGrowth} />
            )}
            {revenueMode === 'year1-year5' && (
              <>
                <ForecastAmountInput lang={lang} unit={unit} label={lang === 'es' ? 'Ventas año 1' : 'Year 1 revenue'}
                  value={year1Revenue} onChange={setYear1Revenue} />
                <ForecastAmountInput lang={lang} unit={unit} label={t.labels.year5Revenue}
                  value={year5RevenueTarget} onChange={setYear5RevenueTarget} />
              </>
            )}
            {revenueMode === 'constant-5y' && (
              <ForecastAmountInput lang={lang} unit={unit} label={lang === 'es' ? 'Ventas anuales constantes' : 'Constant annual revenue'}
                value={constantRevenue} onChange={setConstantRevenue} />
            )}
            {revenueMode === 'year-by-year-growth' &&
              yearByYearGrowthRates.map((growthRate, index) => (
                <PercentInput
                  key={index}
                  label={lang === 'es' ? `Crecimiento Año ${index + 1}` : `Year ${index + 1} growth`}
                  onChange={(value) =>
                    setYearByYearGrowthRates((currentRates) =>
                      currentRates.map((currentRate, currentIndex) => (currentIndex === index ? value : currentRate)),
                    )
                  }
                  value={growthRate}
                />
              ))}
          </div>

          {revenueMode === 'year1-year5' && (
            <p className="text-sm text-mutedInk">
              {lang === 'es'
                ? 'Entre los años 1 y 5 se aplica un crecimiento compuesto constante. Si un extremo es cero, el cambio es lineal.'
                : 'Growth compounds at a constant rate from Year 1 to Year 5. If either endpoint is zero, the change is linear.'}
            </p>
          )}
          {!forecast.revenue && (
            <p role="alert" className="text-sm text-red-800">
              {lang === 'es' ? 'Revisa las ventas y las tasas. Los importes deben ser positivos o cero y el crecimiento no puede ser inferior al −100 %.'
                : 'Check sales and growth rates. Amounts cannot be negative and growth cannot be below −100%.'}
            </p>
          )}
          <div className="space-y-3 rounded-xl border border-line bg-white p-4">
            <h3 className="font-editorial text-xl text-slateInk">{t.addLinesQuestion}</h3>
            <ForecastAmountInput lang={lang} unit={unit} label={lang === 'es' ? 'Importe adicional anual' : 'Additional amount per year'}
              value={additionalRevenueAmount} onChange={setAdditionalRevenueAmount} optional />
            <p aria-live="polite" className="text-sm leading-relaxed text-accent">
              {Number.isFinite(additionalRevenueAmount) && (additionalRevenueAmount > 0
                ? lang === 'es'
                  ? `Has añadido ${inEuros(additionalRevenueAmount, unit, lang)} al año durante cinco años, sin crecimiento.`
                  : `You have added ${inEuros(additionalRevenueAmount, unit, lang)} per year for five years, with no growth.`
                : lang === 'es' ? 'No has añadido ingresos de una nueva línea de negocio.' : 'You have not added revenue from a new business line.')}
            </p>
          </div>

          <div className="rounded-xl border border-line bg-ivory p-3 font-editorial">
            <p className="font-editorial text-sm text-slateInk">
              {lang === 'es' ? `Referencia VYM: ${formatNumber(BENCHMARK_RATE, lang)} %` : `VYM reference: ${formatNumber(BENCHMARK_RATE, lang)}%`}
            </p>
            <p className="text-sm text-mutedInk">{lang === 'es' ? 'Los datos sectoriales y la inflación son valores de prueba.' : 'Industry benchmarks and inflation are sample values.'}</p>
          </div>

          <SummaryGrid
            labels={t.summary}
            assumption={
              <>
                {revenueMode === 'initial-plus-growth' && <p>{`${t.labels.annualGrowth}: ${formatNumber(readRate(revenueGrowth), lang)}%`}</p>}
                {revenueMode === 'year1-year5' && (
                  <p>
                    {lang === 'es' ? 'Crecimiento anual entre objetivos (años 1 a 5): ' : 'Annual growth between targets (years 1 to 5): '}
                    {!forecast.revenue ? '—' : targetGrowth === null
                      ? lang === 'es' ? 'variación lineal' : 'linear change'
                      : formatNumber(targetGrowth, lang) + '%'}
                  </p>
                )}
                {revenueMode === 'constant-5y' && <p>{`${lang === 'es' ? 'Ventas anuales' : 'Annual revenue'}: ${amount(constantRevenue)}`}</p>}
                {revenueMode === 'benchmark-growth' && <p>{`Benchmark ${t.labels.annualGrowth.toLowerCase()}: ${formatNumber(BENCHMARK_RATE, lang)}%`}</p>}
                {revenueMode === 'year-by-year-growth' && <p>{lang === 'es' ? 'crecimientos año a año' : 'year-by-year growth'}</p>}
                <p>{`${t.labels.additionalRevenue}: ${amount(additionalRevenueAmount)}`}</p>
              </>
            }
            benchmark={
              <>
                <p>{`${t.labels.benchmarkGrowth3y}: ${formatNumber(BENCHMARK_RATE, lang)}%`}</p>
                <p>{lang === 'es' ? 'Referencia de prueba' : 'Sample benchmark'}</p>
              </>
            }
            current={<p>{`${t.labels.currentRevenue}: ${amount(baseRevenue)}`}</p>}
            year5={<p>{`${t.labels.projectedYear5Revenue}: ${projectedAmount(salesYear5)}`}</p>}
          />

          <button className="rounded-full bg-accent px-5 py-2 font-editorial text-sm text-ivory" onClick={() => setShowImpact(true)} type="button">
            {t.viewImpact}
          </button>
          {showImpact && (
            <div className="rounded-xl border border-line p-3 font-editorial text-sm text-slateInk">
              <p>{`${t.labels.baseRevenue}: ${amount(baseRevenue)}`}</p>
              <p>{`${t.labels.year5Revenue}: ${projectedAmount(salesYear5)}`}</p>
              <p>{`${t.labels.impliedCagr}: ${impliedRevenueCagr === null ? '—' : `${formatNumber(impliedRevenueCagr, lang)}%`}`}</p>
              <p>{`${t.labels.benchmarkPosition}: ${revenueBenchmarkPosition}`}</p>
            </div>
          )}
        </SectionCard>

        <SectionCard title={lang === 'es' ? 'Consumo de mercaderías' : 'Cost of goods sold'}>
          <p className="font-editorial text-lg text-slateInk">{t.purchasesQuestion}</p>
          <div className="grid gap-2 md:grid-cols-2">
            <OptionCard
              onClick={() => setPurchasesMode('keep-ratio')}
              selected={purchasesMode === 'keep-ratio'}
              subtext={
                lang === 'es'
                  ? 'Mantendremos la proporción entre el consumo y las ventas del último ejercicio.'
                  : 'We will use your company’s current cost of goods sold to revenue ratio as a reference.'
              }
              title={lang === 'es' ? 'Mantener el consumo como porcentaje de ventas' : 'Keep cost of goods sold as a percentage of revenue'}
            />
            <OptionCard
              onClick={() => setPurchasesMode('constant-growth')}
              selected={purchasesMode === 'constant-growth'}
              subtext={
                lang === 'es'
                  ? 'Define una tasa anual de crecimiento para el consumo durante los próximos 5 años.'
                  : 'Define an annual growth rate for cost of goods sold over the next 5 years.'
              }
              title={lang === 'es' ? 'Hacer crecer el consumo a una tasa constante' : 'Grow cost of goods sold at a constant rate'}
            />
            <OptionCard
              onClick={() => setPurchasesMode('benchmark-growth')}
              selected={purchasesMode === 'benchmark-growth'}
              subtext={
                lang === 'es'
                  ? 'Aplicamos el porcentaje sectorial a las ventas históricas y hacemos crecer ese gasto a la tasa anual de referencia.'
                  : 'We apply the sector ratio to historical sales and grow that cost at the annual benchmark rate.'
              }
              title={lang === 'es' ? 'Usar benchmark sectorial y su crecimiento reciente' : 'Use the sector benchmark and its recent growth'}
            />
            <OptionCard
              onClick={() => setPurchasesMode('converge-benchmark')}
              selected={purchasesMode === 'converge-benchmark'}
              subtext={
                lang === 'es'
                  ? 'La empresa irá convergiendo desde su nivel actual hasta el benchmark sectorial en el plazo que indiques.'
                  : 'The company will move from its current level toward the sector benchmark over the period you choose.'
              }
              title={lang === 'es' ? 'Converger con el benchmark en X años' : 'Converge to the benchmark over X years'}
            />
          </div>
          {purchasesMode === 'constant-growth' && (
            <PercentInput label={t.labels.annualGrowth} onChange={setPurchasesGrowth} value={purchasesGrowth} />
          )}
          {purchasesMode === 'converge-benchmark' && (
            <label className="block text-sm text-mutedInk">
              {t.labels.xYears}
              <input
                className="no-spinner mt-1 w-full rounded-lg border border-line px-3 py-2"
                min={1} max={5} step={1}
                onChange={(e) => setPurchasesConvergeYears(Number(e.target.value))}
                type="number"
                value={purchasesConvergeYears}
              />
            </label>
          )}
          <SummaryGrid
            labels={t.summary}
            assumption={
              <>
                {purchasesMode === 'keep-ratio' && <p>{`${t.labels.currentRatio}: ${ratio(baseFinancials.cogs, baseRevenue)}`}</p>}
                {purchasesMode === 'constant-growth' && <p>{`${t.labels.growthRate}: ${formatNumber(readRate(purchasesGrowth), lang)}%`}</p>}
                {purchasesMode === 'benchmark-growth' && <p>{`${t.labels.benchmarkPlusGrowth}: ${formatNumber(BENCHMARK_PURCHASES_RATIO, lang)}% · ${formatNumber(BENCHMARK_RATE, lang)}%`}</p>}
                {purchasesMode === 'converge-benchmark' && <p>{`${t.labels.linearConvergenceXYears}: ${purchasesConvergeYears}`}</p>}
              </>
            }
            benchmark={
              <>
                <p>{`${t.labels.benchmarkPurchasesRevenue}: ${formatNumber(BENCHMARK_PURCHASES_RATIO, lang)}%`}</p>
                <p>{`${t.labels.benchmarkGrowthLast3y}: ${formatNumber(BENCHMARK_RATE, lang)}%`}</p>
              </>
            }
            current={
              <>
                <p>{`${t.labels.currentPurchases}: ${amount(baseFinancials.cogs)}`}</p>
                <p>{`${t.labels.purchasesRevenue}: ${ratio(baseFinancials.cogs, baseRevenue)}`}</p>
              </>
            }
            year5={
              <>
                <p>{`${t.labels.year5Purchases}: ${projectedAmount(forecast.cogs?.[4])}`}</p>
                <p>{`${t.labels.year5PurchasesRevenue}: ${ratio(forecast.cogs?.[4], salesYear5)}`}</p>
              </>
            }
          />
        </SectionCard>

        <SectionCard title={lang === 'es' ? 'Gastos Administrativos' : 'Administrative expenses'}>
          <p className="font-editorial text-lg text-slateInk">{t.adminQuestion}</p>
          <div className="grid gap-2 md:grid-cols-2">
            <OptionCard
              onClick={() => setAdminMode('keep-ratio')}
              selected={adminMode === 'keep-ratio'}
              subtext={
                lang === 'es'
                  ? 'Usaremos como referencia el porcentaje actual de gastos administrativos sobre ventas de tu empresa.'
                  : 'We will use your company’s current administrative-expenses-to-revenue ratio as a reference.'
              }
              title={lang === 'es' ? 'Mantener gastos administrativos como porcentaje de ventas' : 'Keep administrative expenses as a percentage of revenue'}
            />
            <OptionCard
              onClick={() => setAdminMode('constant-growth')}
              selected={adminMode === 'constant-growth'}
              subtext={
                lang === 'es'
                  ? 'Define una tasa anual de crecimiento para los gastos administrativos durante los próximos 5 años.'
                  : 'Define an annual growth rate for administrative expenses over the next 5 years.'
              }
              title={lang === 'es' ? 'Hacer crecer los gastos administrativos a una tasa constante' : 'Grow administrative expenses at a constant rate'}
            />
            <OptionCard
              onClick={() => setAdminMode('benchmark-growth')}
              selected={adminMode === 'benchmark-growth'}
              subtext={
                lang === 'es'
                  ? 'Aplicamos el porcentaje sectorial a las ventas históricas y hacemos crecer ese gasto a la tasa anual de referencia.'
                  : 'We apply the sector ratio to historical sales and grow that cost at the annual benchmark rate.'
              }
              title={lang === 'es' ? 'Usar benchmark sectorial y su crecimiento reciente' : 'Use the sector benchmark and its recent growth'}
            />
            <OptionCard
              onClick={() => setAdminMode('converge-benchmark')}
              selected={adminMode === 'converge-benchmark'}
              subtext={
                lang === 'es'
                  ? 'La empresa irá convergiendo desde su nivel actual hasta el benchmark sectorial en el plazo que indiques.'
                  : 'The company will move from its current level toward the sector benchmark over the period you choose.'
              }
              title={lang === 'es' ? 'Converger con el benchmark en X años' : 'Converge to the benchmark over X years'}
            />
          </div>
          {adminMode === 'constant-growth' && (
            <PercentInput label={t.labels.annualGrowth} onChange={setAdminGrowth} value={adminGrowth} />
          )}
          {adminMode === 'converge-benchmark' && (
            <label className="block text-sm text-mutedInk">
              {t.labels.xYears}
              <input
                className="no-spinner mt-1 w-full rounded-lg border border-line px-3 py-2"
                min={1} max={5} step={1}
                onChange={(e) => setAdminConvergeYears(Number(e.target.value))}
                type="number"
                value={adminConvergeYears}
              />
            </label>
          )}
          <SummaryGrid
            labels={t.summary}
            assumption={
              <>
                {adminMode === 'keep-ratio' && <p>{`${t.labels.currentRatio}: ${ratio(baseFinancials.administrativeExpenses, baseRevenue)}`}</p>}
                {adminMode === 'constant-growth' && <p>{`${t.labels.growthRate}: ${formatNumber(readRate(adminGrowth), lang)}%`}</p>}
                {adminMode === 'benchmark-growth' && <p>{`${t.labels.benchmarkPlusGrowth}: ${formatNumber(BENCHMARK_ADMIN_RATIO, lang)}% · ${formatNumber(BENCHMARK_RATE, lang)}%`}</p>}
                {adminMode === 'converge-benchmark' && <p>{`${t.labels.linearConvergence}: ${adminConvergeYears} ${lang === 'es' ? 'años' : 'years'}`}</p>}
              </>
            }
            benchmark={
              <>
                <p>{`${t.labels.benchmarkAdminRevenue}: ${formatNumber(BENCHMARK_ADMIN_RATIO, lang)}%`}</p>
                <p>{`${t.labels.benchmarkGrowthLast3y}: ${formatNumber(BENCHMARK_RATE, lang)}%`}</p>
              </>
            }
            current={
              <>
                <p>{`${t.labels.currentAdmin}: ${amount(baseFinancials.administrativeExpenses)}`}</p>
                <p>{`${t.labels.adminRevenue}: ${ratio(baseFinancials.administrativeExpenses, baseRevenue)}`}</p>
              </>
            }
            year5={
              <>
                <p>{`${t.labels.year5AdminExpenses}: ${projectedAmount(forecast.administrativeExpenses?.[4])}`}</p>
                <p>{`${t.labels.year5AdminRevenue}: ${ratio(forecast.administrativeExpenses?.[4], salesYear5)}`}</p>
              </>
            }
          />
        </SectionCard>

        <SectionCard title={lang === 'es' ? 'Gastos de Personal' : 'Personnel expenses'}>
          <p className="font-editorial text-lg text-slateInk">{t.personnelQuestion}</p>
          <p className="font-editorial text-base text-slateInk">{t.fteQuestion}</p>
          <div className="flex gap-2">
            <button className={`rounded-full border px-4 py-1 text-sm ${useFtePath ? 'border-accent bg-ivory' : 'border-line bg-white'}`} onClick={() => setUseFtePath(true)} type="button">
              {t.yes}
            </button>
            <button className={`rounded-full border px-4 py-1 text-sm ${!useFtePath ? 'border-accent bg-ivory' : 'border-line bg-white'}`} onClick={() => setUseFtePath(false)} type="button">
              {t.no}
            </button>
          </div>

          {useFtePath ? (
            <>
              <label className="block text-sm text-mutedInk">
                {t.labels.currentFte}
                <input className="no-spinner mt-1 w-full rounded-lg border border-line px-3 py-2"
                  min={1} required aria-invalid={invalidFte} onChange={e => setHeadcount(e.target.value)}
                  type="number" value={headcount} />
              </label>
              {invalidFte && <p className="text-sm text-red-800">
                {lang === 'es' ? 'Indica la plantilla actual en personas enteras, como mínimo una.' : 'Enter a whole number of current employees, at least one.'}
              </p>}
              {missingPayroll && <p role="alert" className="text-sm text-red-800">
                {lang === 'es'
                  ? 'Para calcular el coste por empleado, introduce el gasto de personal en la cuenta de resultados o elige la referencia sectorial.'
                  : 'To calculate cost per employee, enter personnel expense in the income statement or select the sector benchmark.'}
              </p>}
              <div className="grid gap-2 md:grid-cols-2">
                <div className="grid md:col-span-2">
                  <OptionCard
                    onClick={() => setFteMode('salary-and-hires')}
                    selected={fteMode === 'salary-and-hires'}
                    title={lang === 'es' ? 'Crecimiento de salarios existentes y nuevas contrataciones' : 'Salary growth for existing staff and new hires'}
                    subtext={lang === 'es'
                      ? 'Aplicamos la subida anual a la plantilla actual. Cada alta entra con el coste medio del año en que se incorpora.'
                      : 'We apply the annual increase to current staff. New hires start at the average cost for their first year.'}
                  />
                </div>
                <OptionCard
                  onClick={() => setFteMode('add-employees')}
                  selected={fteMode === 'add-employees'}
                  subtext={
                    lang === 'es'
                      ? 'Las altas cuentan desde enero. El coste por empleado no cambia.'
                      : 'Hires start in January. Cost per employee stays flat.'
                  }
                  title={lang === 'es' ? 'Solo nuevas contrataciones' : 'New hires only'}
                />
                <OptionCard
                  onClick={() => setFteMode('grow-cost-per-employee')}
                  selected={fteMode === 'grow-cost-per-employee'}
                  subtext={
                    lang === 'es'
                      ? 'Define una tasa anual de crecimiento para el coste medio por empleado.'
                      : 'Define an annual growth rate for the average cost per employee.'
                  }
                  title={lang === 'es' ? 'Solo crecimiento salarial' : 'Salary growth only'}
                />
                <OptionCard
                  onClick={() => setFteMode('benchmark-cpe-growth')}
                  selected={fteMode === 'benchmark-cpe-growth'}
                  subtext={
                    lang === 'es'
                      ? 'Partimos del coste sectorial por empleado y aplicamos la tasa anual de referencia.'
                      : 'We will apply the sector reference for cost per employee to project its evolution.'
                  }
                  title={lang === 'es' ? 'Usar benchmark para el crecimiento del coste por empleado' : 'Use a benchmark for cost-per-employee growth'}
                />
                <OptionCard
                  onClick={() => setFteMode('inflation-cpe-growth')}
                  selected={fteMode === 'inflation-cpe-growth'}
                  subtext={
                    lang === 'es'
                      ? 'Aplicaremos la inflación de referencia de VYM al coste histórico por empleado.'
                      : 'We will apply VYM inflation to the historical cost per employee.'
                  }
                  title={
                    lang === 'es'
                      ? 'Referenciar el crecimiento del coste por empleado a la inflación'
                      : 'Tie cost-per-employee growth to inflation'
                  }
                />
              </div>
              {usesSalaryGrowth && (
                <PercentInput label={lang === 'es' ? 'Crecimiento salarial anual' : 'Annual salary growth'}
                  onChange={setCostPerEmployeeGrowth} value={costPerEmployeeGrowth} />
              )}
              {usesHires && (
                <fieldset className="min-w-0 space-y-2">
                  <legend className="text-sm text-slateInk">
                    {lang === 'es' ? 'Nuevas contrataciones por año' : 'New hires by year'}
                  </legend>
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
                    {YEARS.map((year, index) => (
                      <label className="min-w-0 text-sm text-mutedInk" key={year}>
                        {`${t.labels.yearLabel} ${year}`}
                        <input
                          className="mt-1 w-full rounded-lg border border-line px-2 py-2 aria-invalid:border-red-700"
                          aria-invalid={!Number.isSafeInteger(additionalEmployees[index])}
                          inputMode="numeric"
                          placeholder="0"
                          onChange={event => {
                            const value = event.target.value.replace(/^0+(?=\d)/, '');
                            setHireInputs(current => current.map((raw, i) => i === index ? value : raw));
                          }}
                          type="text"
                          value={hireInputs[index]}
                        />
                      </label>
                    ))}
                  </div>
                  {fteMode === 'salary-and-hires' && (
                    <div className="rounded-xl border border-line bg-ivory p-3 text-sm text-slateInk">
                      <div className="flex flex-wrap gap-x-6 gap-y-2">
                        {(['even', 'start'] as const).map(timing => (
                          <label key={timing} className="flex items-center gap-2">
                            <input name="hiringTiming" type="radio" className="accent-accent"
                              checked={hiringTiming === timing} onChange={() => setHiringTiming(timing)} />
                            {timing === 'even'
                              ? lang === 'es' ? 'Altas repartidas durante el año' : 'Hires spread throughout the year'
                              : lang === 'es' ? 'Todas al inicio del año' : 'All hired at the start of the year'}
                          </label>
                        ))}
                      </div>
                      <p className="mt-2 text-mutedInk">
                        {hiringTiming === 'even'
                          ? lang === 'es' ? 'Cada alta computa medio año al incorporarse y un año completo a partir del siguiente.' : 'Each hire counts for half a year initially and a full year thereafter.'
                          : lang === 'es' ? 'Cada alta computa un año completo desde su incorporación.' : 'Each hire counts for a full year from the outset.'}
                      </p>
                    </div>
                  )}
                </fieldset>
              )}
              {fteMode === 'salary-and-hires' && forecast.payroll && (
                <p className="text-sm leading-relaxed text-accent">
                  {lang === 'es' ? 'Año 1 · Plantilla media: ' : 'Year 1 · Average headcount: '}
                  {formatOneDecimal(forecast.payroll.averageFte[0], lang)} × {inEuros(forecast.payroll.costPerEmployee[0], unit, lang)}
                  {' = '}{inEuros(forecast.payroll.personnelExpenses[0], unit, lang)}
                  {lang === 'es' ? ' de gasto de personal.' : ' in personnel expenses.'}
                </p>
              )}
              <SummaryGrid
                labels={t.summary}
                assumption={
                  <>
                    {usesHires && <p>{`${lang === 'es' ? 'Altas por año' : 'Additional employees by year'}: ${additionalEmployees.map(n => Number.isSafeInteger(n) ? n : '—').join(', ')}`}</p>}
                    {usesSalaryGrowth && <p>{`${t.labels.costPerEmployeeGrowth}: ${formatNumber(readRate(costPerEmployeeGrowth), lang)}%`}</p>}
                    {fteMode === 'benchmark-cpe-growth' && <p>{amount(benchmarkEmployeeCost)} · {formatNumber(BENCHMARK_RATE, lang)}%</p>}
                    {fteMode === 'inflation-cpe-growth' && <p>{`${lang === 'es' ? 'Inflación' : 'Inflation'}: ${INFLATION_REF}%`}</p>}
                  </>
                }
                benchmark={
                  <>
                    <p>{`${t.labels.benchmarkCostPerEmployee}: ${amount(benchmarkEmployeeCost)}`}</p>
                    <p>{`${t.labels.inflationRef}: ${INFLATION_REF}%`}</p>
                  </>
                }
                current={
                  <>
                    <p>{`${t.labels.currentFte}: ${invalidFte ? '—' : formatNumber(currentFte, lang, 0)}`}</p>
                    <p>{`${t.labels.currentPersonnelExpense}: ${amount(baseFinancials.personnelExpenses)}`}</p>
                    <p>{`${t.labels.currentCostPerEmployee}: ${amount(personnelCostPerEmployeeCurrent)}`}</p>
                  </>
                }
                year5={
                  <>
                    <p>{`${t.labels.year5Fte}: ${forecast.payroll ? formatNumber(forecast.payroll.fte[4], lang, 0) : '—'}`}</p>
                    {fteMode === 'salary-and-hires' && <p>{lang === 'es' ? 'Plantilla media: ' : 'Average headcount: '}
                      {forecast.payroll ? formatOneDecimal(forecast.payroll.averageFte[4], lang) : '—'}</p>}
                    <p>{`${t.labels.year5CostPerEmployee}: ${projectedAmount(forecast.payroll?.costPerEmployee[4])}`}</p>
                    <p>{`${t.labels.year5TotalPersonnelExpense}: ${projectedAmount(forecast.personnelExpenses?.[4])}`}</p>
                  </>
                }
              />
            </>
          ) : (
            <>
              <div className="grid gap-2">
                <OptionCard
                  onClick={() => setPersonnelMode('keep-ratio')}
                  selected={personnelMode === 'keep-ratio'}
                  subtext={
                    lang === 'es'
                      ? 'Usaremos como referencia el porcentaje actual de gastos de personal sobre ventas de tu empresa.'
                      : 'We will use your company’s current personnel-expenses-to-revenue ratio as a reference.'
                  }
                  title={lang === 'es' ? 'Mantener gastos de personal como porcentaje de ventas' : 'Keep personnel expenses as a percentage of revenue'}
                />
                <OptionCard
                  onClick={() => setPersonnelMode('constant-growth')}
                  selected={personnelMode === 'constant-growth'}
                  subtext={
                    lang === 'es'
                      ? 'Define una tasa anual de crecimiento para los gastos de personal durante los próximos 5 años.'
                      : 'Define an annual growth rate for personnel expenses over the next 5 years.'
                  }
                  title={lang === 'es' ? 'Hacer crecer los gastos de personal a una tasa constante' : 'Grow personnel expenses at a constant rate'}
                />
                <OptionCard
                  onClick={() => setPersonnelMode('benchmark-growth')}
                  selected={personnelMode === 'benchmark-growth'}
                  subtext={
                    lang === 'es'
                      ? 'Aplicamos el porcentaje sectorial a las ventas históricas y hacemos crecer ese gasto a la tasa anual de referencia.'
                      : 'We apply the sector ratio to historical sales and grow that cost at the annual benchmark rate.'
                  }
                  title={lang === 'es' ? 'Usar benchmark sectorial y su crecimiento reciente' : 'Use the sector benchmark and its recent growth'}
                />
                <OptionCard
                  onClick={() => setPersonnelMode('converge-benchmark')}
                  selected={personnelMode === 'converge-benchmark'}
                  subtext={
                    lang === 'es'
                      ? 'La empresa irá convergiendo desde su nivel actual hasta el benchmark sectorial en el plazo que indiques.'
                      : 'The company will move from its current level toward the sector benchmark over the period you choose.'
                  }
                  title={lang === 'es' ? 'Converger con el benchmark en X años' : 'Converge to the benchmark over X years'}
                />
              </div>
              {personnelMode === 'constant-growth' && (
                <PercentInput label={t.labels.annualGrowth} onChange={setPersonnelGrowth} value={personnelGrowth} />
              )}
              {personnelMode === 'converge-benchmark' && (
                <label className="block text-sm text-mutedInk">
                  {t.labels.xYears}
                  <input
                    className="no-spinner mt-1 w-full rounded-lg border border-line px-3 py-2"
                    min={1} max={5} step={1}
                    onChange={(e) => setPersonnelConvergeYears(Number(e.target.value))}
                    type="number"
                    value={personnelConvergeYears}
                  />
                </label>
              )}
              <SummaryGrid
                labels={t.summary}
                assumption={
                  <>
                    {personnelMode === 'keep-ratio' && <p>{`${t.labels.currentRatio}: ${ratio(baseFinancials.personnelExpenses, baseRevenue)}`}</p>}
                    {personnelMode === 'constant-growth' && <p>{`${t.labels.growthRate}: ${formatNumber(readRate(personnelGrowth), lang)}%`}</p>}
                    {personnelMode === 'benchmark-growth' && <p>{`${t.labels.benchmarkPlusGrowth}: ${formatNumber(BENCHMARK_PERSONNEL_RATIO, lang)}% · ${formatNumber(BENCHMARK_RATE, lang)}%`}</p>}
                    {personnelMode === 'converge-benchmark' && <p>{`${t.labels.linearConvergenceXYears}: ${personnelConvergeYears}`}</p>}
                  </>
                }
                benchmark={
                  <>
                    <p>{`${t.labels.benchmarkPersonnelRevenue}: ${formatNumber(BENCHMARK_PERSONNEL_RATIO, lang)}%`}</p>
                    <p>{`${t.labels.benchmarkGrowthLast3y}: ${formatNumber(BENCHMARK_RATE, lang)}%`}</p>
                  </>
                }
                current={
                  <>
                    <p>{`${t.labels.currentPersonnelExpense}: ${amount(baseFinancials.personnelExpenses)}`}</p>
                    <p>{`${t.labels.currentPersonnelRevenue}: ${ratio(baseFinancials.personnelExpenses, baseRevenue)}`}</p>
                  </>
                }
                year5={
                  <>
                    <p>{`${t.labels.year5PersonnelExpense}: ${projectedAmount(forecast.personnelExpenses?.[4])}`}</p>
                    <p>{`${t.labels.year5PersonnelRevenue}: ${ratio(forecast.personnelExpenses?.[4], salesYear5)}`}</p>
                  </>
                }
              />
            </>
          )}
        </SectionCard>

        {loaded && (forecast.years ? (
          <OperatingProjection years={forecast.years} lang={lang} unit={unit} />
        ) : !forecast.revenue || (useFtePath && (invalidFte || missingPayroll)) ? null : (
          <p role="alert" className="rounded-xl border border-line p-4 text-red-800">
            {baseRevenue === 0
              ? lang === 'es' ? 'Sin ventas históricas no hay un porcentaje de referencia. Revisa las ventas o utiliza tasas de crecimiento para los gastos.'
                : 'No historical ratio is available without sales. Review revenue or use cost growth rates.'
              : lang === 'es' ? 'Revisa las hipótesis sin resultado. Usa tasas desde −100 %, plazos de 1 a 5 años y una plantilla de al menos una persona con altas enteras no negativas.'
                : 'Check the assumptions without a result. Use rates of at least −100%, whole periods of 1–5 years and positive headcount with non-negative whole hires.'}
          </p>
        ))}

        <SectionCard title="CAPEX">
          <p className="font-editorial text-lg text-slateInk">{t.capexQuestion}</p>
          <div className="grid gap-2 md:grid-cols-2">
            <OptionCard
              onClick={() => setCapexMode('investment-plan')}
              selected={capexMode === 'investment-plan'}
              subtext={
                lang === 'es'
                  ? 'Introduce tu plan de inversiones para los próximos 5 años en la unidad seleccionada.'
                  : 'Enter your investment plan for the next 5 years in the selected unit.'
              }
              title={lang === 'es' ? 'Plan de inversiones en los próximos 5 años' : 'Investment plan for the next 5 years'}
            />
            <OptionCard
              onClick={() => setCapexMode('reinvest-maintain')}
              selected={capexMode === 'reinvest-maintain'}
              subtext={
                lang === 'es'
                  ? 'Supondremos que el CAPEX será igual a la amortización proyectada.'
                  : 'We will assume CAPEX is equal to projected depreciation and amortization.'
              }
              title={lang === 'es' ? 'Reinvertir para reponer' : 'Reinvest to maintain the asset base'}
            />
            <OptionCard
              onClick={() => setCapexMode('constant-ratio')}
              selected={capexMode === 'constant-ratio'}
              subtext={
                lang === 'es'
                  ? 'Usaremos el ratio actual de tu empresa y te pediremos que lo confirmes.'
                  : 'We will use your company’s current ratio and ask you to confirm it.'
              }
              title={lang === 'es' ? 'Mantener ratio constante' : 'Keep a constant ratio'}
            />
            <OptionCard
              onClick={() => setCapexMode('converge-benchmark-5y')}
              selected={capexMode === 'converge-benchmark-5y'}
              subtext={
                lang === 'es'
                  ? 'Usaremos los ratios de los comparables para que la empresa converja a ellos en un plan a 5 años.'
                  : 'We will use comparable-company ratios so the company converges to them over a 5-year plan.'
              }
              title={lang === 'es' ? 'Converger con benchmark en 5 años' : 'Converge to benchmark over 5 years'}
            />
          </div>

          {capexMode === 'investment-plan' && (
            <div className="space-y-2">
              <p className="text-sm text-mutedInk">{t.labels.fixedAssets}</p>
              <div className="grid gap-2 sm:grid-cols-5">
                {YEARS.map((year, index) => (
                  <ForecastAmountInput compact lang={lang} unit={unit}
                    key={`fixed-${year}`}
                    label={`${t.labels.yearLabel} ${year}`}
                    onChange={(value) => {
                      const next = [...fixedPlan];
                      next[index] = value;
                      setFixedPlan(next);
                    }}
                    value={fixedPlan[index]}
                  />
                ))}
              </div>

              <p className="text-sm text-mutedInk">{t.labels.intangibleAssets}</p>
              <div className="grid gap-2 sm:grid-cols-5">
                {YEARS.map((year, index) => (
                  <ForecastAmountInput compact lang={lang} unit={unit}
                    key={`intangible-${year}`}
                    label={`${t.labels.yearLabel} ${year}`}
                    onChange={(value) => {
                      const next = [...intangiblePlan];
                      next[index] = value;
                      setIntangiblePlan(next);
                    }}
                    value={intangiblePlan[index]}
                  />
                ))}
              </div>

              <p className="font-editorial text-sm text-slateInk">
                {lang === 'es'
                  ? `Las inversiones a realizar en los próximos 5 años son ${formatOneDecimal(totalInvestmentPlan, lang)} ${sentenceUnitLabel}.`
                  : `The investments to be made over the next 5 years amount to ${formatOneDecimal(totalInvestmentPlan, lang)} ${sentenceUnitLabel}.`}
              </p>
            </div>
          )}

          {capexMode === 'constant-ratio' && (
            <div className="grid gap-3 md:grid-cols-2">
              <label className="text-sm text-mutedInk">
                {t.labels.fixedAssetsRevenueLabel}
                <input className="no-spinner mt-1 w-full rounded-lg border border-line px-3 py-2" onChange={(e) => setFixedRatio(Number(e.target.value) || 0)} type="number" value={fixedRatio} />
              </label>
              <label className="text-sm text-mutedInk">
                {t.labels.intangibleAssetsRevenueLabel}
                <input className="no-spinner mt-1 w-full rounded-lg border border-line px-3 py-2" onChange={(e) => setIntangibleRatio(Number(e.target.value) || 0)} type="number" value={intangibleRatio} />
              </label>
            </div>
          )}

          <SummaryGrid
            labels={t.summary}
            assumption={
              <>
                {capexMode === 'investment-plan' && <p>{t.labels.investmentPlan}</p>}
                {capexMode === 'reinvest-maintain' && <p>CAPEX = depreciation</p>}
                {capexMode === 'constant-ratio' && <p>constant ratio</p>}
                {capexMode === 'converge-benchmark-5y' && <p>benchmark convergence</p>}
              </>
            }
            benchmark={
              <>
                <p>{`${t.labels.benchmarkFixedRevenue}: ${formatNumber(BENCHMARK_FIXED_RATIO, lang)}%`}</p>
                <p>{`${t.labels.benchmarkIntangibleRevenue}: ${formatNumber(BENCHMARK_INTANGIBLE_RATIO, lang)}%`}</p>
              </>
            }
            current={
              <>
                <p>{`${t.labels.currentFixedAssets}: ${amount(baseFinancials.fixedAssets)}`}</p>
                <p>{`${t.labels.currentIntangibleAssets}: ${amount(baseFinancials.intangibleAssets)}`}</p>
                <p>{`${t.labels.fixedAssetsRevenue}: ${formatNumber(baseRevenue > 0 ? (baseFinancials.fixedAssets / baseRevenue) * 100 : 0, lang)}%`}</p>
                <p>{`${t.labels.intangibleAssetsRevenue}: ${formatNumber(baseRevenue > 0 ? (baseFinancials.intangibleAssets / baseRevenue) * 100 : 0, lang)}%`}</p>
              </>
            }
            year5={
              <>
                <p>{`${t.labels.year5Capex}: ${projectedAmount(fixedPlan[4] + intangiblePlan[4])}`}</p>
                <p>{`${t.labels.cumulative5yCapex}: ${projectedAmount(totalInvestmentPlan)}`}</p>
                <p>{`${t.labels.year5FixedRevenue}: ${formatNumber(fixedRatio, lang)}%`}</p>
                <p>{`${t.labels.year5IntangibleRevenue}: ${formatNumber(intangibleRatio, lang)}%`}</p>
              </>
            }
          />
        </SectionCard>

        <SectionCard title={lang === 'es' ? 'Amortizaciones' : 'Depreciation & amortization'}>
          <p className="font-editorial text-lg text-slateInk">{t.amortizationQuestion}</p>
          <div className="rounded-xl border border-accent bg-ivory p-3">
            <p className="font-editorial text-[15px] text-slateInk">
              {lang === 'es'
                ? 'Proyectar amortizaciones como porcentaje de activos amortizables'
                : 'Project depreciation and amortization as a percentage of amortizable assets'}
            </p>
            <p className="mt-1 text-sm text-mutedInk">
              {lang === 'es'
                ? 'Usaremos el ratio actual de amortizaciones sobre activos amortizables de tu empresa.'
                : 'We will use your company’s current depreciation and amortization ratio over amortizable assets.'}
            </p>
          </div>
          <p className="text-sm text-mutedInk">
            {lang === 'es' ? 'Activos amortizables = Inmovilizado Fijo + Activos Intangibles' : 'Amortizable assets = Fixed Assets + Intangible Assets'}
          </p>
          <SummaryGrid
            labels={t.summary}
            assumption={<p>{`${t.labels.amortizationRatioAssumption}: ${formatNumber(currentAmortizationRatio * 100, lang)}%`}</p>}
            benchmark={
              <>
                <p>Benchmark</p>
                <p>{`${t.labels.amortizationOverRevenueBenchmark}: ${formatNumber(benchmarkAmortizationRevenueRatio, lang)}%`}</p>
              </>
            }
            current={
              <>
                <p>{`${t.labels.currentAmortization}: ${amount(currentAmortization)}`}</p>
                <p>{`${t.labels.currentAmortizableAssets}: ${amount(currentAmortizableAssets)}`}</p>
                <p>{`${t.labels.amortizationOverAmortizableAssets}: ${formatNumber(currentAmortizationRatio * 100, lang)}%`}</p>
                <p>{`${t.labels.amortizationOverRevenue}: ${formatNumber(currentAmortizationRevenueRatio, lang)}%`}</p>
              </>
            }
            year5={
              <>
                <p>{`${t.labels.year5Amortization}: ${projectedAmount(projectedYear5Amortization)}`}</p>
                <p>{`${t.labels.year5AmortizationOverRevenue}: ${ratio(projectedYear5Amortization, salesYear5)}`}</p>
              </>
            }
          />
        </SectionCard>

        <SectionCard title={t.workingCapital.title}>
          <div className="space-y-2">
            <p className="font-editorial text-lg text-slateInk">{t.workingCapital.body}</p>
            <p className="rounded-xl border border-line bg-ivory p-3 font-editorial text-sm text-slateInk">{t.workingCapital.formula}</p>
          </div>

          <div className="grid gap-3 md:grid-cols-2">
            <div className="rounded-xl border border-line bg-ivory p-3">
              <div className="space-y-1 font-editorial text-sm text-slateInk">
                <p>{`${t.labels.calculatedCollectionDays}: ${formatOneDecimal(calculatedWorkingCapitalDays.collection, lang)}`}</p>
                <p>{`${t.labels.calculatedInventoryDays}: ${formatOneDecimal(calculatedWorkingCapitalDays.inventory, lang)}`}</p>
                <p>{`${t.labels.calculatedPaymentDays}: ${formatOneDecimal(calculatedWorkingCapitalDays.payment, lang)}`}</p>
                <p>{`${t.labels.currentOperatingWorkingCapital}: ${amount(currentOperatingWorkingCapital)}`}</p>
              </div>
            </div>

            <div className="rounded-xl border border-line bg-ivory p-3">
              <p className="font-editorial text-sm text-mutedInk">{t.workingCapital.benchmarkTitle}</p>
              <div className="mt-1 space-y-1 font-editorial text-sm text-slateInk">
                <p>{`${t.labels.benchmarkCollectionDays}: ${formatOneDecimal(BENCHMARK_COLLECTION_DAYS, lang)}`}</p>
                <p>{`${t.labels.benchmarkInventoryDays}: ${formatOneDecimal(BENCHMARK_INVENTORY_DAYS, lang)}`}</p>
                <p>{`${t.labels.benchmarkPaymentDays}: ${formatOneDecimal(BENCHMARK_PAYMENT_DAYS, lang)}`}</p>
              </div>
            </div>
          </div>

          <div className="space-y-3">
            <p className="font-editorial text-lg text-slateInk">{t.workingCapital.confirmationQuestion}</p>
            <div className="flex flex-wrap gap-2">
              <button
                className={`rounded-full border px-4 py-2 text-sm ${workingCapitalMode === 'confirmed' ? 'border-accent bg-ivory' : 'border-line bg-white'}`}
                onClick={() => setWorkingCapitalMode('confirmed')}
                type="button"
              >
                {t.workingCapital.confirmButton}
              </button>
              <button
                className={`rounded-full border px-4 py-2 text-sm ${workingCapitalMode === 'manual' ? 'border-accent bg-ivory' : 'border-line bg-white'}`}
                onClick={() => setWorkingCapitalMode('manual')}
                type="button"
              >
                {t.workingCapital.manualButton}
              </button>
            </div>
          </div>

          {workingCapitalMode === 'manual' && (
            <div className="rounded-xl border border-line bg-ivory p-3">
              <p className="font-editorial text-[15px] text-slateInk">{t.workingCapital.manualTitle}</p>
              <div className="mt-3 grid gap-3 md:grid-cols-3">
                {[
                  { key: 'collection' as const, label: t.labels.manualCollectionDays, value: selectedWorkingCapitalDays.collection },
                  { key: 'inventory' as const, label: t.labels.manualInventoryDays, value: selectedWorkingCapitalDays.inventory },
                  { key: 'payment' as const, label: t.labels.manualPaymentDays, value: selectedWorkingCapitalDays.payment },
                ].map((item) => (
                  <label className="text-sm text-mutedInk" key={item.key}>
                    {item.label}
                    <input
                      data-working-capital-days={item.value}
                      className="mt-1 w-full rounded-lg border border-line bg-white px-3 py-2 text-slateInk outline-none transition focus:border-accent"
                      inputMode="decimal"
                      onChange={(event) => setManualWorkingCapitalDays((current) => ({ ...current, [item.key]: event.target.value }))}
                      type="text"
                      value={manualWorkingCapitalDays[item.key]}
                    />
                  </label>
                ))}
              </div>
            </div>
          )}
        </SectionCard>

        {impliedPolicyFlags.length > 0 && (
          <section className="rounded-2xl border border-line bg-white p-5 shadow-whisper">
            {impliedPolicyFlags.map((flag) => (
              <p className="text-sm text-slateInk" key={flag}>
                {flag}
              </p>
            ))}
          </section>
        )}
      </div>
    </WizardStepShell>
  );
}
