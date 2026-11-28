// CitizenFilterGroups.tsx — Person, Work, and Money filter sections for CitizenFilterPanel

import { toggleInList } from './citizenFilterChips';
import { FilterSection, MultiToggleChips, RangePair, ToggleSwitchBtn } from './CitizenFilterControls';
import type { CitizenFilterState, WorkStatusFilter } from './citizenFilters';
import { EDUCATION_LABELS } from './formatters';
import type { Company } from './companyTypes';
import type { EducationLevel, Gender } from './types';

interface CitizenFilterGroupsProps {
  filters: CitizenFilterState;
  companies: Company[];
  onChange: (next: CitizenFilterState) => void;
}

const GENDERS: { id: Gender; label: string }[] = [
  { id: 'Female', label: 'Female' },
  { id: 'Male', label: 'Male' },
  { id: 'Non-Binary', label: 'Non-Binary' },
];

const EDUCATIONS: { id: EducationLevel; label: string }[] = (
  ['none', 'school', 'diploma', 'degree', 'masters', 'professional'] as EducationLevel[]
).map((id) => ({ id, label: EDUCATION_LABELS[id] }));

const WORK_STATUSES: { id: WorkStatusFilter; label: string }[] = [
  { id: 'employed', label: 'Employed' },
  { id: 'unemployed', label: 'Unemployed' },
  { id: 'retired', label: 'Retired' },
];

export function CitizenFilterGroups({ filters, companies, onChange }: CitizenFilterGroupsProps) {
  const living = filters.viewMode === 'living';
  const companyOpts = companies.map((c) => ({ id: c.id, label: c.name }));

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
      <FilterSection title="Person">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
          <RangePair label="Age" value={filters.age} onChange={(age) => onChange({ ...filters, age })} />
          <RangePair label="Skill" value={filters.skill} onChange={(skill) => onChange({ ...filters, skill })} />
          <RangePair label="Experience (yrs)" value={filters.experience} onChange={(experience) => onChange({ ...filters, experience })} />
        </div>
        <MultiToggleChips label="Gender" options={GENDERS} selected={filters.genders} onToggle={(id) => onChange({ ...filters, genders: toggleInList(filters.genders, id) })} />
        <MultiToggleChips label="Education" options={EDUCATIONS} selected={filters.educations} onToggle={(id) => onChange({ ...filters, educations: toggleInList(filters.educations, id) })} />
      </FilterSection>

      {living && (
        <FilterSection title="Work">
          <MultiToggleChips label="Company" options={companyOpts} selected={filters.companies} onToggle={(id) => onChange({ ...filters, companies: toggleInList(filters.companies, id) })} />
          <MultiToggleChips label="Employment Status" options={WORK_STATUSES} selected={filters.workStatuses} onToggle={(id) => onChange({ ...filters, workStatuses: toggleInList(filters.workStatuses, id) })} />
          <div className="flex flex-wrap items-end justify-between gap-2">
            <div className="flex-1 min-w-[140px]">
              <RangePair label="Salary (∆)" value={filters.salary} onChange={(salary) => onChange({ ...filters, salary })} />
            </div>
            <ToggleSwitchBtn label="Job Hunting" active={filters.jobHuntingOnly} onClick={() => onChange({ ...filters, jobHuntingOnly: !filters.jobHuntingOnly })} />
          </div>
        </FilterSection>
      )}

      {living && (
        <FilterSection title="Money">
          <RangePair label="Savings (∆)" value={filters.savings} onChange={(savings) => onChange({ ...filters, savings })} />
          <div className="flex flex-wrap gap-1.5 pt-1">
            <ToggleSwitchBtn label="Outstanding Vij Bank Debt" active={filters.inDebtOnly} onClick={() => onChange({ ...filters, inDebtOnly: !filters.inDebtOnly })} />
            <ToggleSwitchBtn label="Rent Overdue" active={filters.rentOverdueOnly} onClick={() => onChange({ ...filters, rentOverdueOnly: !filters.rentOverdueOnly })} />
          </div>
        </FilterSection>
      )}
    </div>
  );
}
