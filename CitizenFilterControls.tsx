// CitizenFilterControls.tsx — Reusable accessible filter section, range pair, and multi-toggle chip controls

import type { ReactNode } from 'react';
import type { RangeFilter } from './citizenFilters';

export function FilterSection({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="bg-[#0c1220] border border-slate-800/80 rounded-md p-3 space-y-2.5">
      <div className="font-mono text-[11px] uppercase tracking-wider text-slate-400 font-semibold">{title}</div>
      {children}
    </div>
  );
}

export function RangePair({ label, value, onChange, minPh = 'Min', maxPh = 'Max' }: {
  label: string;
  value: RangeFilter;
  onChange: (next: RangeFilter) => void;
  minPh?: string;
  maxPh?: string;
}) {
  return (
    <div className="space-y-1">
      <div className="text-[11px] text-slate-400">{label}</div>
      <div className="grid grid-cols-2 gap-1.5">
        <input
          type="number"
          inputMode="decimal"
          aria-label={`${label} minimum`}
          value={value.min}
          onChange={(e) => onChange({ ...value, min: e.target.value })}
          placeholder={minPh}
          className="w-full min-h-[44px] sm:min-h-0 bg-[#090d16] border border-slate-800 rounded px-2 py-1 text-xs text-slate-100 placeholder:text-slate-600 focus:outline-none focus:border-amber-500/60"
        />
        <input
          type="number"
          inputMode="decimal"
          aria-label={`${label} maximum`}
          value={value.max}
          onChange={(e) => onChange({ ...value, max: e.target.value })}
          placeholder={maxPh}
          className="w-full min-h-[44px] sm:min-h-0 bg-[#090d16] border border-slate-800 rounded px-2 py-1 text-xs text-slate-100 placeholder:text-slate-600 focus:outline-none focus:border-amber-500/60"
        />
      </div>
    </div>
  );
}

export function MultiToggleChips<T extends string>({ label, options, selected, onToggle }: {
  label: string;
  options: { id: T; label: string }[];
  selected: T[];
  onToggle: (id: T) => void;
}) {
  return (
    <div className="space-y-1">
      <div className="text-[11px] text-slate-400">{label}</div>
      <div className="flex flex-wrap gap-1.5">
        {options.map((opt) => {
          const active = selected.includes(opt.id);
          return (
            <button
              key={opt.id}
              type="button"
              onClick={() => onToggle(opt.id)}
              className={`min-h-[44px] sm:min-h-0 px-2.5 py-1 text-xs rounded border transition-colors cursor-pointer ${
                active ? 'bg-amber-500/20 border-amber-400/60 text-amber-200 font-medium' : 'bg-[#090d16] border-slate-800 text-slate-300 hover:border-slate-700'
              }`}
            >
              {opt.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}

export function ToggleSwitchBtn({ label, active, onClick }: { label: string; active: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`min-h-[44px] sm:min-h-0 px-2.5 py-1 text-xs rounded border transition-colors cursor-pointer ${
        active ? 'bg-amber-500/20 border-amber-400/60 text-amber-200 font-medium' : 'bg-[#090d16] border-slate-800 text-slate-300 hover:border-slate-700'
      }`}
    >
      {label}
    </button>
  );
}
