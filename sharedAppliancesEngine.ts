// sharedAppliancesEngine.ts — Shared household appliances for NPC-owned houses, daily wear, owner purchase, and voluntary splits

import { recordConsequentialDecision } from './citizenDecisionOutcomes';
import { appendLedgerEntry, appendLifeLog } from './citizenLedger';
import { APPLIANCE_CATALOG, createOwnedAppliance, isSharedHouseholdAppliance } from './electronicsCatalog';
import { ensureMartElectronics } from './electronicsMart';
import type { ApplianceId, ApplianceTier, OwnedAppliance } from './electronicsTypes';
import { getSeasonFromMonth } from './electricityCatalog';
import { makeCityEvent, type SimClock } from './eventFactory';
import { formatDelta } from './formatters';
import type { House, HousingState } from './housingTypes';
import { round2 } from './martSetup';
import type { MartState } from './martTypes';
import { recordSimEvent } from './recordsStore';
import { simRand } from './rng';
import { getAffinity } from './sharityAffinity';
import type { SharityState } from './sharityTypes';
import type { Citizen, CityEvent } from './types';

export function ensureHouseSharedAppliances(house: House, occupants: Citizen[], owner?: Citizen): void {
  if (house.ownerId === 'gov') return;
  if (!Array.isArray(house.sharedAppliances)) {
    const map = new Map<ApplianceId, OwnedAppliance>();
    const sources = owner ? [owner, ...occupants] : occupants;
    for (const c of sources) {
      for (const item of c.inventory.electronics ?? []) {
        if (isSharedHouseholdAppliance(item.applianceId) && (!map.has(item.applianceId) || !item.broken)) {
          map.set(item.applianceId, { ...item });
        }
      }
    }
    if (map.size === 0) {
      const tier: ApplianceTier = owner && (owner.tier === 'T1' || owner.tier === 'T2') ? 'premium' : owner?.tier === 'T3' ? 'mid' : 'basic';
      for (const id of ['lamp', 'cooker', 'fridge'] as ApplianceId[]) {
        map.set(id, createOwnedAppliance(`shapp_${house.id}_${id}_0`, id, tier, APPLIANCE_CATALOG[id].prices[tier], 1, '1 Jan, Year 1', 0.75));
      }
    }
    house.sharedAppliances = [...map.values()];
  }
  for (const occ of occupants) {
    if (occ.inventory.electronics) {
      occ.inventory.electronics = occ.inventory.electronics.filter((e) => !isSharedHouseholdAppliance(e.applianceId));
    }
  }
}

