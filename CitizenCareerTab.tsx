// CitizenCareerTab.tsx — Job/Career tab with work section, qualifications, and paged full work history & Sharity work notes

import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useState } from 'react';
import { CitizenWorkSection } from './CitizenWorkSection';
import { EDUCATION_LABELS } from './formatters';
import type { Citizen, CityState } from './types';

interface CitizenCareerTabProps {
  citizen: Citizen;
  city: CityState;
  onSelectCitizen?: (id: string) => void;
  onOpenSharityPost?: (postId: string) => void;
}

const PAGE_SIZE = 8;

function Pager({ page, totalPages, onPage }: { page: number; totalPages: number; onPage: (next: number) => void }) {
  if (totalPages <= 1) return null;
  return (
    <div className="flex items-center justify-between pt-2 border-t border-slate-800/70 text-xs">
      <button type="button" disabled={page <= 1} onClick={() => onPage(Math.max(1, page - 1))} className="inline-flex min-h-[44px] sm:min-h-0 items-center gap-1 px-2.5 py-1 rounded border border-slate-800 bg-[#090d16] text-slate-200 disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed">
        <ChevronLeft className="w-3.5 h-3.5" aria-hidden="true" /><span>Prev</span>
      </button>
      <span className="font-mono tabular-nums text-[11px] text-slate-400">Page {page} / {totalPages}</span>
      <button type="button" disabled={page >= totalPages} onClick={() => onPage(Math.min(totalPages, page + 1))} className="inline-flex min-h-[44px] sm:min-h-0 items-center gap-1 px-2.5 py-1 rounded border border-slate-800 bg-[#090d16] text-slate-200 disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed">
        <span>Next</span><ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
      </button>
    </div>
  );
}

export function CitizenCareerTab({ citizen, city, onSelectCitizen, onOpenSharityPost }: CitizenCareerTabProps) {
  const [workPage, setWorkPage] = useState(1);
  const [notePage, setNotePage] = useState(1);

  const workEntries = citizen.workHistory ?? [];
  const workPages = Math.max(1, Math.ceil(workEntries.length / PAGE_SIZE));
  const clampedWorkPage = Math.min(workPage, workPages);
  const visibleWork = workEntries.slice((clampedWorkPage - 1) * PAGE_SIZE, clampedWorkPage * PAGE_SIZE);

  const noteEntries = citizen.sharityWorkNotes ?? [];
  const notePages = Math.max(1, Math.ceil(noteEntries.length / PAGE_SIZE));
  const clampedNotePage = Math.min(notePage, notePages);
  const visibleNotes = noteEntries.slice((clampedNotePage - 1) * PAGE_SIZE, clampedNotePage * PAGE_SIZE);

  const huntingText = !citizen.alive
    ? 'N/A (Deceased)'
    : citizen.age < 25 && !citizen.orphanIndependent
      ? 'Locked (<25)'
      : citizen.jobHunting
        ? 'Actively hunting'
        : citizen.roleLevel === 'Unemployed'
          ? 'Not hunting'
          : 'Employed / Settled';

  return (
    <div className="space-y-4 text-xs">
      <CitizenWorkSection citizen={citizen} city={city} onSelectCitizen={onSelectCitizen} />

      <div className="bg-[#0c1220] border border-slate-800/80 rounded-md p-4">
        <div className="font-semibold text-slate-200 border-b border-slate-800 pb-2 mb-3">Qualifications &amp; Search Status</div>
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
          <div>
            <div className="text-slate-400">Education</div>
            <div className="text-slate-100 font-medium mt-0.5">{EDUCATION_LABELS[citizen.education]}</div>
          </div>
          <div>
            <div className="text-slate-400">Experience</div>
            <div className="font-mono tabular-nums text-slate-100 mt-0.5">{citizen.experience} yrs</div>
          </div>
          <div>
            <div className="text-slate-400">Skill</div>
            <div className="font-mono tabular-nums text-sky-300 font-semibold mt-0.5">{citizen.skill.toFixed(1)} / 100</div>
          </div>
          <div>
            <div className="text-slate-400">Job Hunting</div>
            <div className={`mt-0.5 font-medium ${citizen.jobHunting ? 'text-amber-300' : 'text-slate-200'}`}>{huntingText}</div>
          </div>
          <div>
            <div className="text-slate-400">Unemployed Days</div>
            <div className={`font-mono tabular-nums mt-0.5 ${citizen.unemployedDays > 0 ? 'text-rose-300 font-semibold' : 'text-slate-200'}`}>{citizen.unemployedDays}d</div>
          </div>
        </div>
      </div>

      <div className="bg-[#0c1220] border border-slate-800/80 rounded-md p-4 space-y-2.5">
        <div className="flex items-center justify-between border-b border-slate-800 pb-2">
          <span className="font-semibold text-slate-200">Work History ({workEntries.length})</span>
          <span className="text-[11px] text-slate-500">Newest first</span>
        </div>
        {workEntries.length === 0 ? (
          <div className="text-slate-500 py-4 text-center">No work history transitions recorded yet.</div>
        ) : (
          <div className="divide-y divide-slate-800/60">
            {visibleWork.map((w, idx) => (
              <div key={`${w.id}_${idx}`} className="py-2 flex flex-wrap items-center justify-between gap-2">
                <div className="min-w-0 flex-1">
                  <span className="font-mono text-[11px] uppercase text-sky-300 mr-2">[{w.kind}]</span>
                  <span className="text-slate-200">{w.note}</span>
                </div>
                <span className="font-mono tabular-nums text-[11px] text-slate-400 shrink-0">{w.dateLabel}</span>
              </div>
            ))}
          </div>
        )}
        <Pager page={clampedWorkPage} totalPages={workPages} onPage={setWorkPage} />
      </div>

      <div className="bg-[#0c1220] border border-slate-800/80 rounded-md p-4 space-y-2.5">
        <div className="flex items-center justify-between border-b border-slate-800 pb-2">
          <span className="font-semibold text-amber-300">Sharity Workplace Impacts ({noteEntries.length})</span>
          <span className="text-[11px] text-slate-500">Newest first</span>
        </div>
        {noteEntries.length === 0 ? (
          <div className="text-slate-500 py-4 text-center">No Sharity workplace impacts recorded yet.</div>
        ) : (
          <div className="divide-y divide-slate-800/60">
            {visibleNotes.map((n) => (
              <div key={n.id} className="py-2 flex flex-wrap items-center justify-between gap-2">
                <span className="text-slate-300 flex-1 min-w-0">{n.summary}</span>
                <div className="flex items-center gap-2 shrink-0">
                  {n.postId && onOpenSharityPost && (
                    <button type="button" onClick={() => onOpenSharityPost(n.postId)} className="text-amber-300 hover:underline cursor-pointer text-[11px]">
                      View post
                    </button>
                  )}
                  <span className="font-mono tabular-nums text-[11px] text-slate-400">{n.dateLabel}</span>
                </div>
              </div>
            ))}
          </div>
        )}
        <Pager page={clampedNotePage} totalPages={notePages} onPage={setNotePage} />
      </div>
    </div>
  );
}
