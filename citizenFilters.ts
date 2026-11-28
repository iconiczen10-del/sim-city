// citizenFilters.ts — Filter state model, deterministic citizen matching, debt lookup, and 9-field sorting

import { isHouseOwner } from './housingScores';
import type { CompanyId } from './companyTypes';
import type { Citizen, CityState, DeathCause, EducationLevel, Gender, HomeType, RoleLevel, TierId } from './types';
import type { DistrictId } from './housingTypes';
import type { SurvivalState } from './citizenRealTypes';

export type CitizenSortField = 'status' | 'name' | 'age' | 'salary' | 'savings' | 'debt' | 'mood' | 'stress' | 'health';
export type SortDirection = 'asc' | 'desc';
export type WorkStatusFilter = 'employed' | 'unemployed' | 'retired';
export type HomeOwnershipFilter = 'homeless' | 'tenant' | 'owner';
export type FamilyStatusFilter = 'single' | 'dating' | 'married' | 'widowed';
export interface RangeFilter { min: string; max: string }

export interface CitizenFilterState {
  query: string;
  viewMode: 'living' | 'memory';
  sortBy: CitizenSortField;
  sortDir: SortDirection;
  tiers: TierId[];
  roles: RoleLevel[];
  age: RangeFilter;
  genders: Gender[];
  educations: EducationLevel[];
  skill: RangeFilter;
  experience: RangeFilter;
  companies: CompanyId[];
  workStatuses: WorkStatusFilter[];
  jobHuntingOnly: boolean;
  salary: RangeFilter;
  savings: RangeFilter;
  inDebtOnly: boolean;
  rentOverdueOnly: boolean;
  mood: RangeFilter;
  stress: RangeFilter;
  health: RangeFilter;
  hungryOnly: boolean;
  thirstyOnly: boolean;
  survivalStates: SurvivalState[];
  homeOwnerships: HomeOwnershipFilter[];
  districts: DistrictId[];
  houseTypes: HomeType[];
  familyStatuses: FamilyStatusFilter[];
  expectingOnly: boolean;
  hasChildrenOnly: boolean;
  needsHelpOnly: boolean;
  deathCauses: DeathCause[];
}

const EMPTY_RANGE: RangeFilter = { min: '', max: '' };

export const DEFAULT_CITIZEN_FILTERS: CitizenFilterState = {
  query: '', viewMode: 'living', sortBy: 'status', sortDir: 'desc',
  tiers: [], roles: [], age: { ...EMPTY_RANGE }, genders: [], educations: [],
  skill: { ...EMPTY_RANGE }, experience: { ...EMPTY_RANGE }, companies: [], workStatuses: [],
  jobHuntingOnly: false, salary: { ...EMPTY_RANGE }, savings: { ...EMPTY_RANGE }, inDebtOnly: false,
  rentOverdueOnly: false, mood: { ...EMPTY_RANGE }, stress: { ...EMPTY_RANGE }, health: { ...EMPTY_RANGE },
  hungryOnly: false, thirstyOnly: false, survivalStates: [], homeOwnerships: [], districts: [],
  houseTypes: [], familyStatuses: [], expectingOnly: false, hasChildrenOnly: false,
  needsHelpOnly: false, deathCauses: [],
};

const OPEN_LOAN = new Set(['active', 'defaulted', 'restructured']);
const parseBound = (raw: string): number | null => { const t = raw.trim(); if (!t) return null; const n = Number(t); return Number.isFinite(n) ? n : null; };
const inRange = (val: number, r: RangeFilter) => { const lo = parseBound(r.min); const hi = parseBound(r.max); return (lo === null || val >= lo) && (hi === null || val <= hi); };

export function buildBankDebtMap(city: CityState): Map<string, number> {
  const map = new Map<string, number>();
  for (const loan of city.bank?.loans ?? []) {
    if (OPEN_LOAN.has(loan.status) && loan.balance > 0) map.set(loan.borrowerId, (map.get(loan.borrowerId) ?? 0) + loan.balance);
  }
  return map;
}

export const getCitizenDebtAmount = (c: Citizen, bankDebtMap?: Map<string, number>) => Math.max(c.debtProfile?.totalDebt ?? 0, bankDebtMap?.get(c.id) ?? 0);

function getFamilyBucket(c: Citizen): FamilyStatusFilter {
  const st = c.relationship?.stage ?? 'single';
  if (st === 'married' || st === 'widowed') return st;
  return st === 'dating' || st === 'cohabiting' ? 'dating' : 'single';
}