export function stepSharedAppliancesDaily(params: {
  housing: HousingState; citizens: Citizen[]; mart: MartState; sharity?: SharityState;
  clock: SimClock; dateLabel: string; events: CityEvent[];
}): void {
  const { housing, citizens, mart, sharity, clock, dateLabel, events } = params;
  const byId = new Map(citizens.map((c) => [c.id, c]));
  const season = getSeasonFromMonth(clock.month);
  ensureMartElectronics(mart);

  for (const h of housing.houses) {
    if (h.condemned || h.ownerId === 'gov') continue;
    const owner = byId.get(h.ownerId);
    const occ = h.occupantIds.map((id) => byId.get(id)).filter((c): c is Citizen => Boolean(c && c.alive));
    ensureHouseSharedAppliances(h, occ, owner);

    for (const item of h.sharedAppliances!) {
      if (item.broken) continue;
      item.daysLeft -= 1;
      if (item.daysLeft <= 0) {
        item.daysLeft = 0; item.broken = true; item.brokenDay = clock.totalDays;
        events.push(makeCityEvent(clock, `shbrk_${h.id}_${item.applianceId}_${clock.totalDays}`, {
          type: 'appliance-broke', citizenId: owner?.id, citizenName: owner?.name,
          title: `${h.name}: Shared ${item.name} Broke`, detail: `Shared ${item.tier} ${item.name} in ${h.name} broke down after ${item.totalLifespanDays} days.`,
        }));
      }
    }

    if (!owner || !owner.alive || h.electricLedger?.powerCut || mart.closedDaysLeft > 0 || mart.closedUntilFunded) continue;
    const wantIds: ApplianceId[] = [
      'lamp', 'cooker', 'fridge',
      ...(season === 'Summer' ? ['fan' as const] : []),
      ...(season === 'Winter' ? ['heater' as const] : []),
      ...(owner.tier === 'T1' || owner.tier === 'T2' || owner.savings > 2000 ? ['washing_machine' as const, 'television' as const] : []),
    ];
    for (const appId of wantIds) {
      const existing = h.sharedAppliances!.find((e) => e.applianceId === appId);
      if (existing && !existing.broken) continue;
      const prefTier: ApplianceTier = owner.traits.thriftiness > 70 || owner.savings < 900 ? 'basic' : (owner.tier === 'T1' || owner.tier === 'T2') ? 'premium' : owner.tier === 'T3' ? 'mid' : 'basic';
      const sku = mart.electronicsStock!.find((s) => s.applianceId === appId && s.tier === prefTier && s.quantity > 0)
        ?? mart.electronicsStock!.find((s) => s.applianceId === appId && s.quantity > 0);
      if (!sku) continue;
      if (!existing && simRand() > (APPLIANCE_CATALOG[appId].essential ? 0.45 : 0.16)) continue;

      const willingPeers = occ.filter((m) => m.id !== owner.id && m.youngAdultPhase !== 'dependent_youth' && ((sharity ? getAffinity(sharity, m.id, owner.id) >= 25 : true) || m.traits.kindness >= 58));
      const potentialSplit = willingPeers.length > 0 ? Math.round(sku.sellPrice / (willingPeers.length + 1)) : 0;
      const contributors = potentialSplit > 0 ? willingPeers.filter((m) => m.savings >= potentialSplit + 90) : [];
      const peerPaid = contributors.length * potentialSplit;
      const ownerNet = sku.sellPrice - peerPaid;
      if (owner.savings < ownerNet + (APPLIANCE_CATALOG[appId].essential ? 70 : 400)) continue;

      sku.quantity -= 1;
      sku.salesHistory[sku.salesHistory.length - 1] += 1;
      owner.savings = Math.round((owner.savings - ownerNet) * 100) / 100;
      for (const m of contributors) {
        m.savings = Math.round((m.savings - potentialSplit) * 100) / 100;
        appendLedgerEntry(m, clock.totalDays, dateLabel, 'expense', 'Shared Appliance', `Split ${APPLIANCE_CATALOG[appId].name} for ${h.name}`, potentialSplit);
      }
      mart.cash = round2(mart.cash + sku.sellPrice);
      mart.todayRevenue = round2(mart.todayRevenue + sku.sellPrice);
      mart.monthlyRevenue = round2(mart.monthlyRevenue + sku.sellPrice);
      if (!mart.customersTodayIds.includes(owner.id)) mart.customersTodayIds.push(owner.id);

      const newItem = createOwnedAppliance(`shapp_${h.id}_${appId}_${clock.totalDays}`, appId, sku.tier, sku.sellPrice, clock.totalDays, dateLabel, 1);
      h.sharedAppliances = [...h.sharedAppliances!.filter((e) => e.applianceId !== appId || !e.broken), newItem];
      appendLedgerEntry(owner, clock.totalDays, dateLabel, 'expense', 'Shared Appliance', `${existing ? 'Replaced' : 'Bought'} ${newItem.name} (${h.name})`, ownerNet);
      appendLifeLog(owner, clock.totalDays, dateLabel, 'shop', `Bought shared ${newItem.tier} ${newItem.name} for ${h.name} (${contributors.length ? `split w/ ${contributors.length}` : 'solo'}).`);
      recordConsequentialDecision({
        citizen: owner, clock, dateLabel, kind: 'daily_shopping', category: 'housing',
        title: `Shared ${newItem.name} (${h.name})`, chosenOption: `Buy ${newItem.tier} (${formatDelta(sku.sellPrice)})`, altOption: 'Defer Purchase',
        chosenReason: `${existing ? 'Replaced broken' : 'Added'} shared house appliance (${contributors.length} roommate split).`,
        chosenFactors: [{ label: 'Household Essential', value: 24 }], altFactors: [{ label: 'Thriftiness', value: Math.round(owner.traits.thriftiness * 0.2) }],
      });
      recordSimEvent({ simDay: clock.totalDays, dateLabel, category: 'electronics', subType: 'shared_appliance_buy', subjectId: h.id, subjectKind: 'house', subjectName: h.name, summary: `${owner.name} bought shared ${sku.tier} ${newItem.name} for ${h.name} (${formatDelta(sku.sellPrice)})`, detail: { houseId: h.id, ownerId: owner.id, contributors: contributors.map((x) => x.id), price: sku.sellPrice } });
      break;
    }
  }
}
