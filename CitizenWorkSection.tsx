// CitizenWorkSection.tsx — Employment, salary, performance, boss relationship, and promotion status

import { formatDelta } from './formatters';
import type { Citizen, CityState } from './types';

interface CitizenWorkSectionProps {
  citizen: Citizen;
  city: CityState;
  onSelectCitizen?: (id: string) => void;
}

export function CitizenWorkSection({ citizen, city, onSelectCitizen }: CitizenWorkSectionProps) {
  const employer = citizen.employerId ? city.companies.find((c) => c.id === citizen.employerId) : null;
  const boss = citizen.bossId ? city.citizens.find((c) => c.id === citizen.bossId) : null;
  const specialTitle = citizen.gjJobTitle ?? citizen.bankJobTitle;

  const statusText = !citizen.alive
    ? `Former ${citizen.previousRole ?? citizen.roleLevel}`
    : employer
      ? `${employer.name} · ${citizen.roleLevel}${specialTitle && specialTitle !== citizen.roleLevel ? ` (${specialTitle})` : ''}`
      : citizen.roleLevel === 'Retired'
        ? 'Retired'
        : citizen.age < 25 && !citizen.orphanIndependent
          ? `Youth (${citizen.age}y · Job-locked <25)`
          : `Unemployed (${citizen.unemployedDays}d)`;

  return (
    <div className="bg-[#0c1220] border border-slate-800/80 rounded-md p-4 space-y-3 text-xs">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-2">
        <span className="font-semibold text-slate-200">Career &amp; Boss Relationship</span>
        <span className="font-mono text-amber-300">{statusText}</span>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
        <div>
          <div className="text-slate-400">Monthly Salary</div>
          <div className="font-mono tabular-nums font-semibold text-slate-100 mt-0.5">{formatDelta(citizen.lastGrossPay)}</div>
        </div>
        <div>
          <div className="text-slate-400">Tenure</div>
          <div className="font-mono tabular-nums text-slate-100 mt-0.5">{citizen.tenureMonths} mo</div>
        </div>
        <div>
          <div className="text-slate-400">Performance</div>
          <div className="font-mono tabular-nums text-slate-100 mt-0.5">{citizen.performanceScore} / 100</div>
        </div>
        <div>
          <div className="text-slate-400">Direct Boss</div>
          <div className="text-slate-200 truncate mt-0.5">
            {boss && onSelectCitizen ? (
              <button type="button" onClick={() => onSelectCitizen(boss.id)} className="text-amber-300 hover:underline cursor-pointer truncate max-w-full">
                {boss.name}
              </button>
            ) : (
              boss ? boss.name : citizen.roleLevel === 'CEO' ? 'Board' : 'None'
            )}
          </div>
        </div>
        <div>
          <div className="text-slate-400">Boss Relation</div>
          <div className={`font-mono tabular-nums font-semibold mt-0.5 ${citizen.bossRelationship >= 15 ? 'text-emerald-300' : citizen.bossRelationship <= -15 ? 'text-rose-300' : 'text-slate-200'}`}>
            {citizen.bossRelationship > 0 ? `+${citizen.bossRelationship}` : citizen.bossRelationship}
          </div>
        </div>
      </div>

      {citizen.promotionBlockedUntilDay && city.totalDays <= citizen.promotionBlockedUntilDay && (
        <div className="bg-rose-500/10 border border-rose-500/30 rounded px-3 py-1.5 text-[11px] text-rose-200 font-medium">
          Promotion blocked for {citizen.promotionBlockedUntilDay - city.totalDays + 1} more day(s) following public Sharity fallout.
        </div>
      )}
    </div>
  );
}
