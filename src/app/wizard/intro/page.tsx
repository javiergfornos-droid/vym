import { redirect } from 'next/navigation';

import { getWizardContext, type WizardSearchParams } from '@/lib/wizard-query';

export default function LegacyPage({ searchParams }: { searchParams: WizardSearchParams }) {
  const { lang, query } = getWizardContext(searchParams);
  redirect(`/wizard/company-identification?${query}&lang=${lang}`);
}
