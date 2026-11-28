// CitizensView.tsx — Citizen directory with multi-category filters, quick presets, 9-field sorting, and mobile paging

import { ArrowDown, ArrowUp, ChevronLeft, ChevronRight, Search, SlidersHorizontal, X } from 'lucide-react';
import { useMemo, useState } from 'react';
import { CitizenCard } from './CitizenCard';
import { buildActiveFilterChips, clearCitizenFilters, SORT_FIELDS, toggleInList } from './citizenFilterChips';
import { CitizenFilterPanel } from './CitizenFilterPanel';
import { type CitizenFilterState, type CitizenSortField, filterAndSortCitizens } from './citizenFilters';
import { TIER_ORDER } from './constants';
import { MassInventoryPanel } from './MassInventoryPanel';
import type { CityState, RoleLevel, TierId } from './types';

interface CitizensViewProps {
  city: CityState;
  isPhone?: boolean;
  filters: CitizenFilterState;
  onChangeFilters: (next: CitizenFilterState) => void;
  onUpdateCity: (next: CityState) => void;
  onSelectCitizen: (citizenId: string) => void;
}

const ROLE_OPTIONS: RoleLevel[] = ['CEO', 'Executive', 'Manager', 'Team Lead', 'Staff', 'Entry', 'Unemployed', 'Retired'];
const MOBILE_PAGE_SIZE = 12;

