// CitizenFilterPanel.tsx — Collapsible PC panel & scrollable mobile drawer containing all citizen filter groups

import { X } from 'lucide-react';
import { clearCitizenFilters, toggleInList } from './citizenFilterChips';
import { FilterSection, MultiToggleChips } from './CitizenFilterControls';
import { CitizenFilterExtraGroups } from './CitizenFilterExtraGroups';
import { CitizenFilterGroups } from './CitizenFilterGroups';
import type { CitizenFilterState } from './citizenFilters';
import { TIER_ORDER } from './constants';
import type { Company } from './companyTypes';
import type { RoleLevel, TierId } from './types';

interface CitizenFilterPanelProps {
  filters: CitizenFilterState;
  companies: Company[];
  activeCount: number;
  isPhone: boolean;
  onChange: (next: CitizenFilterState) => void;
  onClose: () => void;
}

const TIER_OPTS: { id: TierId; label: string }[] = TIER_ORDER.map((id) => ({ id, label: id }));
const ROLE_OPTS: { id: RoleLevel; label: string }[] = (
  ['CEO', 'Executive', 'Manager', 'Team Lead', 'Staff', 'Entry', 'Unemployed', 'Retired'] as RoleLevel[]
).map((id) => ({ id, label: id }));

export function CitizenFilterPanel({ filters, companies, activeCount, isPhone, onChange, onClose }: CitizenFilterPanelProps) {
  const body = (
    <div className="space-y-3">
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        <FilterSection title="Tier & Role">
          <MultiToggleChips label="Tier" options={TIER_OPTS} selected={filters.tiers} onToggle={(id) => onChange({ ...filters, tiers: toggleInList(filters.tiers, id) })} />
          <MultiToggleChips label="Role" options={ROLE_OPTS} selected={filters.roles} onToggle={(id) => onChange({ ...filters, roles: toggleInList(filters.roles, id) })} />
        </FilterSection>
      </div>
      <CitizenFilterGroups filters={filters} companies={companies} onChange={onChange} />
      <CitizenFilterExtraGroups filters={filters} onChange={onChange} />
    </div>
  );

  if (isPhone) {
    return (
      <div className="fixed inset-0 z-40 bg-black/75 flex items-end justify-center p-2" role="dialog" aria-modal="true" aria-label="Citizen filters" onClick={onClose}>
        <div className="w-full max-h-[82vh] flex flex-col bg-[#111827] border border-slate-700 rounded-lg overflow-hidden" onClick={(e) => e.stopPropagation()}>
          <div className="flex items-center justify-between gap-2 px-4 py-2.5 border-b border-slate-800 shrink-0">
            <span className="font-display text-sm font-semibold text-slate-100">Filters {activeCount > 0 ? `(${activeCount})` : ''}</span>
            <div className="flex items-center gap-2">
              {activeCount > 0 && (
                <button type="button" onClick={() => onChange(clearCitizenFilters(filters))} className="min-h-[44px] px-2.5 text-xs text-amber-300 hover:underline cursor-pointer">
                  Clear all
                </button>
              )}
              <button type="button" onClick={onClose} aria-label="Close filters" className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded bg-slate-800 text-slate-100 cursor-pointer">
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
          </div>
          <div className="flex-1 overflow-y-auto p-3">{body}</div>
          <div className="p-3 border-t border-slate-800 shrink-0">
            <button type="button" onClick={onClose} className="w-full min-h-[44px] rounded bg-amber-500 text-slate-950 text-xs font-semibold cursor-pointer">
              Apply Filters
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="bg-[#111827] border border-slate-800/90 rounded-lg p-3.5 space-y-3">
      <div className="flex items-center justify-between border-b border-slate-800 pb-2">
        <span className="font-display text-xs font-semibold text-slate-200 uppercase tracking-wider">Detailed Filters</span>
        <div className="flex items-center gap-3 text-xs">
          {activeCount > 0 && (
            <button type="button" onClick={() => onChange(clearCitizenFilters(filters))} className="text-amber-300 hover:underline cursor-pointer">
              Clear all
            </button>
          )}
          <button type="button" onClick={onClose} className="text-slate-400 hover:text-slate-100 cursor-pointer">
            Collapse
          </button>
        </div>
      </div>
      {body}
    </div>
  );
}
