// CitizenHousingHistory.tsx — Housing move history and eviction records lists for CitizenHousingTab

import { DISTRICTS, HOUSE_SPECS } from './housingCatalog';
import type { CitizenHousingEntry, EvictionRecord } from './housingTypes';

interface CitizenHousingHistoryProps {
  history: CitizenHousingEntry[];
  evictions: EvictionRecord[];
}

export function CitizenHousingHistory({ history, evictions }: CitizenHousingHistoryProps) {
  return (
    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
      <section className="bg-[#0c1220] border border-slate-800/80 rounded-md p-4 space-y-2">
        <h3 className="font-display text-sm font-semibold text-slate-100">Housing History ({history.length})</h3>
        {history.length === 0 ? (
          <div className="text-slate-500">No housing moves recorded yet.</div>
        ) : (
          <div className="divide-y divide-slate-800/70 max-h-56 overflow-y-auto">
            {history.map((e, i) => (
              <div key={`${e.houseId}_${i}`} className="py-2 space-y-0.5">
                <div className="flex items-center justify-between text-slate-200 font-medium">
                  <span>{e.houseName} ({e.ownership})</span>
                  <span className="font-mono tabular-nums text-[11px] text-slate-400">
                    {e.startDate}{e.endDate ? ` → ${e.endDate}` : ' → Present'}
                  </span>
                </div>
                <div className="text-slate-400">
                  {HOUSE_SPECS[e.type].label} · {DISTRICTS[e.district].label}{e.reason ? ` · ${e.reason}` : ''}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      <section className="bg-[#0c1220] border border-slate-800/80 rounded-md p-4 space-y-2">
        <h3 className="font-display text-sm font-semibold text-slate-100">Eviction Record ({evictions.length})</h3>
        {evictions.length === 0 ? (
          <div className="text-slate-500">Clean rental history — 0 evictions on record.</div>
        ) : (
          <div className="divide-y divide-slate-800/70 max-h-56 overflow-y-auto">
            {evictions.map((ev, i) => (
              <div key={`${ev.houseId}_${i}`} className="py-2 space-y-0.5">
                <div className="flex items-center justify-between text-rose-300 font-medium">
                  <span>{ev.houseName}</span>
                  <span className="font-mono tabular-nums text-[11px] text-slate-400">{ev.dateLabel}</span>
                </div>
                <div className="text-slate-400">{ev.reason} (-20 future application score)</div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
