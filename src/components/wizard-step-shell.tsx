import { ReactNode } from 'react';

import { type Language } from '@/lib/i18n';
import { WizardBottomNav } from './wizard-bottom-nav';

type Props = {
  lang: Language;
  title: string;
  description: ReactNode;
  children?: ReactNode;
  step: number;
  total: number;
  backHref?: string;
  nextHref?: string;
  nextFormId?: string;
  wide?: boolean;
};

export function WizardStepShell({
  lang,
  title,
  description,
  children,
  step,
  total,
  backHref,
  nextHref,
  nextFormId,
  wide = false,
}: Props) {
  return (
    <main lang={lang} className={`mx-auto ${wide ? 'max-w-7xl' : 'max-w-4xl'} px-4 pb-14 pt-28 sm:px-6`}>
      <header className="mb-8 border-b border-line pb-6">
        <h1 className="font-editorial text-4xl text-slateInk">{title}</h1>
        <p className="mt-3 max-w-2xl font-editorial text-lg leading-relaxed text-mutedInk">{description}</p>
      </header>
      <section className="rounded-2xl border border-line bg-white p-4 font-editorial shadow-whisper sm:p-8">
        {children}
        <div className="mt-8 flex justify-end">
          <WizardBottomNav
            backHref={backHref}
            lang={lang}
            mode="buttons"
            nextFormId={nextFormId}
            nextHref={nextHref}
            step={step}
            total={total}
          />
        </div>
      </section>
      <WizardBottomNav backHref={backHref} lang={lang} mode="meta" nextHref={nextHref} step={step} total={total} />
    </main>
  );
}
