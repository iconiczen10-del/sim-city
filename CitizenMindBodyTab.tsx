// CitizenMindBodyTab.tsx — Unified scrolling Mind & Body tab (Health, Needs, Emotions, Traits) with top jump buttons

import { useRef } from 'react';
import { CitizenEmotionsTab } from './CitizenEmotionsTab';
import { CitizenHealthTab } from './CitizenHealthTab';
import { CitizenNeedsTab } from './CitizenNeedsTab';
import { CitizenTraitsTab } from './CitizenTraitsTab';
import type { Citizen } from './types';

interface CitizenMindBodyTabProps {
  citizen: Citizen;
  currentDay: number;
}

export function CitizenMindBodyTab({ citizen, currentDay }: CitizenMindBodyTabProps) {
  const healthRef = useRef<HTMLElement>(null);
  const needsRef = useRef<HTMLElement>(null);
  const emotionsRef = useRef<HTMLElement>(null);
  const traitsRef = useRef<HTMLElement>(null);

  const jumps = [
    { label: 'Health', ref: healthRef },
    { label: 'Needs', ref: needsRef },
    { label: 'Emotions', ref: emotionsRef },
    { label: 'Traits', ref: traitsRef },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-2 bg-[#0c1220] border border-slate-800/80 rounded-md p-2.5">
        <span className="text-xs text-slate-400 px-1">Jump to:</span>
        {jumps.map((j) => (
          <button
            key={j.label}
            type="button"
            onClick={() => j.ref.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })}
            className="min-h-[44px] sm:min-h-0 px-3 py-1.5 text-xs rounded border border-slate-800 bg-[#090d16] text-slate-200 hover:border-amber-500/50 hover:text-amber-300 cursor-pointer transition-colors"
          >
            {j.label}
          </button>
        ))}
      </div>

      <section ref={healthRef} className="space-y-3 scroll-mt-4">
        <h3 className="font-display text-sm font-semibold text-slate-100 border-b border-slate-800 pb-1.5">Health</h3>
        <CitizenHealthTab citizen={citizen} currentDay={currentDay} />
      </section>

      <section ref={needsRef} className="space-y-3 scroll-mt-4">
        <h3 className="font-display text-sm font-semibold text-slate-100 border-b border-slate-800 pb-1.5">Needs &amp; Survival Ladder</h3>
        <CitizenNeedsTab citizen={citizen} currentDay={currentDay} />
      </section>

      <section ref={emotionsRef} className="space-y-3 scroll-mt-4">
        <h3 className="font-display text-sm font-semibold text-slate-100 border-b border-slate-800 pb-1.5">Emotions</h3>
        <CitizenEmotionsTab citizen={citizen} />
      </section>

      <section ref={traitsRef} className="space-y-3 scroll-mt-4">
        <h3 className="font-display text-sm font-semibold text-slate-100 border-b border-slate-800 pb-1.5">Personality Traits (18)</h3>
        <CitizenTraitsTab citizen={citizen} />
      </section>
    </div>
  );
}