export function CitizensView({ city, isPhone = false, filters, onChangeFilters, onUpdateCity, onSelectCitizen }: CitizensViewProps) {
  const [showFilters, setShowFilters] = useState(false);
  const [showMass, setShowMass] = useState(false);
  const [page, setPage] = useState(1);

  const updateFilters = (next: CitizenFilterState) => {
    onChangeFilters(next);
    setPage(1);
  };

  const livingCount = useMemo(() => city.citizens.filter((c) => c.alive).length, [city.citizens]);
  const deceasedCount = city.citizens.length - livingCount;
  const totalInMode = filters.viewMode === 'living' ? livingCount : deceasedCount;

  const filtered = useMemo(() => filterAndSortCitizens(city, filters), [city, filters]);
  const chips = useMemo(() => buildActiveFilterChips(filters, city.companies), [filters, city.companies]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / MOBILE_PAGE_SIZE));
  const clampedPage = Math.min(page, totalPages);
  const visible = isPhone ? filtered.slice((clampedPage - 1) * MOBILE_PAGE_SIZE, clampedPage * MOBILE_PAGE_SIZE) : filtered;
  const quickBtnCls = (on: boolean) => `min-h-[44px] sm:min-h-0 px-2.5 py-1 text-xs rounded border cursor-pointer transition-colors ${on ? 'bg-amber-500/20 border-amber-400/60 text-amber-200 font-medium' : 'bg-[#090d16] border-slate-800 text-slate-300 hover:border-slate-700'}`;

  return (
    <div className="space-y-4">
      <div className="bg-[#111827] border border-slate-800/90 rounded-lg p-3.5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex flex-wrap items-center gap-2 flex-1 min-w-0">
            <div className="flex items-center gap-1 p-0.5 bg-[#090d16] border border-slate-800 rounded-md shrink-0">
              <button type="button" onClick={() => updateFilters({ ...filters, viewMode: 'living' })} className={`min-h-[44px] sm:min-h-0 px-2.5 py-1 text-xs rounded cursor-pointer ${filters.viewMode === 'living' ? 'bg-slate-800 text-slate-100 font-medium' : 'text-slate-400 hover:text-slate-100'}`}>
                Living ({livingCount})
              </button>
              <button type="button" onClick={() => updateFilters({ ...filters, viewMode: 'memory' })} className={`min-h-[44px] sm:min-h-0 px-2.5 py-1 text-xs rounded cursor-pointer ${filters.viewMode === 'memory' ? 'bg-slate-800 text-rose-300 font-medium' : 'text-slate-400 hover:text-slate-100'}`}>
                In Memory ({deceasedCount})
              </button>
            </div>
            <div className="relative flex-1 min-w-[160px] max-w-xs">
              <Search className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" aria-hidden="true" />
              <input type="text" value={filters.query} onChange={(e) => updateFilters({ ...filters, query: e.target.value })} placeholder="Search citizens..." className="w-full min-h-[44px] sm:min-h-0 bg-[#090d16] border border-slate-800 rounded-md pl-9 pr-3 py-1.5 text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-amber-500/60" />
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select aria-label="Filter by tier" value={filters.tiers.length === 1 ? filters.tiers[0] : filters.tiers.length > 1 ? '__MULTI__' : 'ALL'} onChange={(e) => updateFilters({ ...filters, tiers: e.target.value === 'ALL' ? [] : [e.target.value as TierId] })} className="min-h-[44px] sm:min-h-0 bg-[#090d16] border border-slate-800 rounded-md px-2.5 py-1.5 text-xs text-slate-200">
              <option value="ALL">All Tiers</option>
              {filters.tiers.length > 1 && <option value="__MULTI__" disabled>{filters.tiers.length} Tiers</option>}
              {TIER_ORDER.map((t) => <option key={t} value={t}>{t}</option>)}
            </select>
            <select aria-label="Filter by role" value={filters.roles.length === 1 ? filters.roles[0] : filters.roles.length > 1 ? '__MULTI__' : 'ALL'} onChange={(e) => updateFilters({ ...filters, roles: e.target.value === 'ALL' ? [] : [e.target.value as RoleLevel] })} className="min-h-[44px] sm:min-h-0 bg-[#090d16] border border-slate-800 rounded-md px-2.5 py-1.5 text-xs text-slate-200">
              <option value="ALL">All Roles</option>
              {filters.roles.length > 1 && <option value="__MULTI__" disabled>{filters.roles.length} Roles</option>}
              {ROLE_OPTIONS.map((r) => <option key={r} value={r}>{r}</option>)}
            </select>
            <div className="flex items-center gap-1">
              <select aria-label="Sort citizens by" value={filters.sortBy} onChange={(e) => updateFilters({ ...filters, sortBy: e.target.value as CitizenSortField })} className="min-h-[44px] sm:min-h-0 bg-[#090d16] border border-slate-800 rounded-md px-2.5 py-1.5 text-xs text-slate-200">
                {SORT_FIELDS.map((s) => <option key={s.id} value={s.id}>Sort: {s.label}</option>)}
              </select>
              <button type="button" aria-label={`Sort ${filters.sortDir === 'asc' ? 'ascending' : 'descending'}`} onClick={() => updateFilters({ ...filters, sortDir: filters.sortDir === 'asc' ? 'desc' : 'asc' })} className="min-h-[44px] min-w-[44px] sm:min-h-0 sm:min-w-0 inline-flex items-center justify-center gap-1 px-2.5 py-1.5 bg-[#090d16] border border-slate-800 rounded-md text-xs text-amber-300 hover:border-amber-500/50 cursor-pointer">
                {filters.sortDir === 'asc' ? <ArrowUp className="w-3.5 h-3.5" aria-hidden="true" /> : <ArrowDown className="w-3.5 h-3.5" aria-hidden="true" />}
                <span>{filters.sortDir === 'asc' ? 'Asc' : 'Desc'}</span>
              </button>
            </div>
            <button type="button" onClick={() => setShowFilters((v) => !v)} className={`min-h-[44px] sm:min-h-0 inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs rounded border cursor-pointer ${showFilters || chips.length > 0 ? 'bg-amber-500/15 border-amber-400/60 text-amber-200 font-medium' : 'bg-[#090d16] border-slate-800 text-slate-200 hover:border-slate-700'}`}>
              <SlidersHorizontal className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Filters{chips.length > 0 ? ` (${chips.length})` : ''}</span>
            </button>
            <button type="button" onClick={() => setShowMass((v) => !v)} className={`min-h-[44px] sm:min-h-0 px-2.5 py-1.5 text-xs rounded border cursor-pointer ${showMass ? 'bg-amber-500 text-slate-950 border-amber-400 font-semibold' : 'bg-[#090d16] border-amber-500/40 text-amber-300 hover:bg-amber-500/10'}`}>
              Mass Actions
            </button>
          </div>
        </div>

        {filters.viewMode === 'living' && (
          <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-slate-800/70">
            <span className="text-[11px] text-slate-500 mr-1">Quick:</span>
            <button type="button" onClick={() => updateFilters({ ...filters, needsHelpOnly: !filters.needsHelpOnly })} className={quickBtnCls(filters.needsHelpOnly)}>Needs help</button>
            <button type="button" onClick={() => updateFilters({ ...filters, inDebtOnly: !filters.inDebtOnly })} className={quickBtnCls(filters.inDebtOnly)}>In debt</button>
            <button type="button" onClick={() => updateFilters({ ...filters, homeOwnerships: toggleInList(filters.homeOwnerships, 'homeless') })} className={quickBtnCls(filters.homeOwnerships.includes('homeless'))}>Homeless</button>
            <button type="button" onClick={() => updateFilters({ ...filters, workStatuses: toggleInList(filters.workStatuses, 'unemployed') })} className={quickBtnCls(filters.workStatuses.includes('unemployed'))}>Unemployed</button>
            <button type="button" onClick={() => updateFilters({ ...filters, expectingOnly: !filters.expectingOnly })} className={quickBtnCls(filters.expectingOnly)}>Expecting</button>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-2 text-xs pt-1">
          <span className="font-mono text-slate-400 tabular-nums">Showing {filtered.length} of {totalInMode} {filters.viewMode === 'living' ? 'living citizens' : 'in memory'}</span>
          {chips.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5">
              {chips.map((ch) => (
                <button key={ch.id} type="button" onClick={() => updateFilters(ch.onRemove(filters))} className="min-h-[36px] sm:min-h-0 inline-flex items-center gap-1 px-2 py-0.5 rounded bg-slate-800 border border-slate-700 text-[11px] text-slate-200 hover:border-rose-400/60 cursor-pointer">
                  <span>{ch.label}</span><X className="w-3 h-3 text-slate-400" aria-hidden="true" />
                </button>
              ))}
              <button type="button" onClick={() => updateFilters(clearCitizenFilters(filters))} className="min-h-[36px] sm:min-h-0 px-2 py-0.5 text-[11px] text-amber-300 hover:underline cursor-pointer">Clear all</button>
            </div>
          )}
        </div>
      </div>

      {showFilters && <CitizenFilterPanel filters={filters} companies={city.companies} activeCount={chips.length} isPhone={isPhone} onChange={updateFilters} onClose={() => setShowFilters(false)} />}
      {showMass && <MassInventoryPanel city={city} onUpdateCity={onUpdateCity} />}

      {visible.length === 0 ? (
        <div className="bg-[#111827] border border-slate-800 rounded-lg py-16 text-center text-sm text-slate-400">
          {filters.viewMode === 'memory' && deceasedCount === 0 ? 'No deceased citizens recorded in Vij.' : 'No citizens match the active search or filters.'}
        </div>
      ) : (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3.5">
            {visible.map((c) => <CitizenCard key={c.id} citizen={c} onSelect={onSelectCitizen} />)}
          </div>
          {isPhone && totalPages > 1 && (
            <div className="flex items-center justify-between pt-1 text-xs">
              <button type="button" disabled={clampedPage <= 1} onClick={() => setPage((p) => Math.max(1, p - 1))} className="inline-flex min-h-[44px] items-center gap-1 rounded-md border border-slate-800 bg-[#111827] px-3 text-slate-200 disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed">
                <ChevronLeft className="size-4" aria-hidden="true" /><span>Previous</span>
              </button>
              <span className="font-mono text-slate-400 tabular-nums">Page {clampedPage} / {totalPages}</span>
              <button type="button" disabled={clampedPage >= totalPages} onClick={() => setPage((p) => Math.min(totalPages, p + 1))} className="inline-flex min-h-[44px] items-center gap-1 rounded-md border border-slate-800 bg-[#111827] px-3 text-slate-200 disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed">
                <span>Next</span><ChevronRight className="size-4" aria-hidden="true" />
              </button>
            </div>
          )}
        </>
      )}
    </div>
  );
}
