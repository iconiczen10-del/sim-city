// HouseSharedAppliancesCard.tsx — Displays shared household appliances inside NPC-owned houses

import { TIER_LABELS } from './electronicsCatalog';
import type { House } from './housingTypes';

export function HouseSharedAppliancesCard({ house }: { house: House }) {
  if (house.ownerId === 'gov' || !house.sharedAppliances?.length) return null;
  return (
    <div className="bg-[#111827] border border-slate-800/90 rounded-lg p-4 space-y-2 text-xs">
      <div className="flex items-center justify-between">
        <h3 className="font-display text-sm font-semibold text-slate-100">Shared House Appliances ({house.sharedAppliances.length})</h3>
        <span className="text-slate-400">Used by all residents · Single household draw</span>
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
        {house.sharedAppliances.map((item) => (
          <div key={item.id} className="bg-[#0c1220] border border-slate-800 rounded px-2.5 py-2 flex items-center justify-between gap-2">
            <span className="text-slate-200 font-medium">{item.name} ({TIER_LABELS[item.tier]})</span>
            <span className={`font-mono ${item.broken ? 'text-rose-400' : 'text-emerald-300'}`}>
              {item.broken ? 'Broken' : `${item.daysLeft}d left`}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}
