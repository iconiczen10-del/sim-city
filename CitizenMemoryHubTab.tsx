// CitizenMemoryHubTab.tsx — Memory container tab with Memories (default), Decisions, Why?, and Records sub-tabs

import { CitizenDecisionsTab } from './CitizenDecisionsTab';
import { CitizenMemoryTab } from './CitizenMemoryTab';
import { CitizenRecordsTab } from './CitizenRecordsTab';
import { CitizenWhyTab } from './CitizenWhyTab';
import { getRecordsIndex } from './recordsStore';
import type { Citizen } from './types';

export type MemorySubTab = 'memories' | 'decisions' | 'why' | 'records';

interface CitizenMemoryHubTabProps {
  citizen: Citizen;
  totalDays: number;
  subTab: MemorySubTab;
  onChangeSubTab: (next: MemorySubTab) => void;
  highlightedDecisionId: string | null;
  onHighlightDecision: (id: string | null) => void;
  onJumpToDecision: (id: string) => void;
  onOpenSharityPost?: (postId: string) => void;
}

export function CitizenMemoryHubTab({
  citizen,
  totalDays,
  subTab,
  onChangeSubTab,
  highlightedDecisionId,
  onHighlightDecision,
  onJumpToDecision,
  onOpenSharityPost,
}: CitizenMemoryHubTabProps) {
  const recordsCount = getRecordsIndex().bySubject[citizen.id] ?? 0;

  const subs: { id: MemorySubTab; label: string; count?: number }[] = [
    { id: 'memories', label: 'Memories', count: citizen.memories.length },
    { id: 'decisions', label: 'Decisions', count: citizen.decisions.length },
    { id: 'why', label: 'Why?', count: citizen.changeExplanations.length },
    { id: 'records', label: 'Records', count: recordsCount },
  ];

  return (
    <div className="space-y-4">
      <div className="overflow-x-auto max-w-full">
        <div className="flex items-center gap-1 p-1 bg-[#090d16] border border-slate-800 rounded-md w-max sm:w-fit sm:flex-wrap">
          {subs.map((s) => (
            <button
              key={s.id}
              type="button"
              onClick={() => onChangeSubTab(s.id)}
              className={`min-h-[44px] sm:min-h-0 px-3 py-1.5 text-xs rounded whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                subTab === s.id ? 'bg-slate-800 text-amber-300 font-semibold' : 'text-slate-400 hover:text-slate-100'
              }`}
            >
              {s.label}{s.count && s.count > 0 ? ` (${s.count})` : ''}
            </button>
          ))}
        </div>
      </div>

      {subTab === 'memories' && (
        <CitizenMemoryTab citizen={citizen} currentTotalDay={totalDays} onJumpToDecision={onJumpToDecision} />
      )}
      {subTab === 'decisions' && (
        <CitizenDecisionsTab
          citizen={citizen}
          highlightedDecisionId={highlightedDecisionId}
          onHighlightDecision={onHighlightDecision}
        />
      )}
      {subTab === 'why' && (
        <CitizenWhyTab
          citizen={citizen}
          highlightedDecisionId={highlightedDecisionId}
          onHighlightDecision={(id) => (id ? onJumpToDecision(id) : onHighlightDecision(null))}
          onOpenSharityPost={onOpenSharityPost}
        />
      )}
      {subTab === 'records' && (
        <CitizenRecordsTab citizen={citizen} totalDays={totalDays} />
      )}
    </div>
  );
}
