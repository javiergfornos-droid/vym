import { TopNav } from '@/components/top-nav';
import { RevenueAssumptionsSpeedTrack } from '@/components/revenue-assumptions-speed-track';
import { RevenueAssumptionsStepByStep } from '@/components/revenue-assumptions-step';
import { getWizardContext, type WizardSearchParams } from '@/lib/wizard-query';

type Props = { searchParams: WizardSearchParams & { track?: string } };

export default function RevenueAssumptionsPage({ searchParams }: Props) {
  const { lang, unit, query } = getWizardContext(searchParams);

  const track = searchParams.track === 'speed' ? 'speed' : 'step';

  const backHref = `/wizard/revenue-assumptions/mode?${query}`;

  return (
    <>
      <TopNav currentPath={`/wizard/revenue-assumptions?${query}&track=${track}`} lang={lang} />
      {track === 'speed' ? (
        <RevenueAssumptionsSpeedTrack key={unit} lang={lang} unit={unit} backHref={backHref} />
      ) : (
        <RevenueAssumptionsStepByStep lang={lang} backHref={backHref} />
      )}
    </>
  );
}
