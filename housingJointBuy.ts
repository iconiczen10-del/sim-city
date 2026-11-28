// housingJointBuy.ts — Cash-only married joint home purchase & proportional house fund deductions

import { recordConsequentialDecision } from './citizenDecisionOutcomes';
import { applyEmotionPulse } from './citizenEmotions';
import { appendLedgerEntry, appendLifeLog } from './citizenLedger';
import { makeCityEvent, type SimClock } from './eventFactory';
import { formatDelta } from './formatters';
import { moveCitizenToHouse } from './housingEviction';
import { computeLandlordRent, isHouseOwner, syncCitizenHousingLinks } from './housingScores';
import type { House, HousingState } from './housingTypes';
import { recordSimEvent } from './recordsStore';
import type { SharityState } from './sharityTypes';
import type { Citizen, CityEvent } from './types';

export function spendHouseFundsCashOnly(citizen: Citizen, amount: number): void {
  const fromFund = Math.min(citizen.houseFundBalance ?? 0, amount);
  citizen.houseFundBalance = Math.round(((citizen.houseFundBalance ?? 0) - fromFund) * 100) / 100;
  const rem = Math.max(0, amount - fromFund);
  citizen.savings = Math.round((citizen.savings - rem) * 100) / 100;
  citizen.houseFundGoal = null;
}

export function getTotalBuyCash(c: Citizen): number {
  return c.savings + (c.houseFundBalance ?? 0);
}

export function tryMarriedJointPurchase(params: {
  spouseA: Citizen;
  spouseB: Citizen;
  housing: HousingState;
  citizens: Citizen[];
  sharity: SharityState;
  treasury: number;
  clock: SimClock;
  dateLabel: string;
  events: CityEvent[];
}): { bought: boolean; treasury: number } {
  const { spouseA, spouseB, housing, citizens, sharity, clock, dateLabel, events } = params;
  let treasury = params.treasury;
  if (!spouseB.alive || spouseA.relationship?.stage !== 'married' || spouseA.relationship.partnerId !== spouseB.id) {
    return { bought: false, treasury };
  }
  if (housing.houses.some((h) => isHouseOwner(h, spouseA.id) || isHouseOwner(h, spouseB.id))) {
    return { bought: false, treasury };
  }
  const combined = getTotalBuyCash(spouseA) + getTotalBuyCash(spouseB);
  const candidates = housing.houses
    .filter((h) => !h.condemned && h.forSale && h.buyPrice !== null && (h.ownerId === 'gov' || h.occupantIds.length === 0 || h.id === spouseA.homeId) && combined >= h.buyPrice * 1.05)
    .sort((a, b) => (b.capacity - a.capacity) || ((b.buyPrice ?? 0) - (a.buyPrice ?? 0)));
  const target: House | undefined = candidates[0];
  if (!target || target.buyPrice === null) return { bought: false, treasury };

  const price = target.buyPrice;
  const shareA = Math.round(price * (getTotalBuyCash(spouseA) / Math.max(1, combined)));
  const shareB = price - shareA;
  spendHouseFundsCashOnly(spouseA, shareA);
  spendHouseFundsCashOnly(spouseB, shareB);

  if (target.ownerId === 'gov') {
    treasury = Math.round((treasury + price) * 100) / 100;
  } else {
    const prevOwner = citizens.find((x) => x.id === target.ownerId && x.alive);
    if (prevOwner) {
      prevOwner.savings = Math.round((prevOwner.savings + price) * 100) / 100;
      appendLedgerEntry(prevOwner, clock.totalDays, dateLabel, 'income', 'Property Sale', `Sold ${target.name} to ${spouseA.name} & ${spouseB.name}`, price);
    }
  }

  target.ownerId = spouseA.id;
  target.coOwnerId = spouseB.id;
  target.originalBuyPrice = price;
  target.leaseStartDay = clock.totalDays;
  target.forSale = false;
  target.rentPrice = computeLandlordRent(target.baseRent, spouseA);

  for (const sp of [spouseA, spouseB]) {
    if (sp.homeId !== target.id) {
      moveCitizenToHouse({ citizen: sp, target, housing, allCitizens: citizens, clock, dateLabel, reason: `Jointly bought ${target.name}`, events });
    }
  }
  syncCitizenHousingLinks(citizens, housing.houses, sharity);

  const msg = `Jointly bought ${target.name} cash for ${formatDelta(price)} with ${spouseB.name} (${formatDelta(shareA)} + ${formatDelta(shareB)}).`;
  for (const [sp, paid] of [[spouseA, shareA], [spouseB, shareB]] as const) {
    appendLedgerEntry(sp, clock.totalDays, dateLabel, 'expense', 'Housing Purchase', `Joint purchase ${target.name}`, paid);
    appendLifeLog(sp, clock.totalDays, dateLabel, 'money', msg);
    applyEmotionPulse(sp.emotions, 'joy', 26, `Jointly bought ${target.name}`, clock, dateLabel);
    recordConsequentialDecision({
      citizen: sp, clock, dateLabel, kind: 'housing_buy', category: 'housing',
      title: `Joint Buy ${target.name}`, chosenOption: `Buy Jointly (${formatDelta(paid)} share)`, altOption: 'Keep Renting',
      chosenReason: msg, chosenFactors: [{ label: 'Combined Cash (1.05x+)', value: 45 }, { label: 'Marriage Partnership', value: 30 }],
      altFactors: [{ label: 'Liquidity', value: 14 }], diarySentence: msg,
    });
  }
  housing.transactions.unshift({
    id: `htx_jbuy_${clock.totalDays}_${spouseA.id}_${target.id}`, day: clock.totalDays, dateLabel, kind: 'bought',
    citizenId: spouseA.id, citizenName: `${spouseA.name} & ${spouseB.name}`, houseId: target.id, houseName: target.name, amount: price, note: 'Married joint cash purchase',
  });
  events.push(makeCityEvent(clock, `jbuy_${spouseA.id}_${target.id}`, {
    type: 'bought-house', citizenId: spouseA.id, citizenName: spouseA.name, title: 'Married Joint Home Purchase',
    detail: `${spouseA.name} & ${spouseB.name} jointly bought ${target.name} for ${formatDelta(price)} cash.`,
  }));
  recordSimEvent({
    simDay: clock.totalDays, dateLabel, category: 'housing', subType: 'joint_house_buy',
    subjectId: spouseA.id, subjectKind: 'citizen', subjectName: spouseA.name,
    summary: `${spouseA.name} & ${spouseB.name} jointly bought ${target.name} for ${formatDelta(price)}`,
    detail: { houseId: target.id, price, coOwnerId: spouseB.id, shareA, shareB },
  });
  return { bought: true, treasury };
}
