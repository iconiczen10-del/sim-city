// electricityStats.ts — Electronics power draw, district demand breakdown, and top power consumers

import type { Company } from './companyTypes';
import type { getSeasonFromMonth } from './electricityCatalog';
import type { ElectricityState } from './electricityTypes';
import { APPLIANCE_CATALOG, isSharedHouseholdAppliance } from './electronicsCatalog';
import type { OwnedAppliance } from './electronicsTypes';
import type { DistrictId, House, HousingState } from './housingTypes';
import type { Citizen } from './types';

function drawForItem(item: OwnedAppliance, season: ReturnType<typeof getSeasonFromMonth>): number {
  const spec = APPLIANCE_CATALOG[item.applianceId];
  if (!spec) return 0;
  if (item.broken) return item.applianceId === 'lamp' ? 0.8 : 0;
  if (item.applianceId === 'fan' && season !== 'Summer' && season !== 'Spring') return 0;
  if (item.applianceId === 'heater' && season !== 'Winter') return 0;
  return spec.baseDailyUnits[item.tier];
}

export function computeElectronicsDraw(occupants: Citizen[], season: ReturnType<typeof getSeasonFromMonth>, house?: House): number {
  let sum = 0;
  const npcOwned = Boolean(house && house.ownerId !== 'gov');
  if (npcOwned && house) {
    for (const item of house.sharedAppliances ?? []) sum += drawForItem(item, season);
  }
  for (const occ of occupants) {
    for (const item of occ.inventory.electronics ?? []) {
      if (npcOwned && isSharedHouseholdAppliance(item.applianceId)) continue;
      sum += drawForItem(item, season);
    }
  }
  return sum;
}

export function getDistrictDailyDemand(housing: HousingState): Record<DistrictId, number> {
  const out: Record<DistrictId, number> = { old_town: 0, mill_quarter: 0, greenfield: 0, riverside: 0, hilltop: 0 };
  for (const h of housing.houses) {
    out[h.district] = Math.round((out[h.district] + (h.electricLedger?.todayUnits ?? 0)) * 10) / 10;
  }
  return out;
}

export function getTopPowerConsumers(
  housing: HousingState,
  companies: Company[],
  electricity: ElectricityState
): { id: string; name: string; kind: 'Home' | 'Company'; units: number }[] {
  const rows: { id: string; name: string; kind: 'Home' | 'Company'; units: number }[] = [
    ...housing.houses.map((h) => ({ id: h.id, name: h.name, kind: 'Home' as const, units: h.electricLedger?.todayUnits ?? 0 })),
    ...companies.map((c) => ({ id: c.id, name: c.name, kind: 'Company' as const, units: electricity.companyLedgers[c.id]?.todayUnits ?? 0 })),
  ];
  return rows.sort((a, b) => b.units - a.units).slice(0, 10);
}
