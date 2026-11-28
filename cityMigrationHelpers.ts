// cityMigrationHelpers.ts — Backfill helpers for employee chat group and NPC-owned house shared appliances

import { assignArchetypeProfile } from './chatArchetypes';
import { ensureHouseSharedAppliances } from './sharedAppliancesEngine';
import type { CityState } from './types';

export function backfillEmployeeGroup(
  group: CityState['chatGroups']['vijindustries'],
  citizens: CityState['citizens'],
  companies: CityState['companies'],
  totalDays: number
): void {
  const employees = citizens.filter((citizen) => citizen.alive && citizen.employerId === 'vijindustries' && citizen.roleLevel !== 'Unemployed');
  group.memberIds = employees.map((citizen) => citizen.id);
  group.membersEverJoined = [...group.memberIds];
  group.archetypeProfiles = Object.fromEntries(employees.map((citizen) => [citizen.id, assignArchetypeProfile(citizen)]));
  group.lastKnownCeoId = companies.find((company) => company.id === 'vijindustries')?.ceoId ?? null;
  group.spamUncleId = employees.find((citizen) => citizen.age >= 45 && citizen.traits.discipline > 55 && citizen.traits.ambition < 60)?.id ?? null;
  group.seedMessagesEmitted = totalDays > 4;
}

export function backfillOwnedHousesSharedAppliances(citizens: CityState['citizens'], houses: CityState['housing']['houses']): void {
  const byId = new Map(citizens.map((c) => [c.id, c]));
  for (const h of houses) {
    if (h.ownerId !== 'gov') {
      const occ = h.occupantIds.map((id) => byId.get(id)!).filter(Boolean);
      ensureHouseSharedAppliances(h, occ, byId.get(h.ownerId));
    }
  }
}
