// citizenFilterChips.ts — Active filter chip generation, removable handlers, clear-all, and option metadata

import type { CitizenFilterState, CitizenSortField, RangeFilter } from './citizenFilters';
import { DEFAULT_CITIZEN_FILTERS } from './citizenFilters';
import { DEATH_CAUSE_LABELS, EDUCATION_LABELS, HOME_LABELS } from './formatters';
import { DISTRICTS } from './housingCatalog';
import type { Company } from './companyTypes';

export interface ActiveFilterChip {
  id: string;
  label: string;
  onRemove: (f: CitizenFilterState) => CitizenFilterState;
}

export const SORT_FIELDS: { id: CitizenSortField; label: string }[] = [
  { id: 'status', label: 'Status' }, { id: 'name', label: 'Name' }, { id: 'age', label: 'Age' },
  { id: 'salary', label: 'Salary' }, { id: 'savings', label: 'Savings' }, { id: 'debt', label: 'Debt' },
  { id: 'mood', label: 'Mood' }, { id: 'stress', label: 'Stress' }, { id: 'health', label: 'Health' },
];

export function toggleInList<T>(list: T[], item: T): T[] {
  return list.includes(item) ? list.filter((x) => x !== item) : [...list, item];
}

export function clearCitizenFilters(current: CitizenFilterState): CitizenFilterState {
  return { ...DEFAULT_CITIZEN_FILTERS, viewMode: current.viewMode, sortBy: current.sortBy, sortDir: current.sortDir };
}

const rangeText = (label: string, r: RangeFilter) =>
  r.min.trim() && r.max.trim() ? `${label}: ${r.min.trim()}–${r.max.trim()}` : r.min.trim() ? `${label} >= ${r.min.trim()}` : `${label} <= ${r.max.trim()}`;

export function buildActiveFilterChips(f: CitizenFilterState, companies: Company[]): ActiveFilterChip[] {
  const chips: ActiveFilterChip[] = [];
  const cMap = new Map(companies.map((c) => [c.id, c.name]));
  const pushArr = <T extends string>(key: string, items: T[], fmt: (v: T) => string, upd: (next: T[], s: CitizenFilterState) => CitizenFilterState) =>
    items.forEach((v) => chips.push({ id: `${key}_${v}`, label: fmt(v), onRemove: (s) => upd(items.filter((x) => x !== v), s) }));
  const pushRange = (key: string, label: string, r: RangeFilter, upd: (s: CitizenFilterState) => CitizenFilterState) => {
    if (r.min.trim() || r.max.trim()) chips.push({ id: key, label: rangeText(label, r), onRemove: upd });
  };
  const pushBool = (key: string, on: boolean, label: string, upd: (s: CitizenFilterState) => CitizenFilterState) => {
    if (on) chips.push({ id: key, label, onRemove: upd });
  };

  if (f.query.trim()) chips.push({ id: 'q', label: `"${f.query.trim()}"`, onRemove: (s) => ({ ...s, query: '' }) });
  pushArr('tier', f.tiers, (v) => v, (tiers, s) => ({ ...s, tiers }));
  pushArr('role', f.roles, (v) => v, (roles, s) => ({ ...s, roles }));
  pushRange('age', 'Age', f.age, (s) => ({ ...s, age: { min: '', max: '' } }));
  pushArr('gen', f.genders, (v) => v, (genders, s) => ({ ...s, genders }));
  pushArr('edu', f.educations, (v) => EDUCATION_LABELS[v], (educations, s) => ({ ...s, educations }));
  pushRange('skl', 'Skill', f.skill, (s) => ({ ...s, skill: { min: '', max: '' } }));
  pushRange('exp', 'Exp', f.experience, (s) => ({ ...s, experience: { min: '', max: '' } }));
  pushArr('fam', f.familyStatuses, (v) => `Family: ${v}`, (familyStatuses, s) => ({ ...s, familyStatuses }));
  pushBool('kids', f.hasChildrenOnly, 'Has children', (s) => ({ ...s, hasChildrenOnly: false }));

  if (f.viewMode === 'memory') {
    pushArr('death', f.deathCauses, (v) => `Cause: ${DEATH_CAUSE_LABELS[v]}`, (deathCauses, s) => ({ ...s, deathCauses }));
    return chips;
  }

  pushBool('help', f.needsHelpOnly, 'Needs help', (s) => ({ ...s, needsHelpOnly: false }));
  pushArr('co', f.companies, (v) => cMap.get(v) ?? v, (companies, s) => ({ ...s, companies }));
  pushArr('ws', f.workStatuses, (v) => v[0].toUpperCase() + v.slice(1), (workStatuses, s) => ({ ...s, workStatuses }));
  pushBool('jh', f.jobHuntingOnly, 'Job hunting', (s) => ({ ...s, jobHuntingOnly: false }));
  pushRange('sal', 'Salary', f.salary, (s) => ({ ...s, salary: { min: '', max: '' } }));
  pushRange('sav', 'Savings', f.savings, (s) => ({ ...s, savings: { min: '', max: '' } }));
  pushBool('debt', f.inDebtOnly, 'In debt', (s) => ({ ...s, inDebtOnly: false }));
  pushBool('ovd', f.rentOverdueOnly, 'Rent overdue', (s) => ({ ...s, rentOverdueOnly: false }));
  pushRange('mood', 'Mood', f.mood, (s) => ({ ...s, mood: { min: '', max: '' } }));
  pushRange('str', 'Stress', f.stress, (s) => ({ ...s, stress: { min: '', max: '' } }));
  pushRange('hlt', 'Health', f.health, (s) => ({ ...s, health: { min: '', max: '' } }));
  pushBool('hng', f.hungryOnly, 'Hungry (<30)', (s) => ({ ...s, hungryOnly: false }));
  pushBool('thr', f.thirstyOnly, 'Thirsty (<30)', (s) => ({ ...s, thirstyOnly: false }));
  pushArr('srv', f.survivalStates, (v) => v, (survivalStates, s) => ({ ...s, survivalStates }));
  pushArr('own', f.homeOwnerships, (v) => v[0].toUpperCase() + v.slice(1), (homeOwnerships, s) => ({ ...s, homeOwnerships }));
  pushArr('dst', f.districts, (v) => DISTRICTS[v].label, (districts, s) => ({ ...s, districts }));
  pushArr('ht', f.houseTypes, (v) => HOME_LABELS[v], (houseTypes, s) => ({ ...s, houseTypes }));
  pushBool('expct', f.expectingOnly, 'Expecting', (s) => ({ ...s, expectingOnly: false }));
  return chips;
}
