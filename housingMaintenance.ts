// housingMaintenance.ts — Execute monthly owner house maintenance choice across 10 options, apply condition/comfort/sell effects, and log

import { pushDecision } from './citizenDecisions';
import { appendLedgerEntry, appendLifeLog } from './citizenLedger';
import { addCitizenMemory } from './citizenMemory';
import { clamp } from './economy';
import { makeCityEvent, type SimClock } from './eventFactory';
import { formatDelta, formatMonthYear } from './formatters';
import { HOUSE_SPECS, MAX_RENOVATION_COMFORT_BONUS } from './housingCatalog';
import { evaluateHouseMaintenanceOptions } from './housingMaintScoring';
import type { House } from './housingTypes';
import { recordSimEvent } from './recordsStore';
import { simIdSuffix } from './rng';
import type { SharityState } from './sharityTypes';
import type { Citizen, CityEvent } from './types';

export function processOwnerHouseMaintenanceMonthEnd(params: {
  house: House;
  owner: Citizen;
  byCit: Map<string, Citizen>;
  sharity?: SharityState;
  treasury: number;
  clock: SimClock;
  dateLabel: string;
  events: CityEvent[];
}): { treasury: number; sold: boolean } {
  const { house, owner, byCit, sharity, clock, dateLabel, events } = params;
  let treasury = params.treasury;
  const occ = house.occupantIds.map((id) => byCit.get(id)).filter((c): c is Citizen => Boolean(c && c.alive));

  // Passive ongoing room-rental repair gain (Option 8 over time)
  let bonusCond = 0;
  if ((house.roomRentalBonusMonths ?? 0) > 0) {
    bonusCond = 2;
    house.roomRentalBonusMonths = (house.roomRentalBonusMonths ?? 0) - 1;
  }

  const { chosen, decisionOptions } = evaluateHouseMaintenanceOptions({ house, owner, occupants: occ, sharity });
  const prevCond = house.condition;
  let sold = false;

  if (chosen.id === 10) {
    const baseVal = house.originalBuyPrice ?? house.buyPrice ?? HOUSE_SPECS[house.type].baseBuyPrice ?? 15000;
    const payout = Math.round(baseVal * clamp(0.6 + house.condition * 0.004, 0.55, 1.05));
    owner.savings = Math.round((owner.savings + payout) * 100) / 100;
    treasury = Math.round((treasury - payout) * 100) / 100;
    house.ownerId = 'gov';
    house.coOwnerId = null;
    house.forSale = house.type !== 'shared_room' && !house.condemned;
    appendLedgerEntry(owner, clock.totalDays, dateLabel, 'income', 'Property Sale', `Sold ${house.name} (maintenance exit)`, payout);
    appendLifeLog(owner, clock.totalDays, dateLabel, 'money', `Sold ${house.name} for ${formatDelta(payout)} instead of costly repairs.`);
    events.push(makeCityEvent(clock, `maint_sell_${house.id}`, { type: 'sold-house', citizenId: owner.id, citizenName: owner.name, title: 'Owner Sold House', detail: `${owner.name} sold ${house.name} for ${formatDelta(payout)}.` }));
    sold = true;
  } else {
    if (chosen.ownerShare > 0) {
      owner.savings = Math.round((owner.savings - chosen.ownerShare) * 100) / 100;
      appendLedgerEntry(owner, clock.totalDays, dateLabel, 'expense', 'House Maintenance', `${house.name}: ${chosen.label}`, chosen.ownerShare);
    }
    if (chosen.id === 5 && chosen.contributors.length > 0) {
      const share = Math.round(chosen.cost / (chosen.contributors.length + 1));
      for (const peer of chosen.contributors) {
        peer.savings = Math.round((peer.savings - share) * 100) / 100;
        appendLedgerEntry(peer, clock.totalDays, dateLabel, 'expense', 'House Maintenance', `Split ${house.name} repair`, share);
      }
    }
    if (chosen.id === 1) house.neglectRiskUntilDay = clock.totalDays + 30;
    else house.neglectRiskUntilDay = undefined;

    if (chosen.id === 2 && owner.needs?.energy) owner.needs.energy.value = clamp(owner.needs.energy.value - 14, 0, 100);
    if (chosen.id === 8) {
      house.roomRentalBonusMonths = 2;
      if (house.type === 'shared_room' || house.capacity >= 2) house.forSale = false;
    }
    if (chosen.id === 9) {
      house.comfortBonus = Math.min(MAX_RENOVATION_COMFORT_BONUS, (house.comfortBonus ?? 0) + 3);
      addCitizenMemory(owner, clock, dateLabel, 'house_maint', `Renovated ${house.name} (+comfort).`, 14);
    }
    house.condition = Math.round(clamp(house.condition + chosen.condGain + bonusCond, 0, 100));
  }

  const deltaCond = house.condition - prevCond;
  const reason = `${house.name} cond ${prevCond}/100, savings ${formatDelta(owner.savings)} -> ${chosen.label}`;
  house.lastMaintenancePaid = chosen.cost;
  house.maintenanceHistory = [{
    day: clock.totalDays, dateLabel, cost: chosen.cost, ownerLabel: owner.name, deltaCondition: deltaCond, actionLabel: chosen.label, reason,
  }, ...house.maintenanceHistory].slice(0, 24);
  house.conditionHistory = [...house.conditionHistory.slice(-59), { day: clock.totalDays, label: formatMonthYear(clock.month, clock.year), condition: house.condition }];

  pushDecision(owner, {
    totalDay: clock.totalDays, dateLabel, kind: 'house_maintenance', category: 'housing',
    title: `Maintain ${house.name}`, chosenOption: chosen.label, chosenReason: reason, linkedMemoryIds: [], options: decisionOptions,
  });
  appendLifeLog(owner, clock.totalDays, dateLabel, 'money', `${house.name} maintenance: ${chosen.label} (${formatDelta(chosen.ownerShare)}, cond ${prevCond}→${house.condition}).`);
  if (chosen.id >= 7 && chosen.id <= 9) {
    events.push(makeCityEvent(clock, `maint_${house.id}_${clock.totalDays}`, { type: 'house-maint', citizenId: owner.id, citizenName: owner.name, title: `House ${chosen.label}`, detail: `${owner.name}: ${chosen.label} on ${house.name} (cond ${house.condition}/100).` }));
  }
  recordSimEvent({
    simDay: clock.totalDays, dateLabel, category: 'housing', subType: 'house_maintenance',
    subjectId: house.id, subjectKind: 'house', subjectName: house.name,
    summary: `${owner.name} chose "${chosen.label}" for ${house.name} (cost ∆${chosen.cost}, cond ${prevCond}→${house.condition})`,
    detail: { optionId: chosen.id, optionLabel: chosen.label, totalCost: chosen.cost, ownerPaid: chosen.ownerShare, prevCond, nextCond: house.condition, sold },
  });
  return { treasury, sold };
}
