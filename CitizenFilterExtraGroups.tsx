// CitizenFilterExtraGroups.tsx — Wellbeing, Home, Family, and Cause of Death filter sections

import { toggleInList } from './citizenFilterChips';
import { FilterSection, MultiToggleChips, RangePair, ToggleSwitchBtn } from './CitizenFilterControls';
import type { CitizenFilterState, FamilyStatusFilter, HomeOwnershipFilter } from './citizenFilters';
import type { SurvivalState } from './citizenRealTypes';
import { DEATH_CAUSE_LABELS } from './formatters';
import { DISTRICT_ORDER, DISTRICTS, HOUSE_SPECS } from './housingCatalog';
import type { DistrictId } from './housingTypes';
import type { DeathCause, HomeType } from './types';

interface CitizenFilterExtraGroupsProps {
  filters: CitizenFilterState;
  onChange: (next: CitizenFilterState) => void;
}

const SURVIVAL_STATES: { id: SurvivalState; label: string }[] = (
  ['Thriving', 'Stable', 'Struggling', 'Critical', 'Desperate'] as SurvivalState[]
).map((id) => ({ id, label: id }));

const HOME_OWNERSHIP: { id: HomeOwnershipFilter; label: string }[] = [
  { id: 'homeless', label: 'Homeless' },
  { id: 'tenant', label: 'Tenant' },
  { id: 'owner', label: 'Owner' },
];

const DISTRICT_OPTS: { id: DistrictId; label: string }[] = DISTRICT_ORDER.map((id) => ({ id, label: DISTRICTS[id].label }));
const HOUSE_TYPE_OPTS: { id: HomeType; label: string }[] = (Object.keys(HOUSE_SPECS) as HomeType[]).map((id) => ({ id, label: HOUSE_SPECS[id].label }));
const FAMILY_STATUSES: { id: FamilyStatusFilter; label: string }[] = [
  { id: 'single', label: 'Single' },
  { id: 'dating', label: 'Dating' },
  { id: 'married', label: 'Married' },
  { id: 'widowed', label: 'Widowed' },
];
const DEATH_CAUSES: { id: DeathCause; label: string }[] = (
  ['starvation', 'dehydration', 'illness', 'old_age'] as DeathCause[]
).map((id) => ({ id, label: DEATH_CAUSE_LABELS[id] }));

export function CitizenFilterExtraGroups({ filters, onChange }: CitizenFilterExtraGroupsProps) {
  const living = filters.viewMode === 'living';

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
      {living && (
        <FilterSection title="Wellbeing">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <RangePair label="Mood" value={filters.mood} onChange={(mood) => onChange({ ...filters, mood })} />
            <RangePair label="Stress" value={filters.stress} onChange={(stress) => onChange({ ...filters, stress })} />
            <RangePair label="Health" value={filters.health} onChange={(health) => onChange({ ...filters, health })} />
          </div>
          <div className="flex flex-wrap gap-1.5">
            <ToggleSwitchBtn label="Hungry (<30)" active={filters.hungryOnly} onClick={() => onChange({ ...filters, hungryOnly: !filters.hungryOnly })} />
            <ToggleSwitchBtn label="Thirsty (<30)" active={filters.thirstyOnly} onClick={() => onChange({ ...filters, thirstyOnly: !filters.thirstyOnly })} />
          </div>
          <MultiToggleChips label="Survival State" options={SURVIVAL_STATES} selected={filters.survivalStates} onToggle={(id) => onChange({ ...filters, survivalStates: toggleInList(filters.survivalStates, id) })} />
        </FilterSection>
      )}

      {living && (
        <FilterSection title="Home">
          <MultiToggleChips label="Status" options={HOME_OWNERSHIP} selected={filters.homeOwnerships} onToggle={(id) => onChange({ ...filters, homeOwnerships: toggleInList(filters.homeOwnerships, id) })} />
          <MultiToggleChips label="District" options={DISTRICT_OPTS} selected={filters.districts} onToggle={(id) => onChange({ ...filters, districts: toggleInList(filters.districts, id) })} />
          <MultiToggleChips label="House Type" options={HOUSE_TYPE_OPTS} selected={filters.houseTypes} onToggle={(id) => onChange({ ...filters, houseTypes: toggleInList(filters.houseTypes, id) })} />
        </FilterSection>
      )}

      <FilterSection title="Family">
        <MultiToggleChips label="Relationship" options={FAMILY_STATUSES} selected={filters.familyStatuses} onToggle={(id) => onChange({ ...filters, familyStatuses: toggleInList(filters.familyStatuses, id) })} />
        <div className="flex flex-wrap gap-1.5 pt-1">
          {living && (
            <ToggleSwitchBtn label="Expecting" active={filters.expectingOnly} onClick={() => onChange({ ...filters, expectingOnly: !filters.expectingOnly })} />
          )}
          <ToggleSwitchBtn label="Has Children" active={filters.hasChildrenOnly} onClick={() => onChange({ ...filters, hasChildrenOnly: !filters.hasChildrenOnly })} />
        </div>
      </FilterSection>

      {!living && (
        <FilterSection title="Cause of Death (In Memory)">
          <MultiToggleChips label="Cause" options={DEATH_CAUSES} selected={filters.deathCauses} onToggle={(id) => onChange({ ...filters, deathCauses: toggleInList(filters.deathCauses, id) })} />
        </FilterSection>
      )}
    </div>
  );
}