export function filterAndSortCitizens(city: CityState, f: CitizenFilterState): Citizen[] {
  const q = f.query.trim().toLowerCase();
  const livingMode = f.viewMode === 'living';
  const houseById = new Map(city.housing.houses.map((h) => [h.id, h]));
  const debtMap = buildBankDebtMap(city);

  const list = city.citizens.filter((c) => {
    if (livingMode ? !c.alive : c.alive) return false;
    if (q && !c.name.toLowerCase().includes(q)) return false;
    if (f.tiers.length > 0 && !f.tiers.includes(c.tier)) return false;
    const role = c.alive ? c.roleLevel : (c.previousRole ?? c.roleLevel);
    if (f.roles.length > 0 && !f.roles.includes(role)) return false;
    if (!inRange(c.age, f.age) || !inRange(c.skill, f.skill) || !inRange(c.experience, f.experience)) return false;
    if (f.genders.length > 0 && !f.genders.includes(c.gender)) return false;
    if (f.educations.length > 0 && !f.educations.includes(c.education)) return false;
    if (f.familyStatuses.length > 0 && !f.familyStatuses.includes(getFamilyBucket(c))) return false;
    if (f.hasChildrenOnly && (c.childrenIds?.length ?? 0) === 0) return false;

    if (!livingMode) return f.deathCauses.length === 0 || (c.deathCause ? f.deathCauses.includes(c.deathCause) : false);

    if (f.needsHelpOnly && c.survivalState !== 'Critical' && c.survivalState !== 'Desperate' && c.hunger >= 30 && c.thirst >= 30 && c.health >= 45) return false;
    if (f.companies.length > 0 && (!c.employerId || !f.companies.includes(c.employerId))) return false;
    if (f.workStatuses.length > 0) {
      const ws: WorkStatusFilter = c.roleLevel === 'Retired' || c.retired ? 'retired' : c.employerId ? 'employed' : 'unemployed';
      if (!f.workStatuses.includes(ws)) return false;
    }
    if (f.jobHuntingOnly && !c.jobHunting) return false;
    if (!inRange(c.lastGrossPay, f.salary) || !inRange(c.savings, f.savings)) return false;
    if (f.inDebtOnly && getCitizenDebtAmount(c, debtMap) <= 0) return false;
    if (f.rentOverdueOnly && (c.rentArrears ?? 0) <= 0 && (c.rentArrearsMonths ?? 0) <= 0) return false;
    if (!inRange(c.mood, f.mood) || !inRange(c.stress, f.stress) || !inRange(c.health, f.health)) return false;
    if ((f.hungryOnly && c.hunger >= 30) || (f.thirstyOnly && c.thirst >= 30)) return false;
    if (f.survivalStates.length > 0 && !f.survivalStates.includes(c.survivalState)) return false;

    const house = c.homeId ? houseById.get(c.homeId) : undefined;
    if (f.homeOwnerships.length > 0) {
      const isOwner = Boolean((house && isHouseOwner(house, c.id)) || (c.ownedHouseIds?.length ?? 0) > 0);
      const isHomeless = !house;
      const isTenant = house ? !isHouseOwner(house, c.id) : false;
      if (!f.homeOwnerships.some((o) => (o === 'homeless' && isHomeless) || (o === 'owner' && isOwner) || (o === 'tenant' && isTenant))) return false;
    }
    if (f.districts.length > 0 && (!house || !f.districts.includes(house.district))) return false;
    if (f.houseTypes.length > 0 && (!house || !f.houseTypes.includes(house.type))) return false;
    if (f.expectingOnly && !c.pregnancy) return false;
    return true;
  });

  const dir = f.sortDir === 'asc' ? 1 : -1;
  return [...list].sort((a, b) => {
    if (f.sortBy === 'name') return dir * a.name.localeCompare(b.name);
    const av = f.sortBy === 'age' ? a.age : f.sortBy === 'salary' ? a.lastGrossPay : f.sortBy === 'savings' ? a.savings
      : f.sortBy === 'debt' ? getCitizenDebtAmount(a, debtMap) : f.sortBy === 'mood' ? a.mood : f.sortBy === 'stress' ? a.stress
        : f.sortBy === 'health' ? a.health : a.statusScore;
    const bv = f.sortBy === 'age' ? b.age : f.sortBy === 'salary' ? b.lastGrossPay : f.sortBy === 'savings' ? b.savings
      : f.sortBy === 'debt' ? getCitizenDebtAmount(b, debtMap) : f.sortBy === 'mood' ? b.mood : f.sortBy === 'stress' ? b.stress
        : f.sortBy === 'health' ? b.health : b.statusScore;
    return av !== bv ? (av - bv) * dir : a.name.localeCompare(b.name);
  });
}
