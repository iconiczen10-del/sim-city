// housingBuying.ts — Cash-only home purchasing (any vacant/for-sale or rented home), 1.05x cushion, move-in, and married joint buying

import { recordConsequentialDecision } from './citizenDecisionOutcomes';
import { applyEmotionPulse } from './citizenEmotions';
import { appendLedgerEntry, appendLifeLog } from './citizenLedger';
import { makeCityEvent, type SimClock } from './eventFactory';
import { formatDelta } from './formatters';
import { moveCitizenToHouse } from './housingEviction';
import { getTotalBuyCash, spendHouseFundsCashOnly, tryMarriedJointPurchase } from './housingJointBuy';
import { computeLandlordRent, isHouseOwner, syncCitizenHousingLinks } from './housingScores';
import type { House, HousingState } from './housingTypes';
import { recordSimEvent } from './recordsStore';
import type { SharityState } from './sharityTypes';
import type { Citizen, CityEvent } from './types';

function pickCashBuyTarget(c: Citizen, housing: HousingState, ownedCount: number): House | undefined {
  const cash = getTotalBuyCash(c);
  if (ownedCount === 0) {
    const cur = c.homeId ? housing.houses.find((h) => h.id === c.homeId) : undefined;
    if (cur && !cur.condemned && cur.forSale && cur.buyPrice !== null && (cur.ownerId === 'gov' || cur.ownerId !== c.id) && cash >= cur.buyPrice * 1.05) {
      return cur;
    }
    const pref = c.housingPrefs?.preferredType;
    return housing.houses
      .filter((h) => !h.condemned && h.forSale && h.buyPrice !== null && (h.ownerId === 'gov' || h.occupantIds.length === 0) && cash >= h.buyPrice * 1.05)
      .sort((a, b) => ((a.type === pref ? 4000 : 0) + (a.buyPrice ?? 0)) - ((b.type === pref ? 4000 : 0) + (b.buyPrice ?? 0)))
      .reverse()[0];
  }
  if (ownedCount === 1 && (c.traits.greed > 55 || c.traits.thriftiness > 60)) {
    return housing.houses
      .filter((h) => !h.condemned && h.forSale && h.buyPrice !== null && (h.ownerId === 'gov' || h.occupantIds.length === 0) && cash >= h.buyPrice * 1.35)
      .sort((a, b) => (b.buyPrice ?? 0) - (a.buyPrice ?? 0))[0];
  }
  return undefined;
}

export function stepHousingBuying(params: {
  citizens: Citizen[]; housing: HousingState; sharity: SharityState;
  treasury: number; clock: SimClock; dateLabel: string; events: CityEvent[];
}): number {
  const { citizens, housing, sharity, clock, dateLabel, events } = params;
  let treasury = params.treasury;
  const byId = new Map(citizens.map((c) => [c.id, c]));
  const jointHandled = new Set<string>();

  for (const c of citizens) {
    if (!c.alive || (c.youngAdultPhase === 'dependent_youth' && !c.orphanIndependent)) continue;
    if (!jointHandled.has(c.id) && c.relationship?.stage === 'married' && c.relationship.partnerId) {
      const sp = byId.get(c.relationship.partnerId);
      if (sp) {
        jointHandled.add(c.id); jointHandled.add(sp.id);
        const jr = tryMarriedJointPurchase({ spouseA: c, spouseB: sp, housing, citizens, sharity, treasury, clock, dateLabel, events });
        treasury = jr.treasury;
        if (jr.bought) continue;
      }
    }

    const ownedCount = housing.houses.filter((h) => isHouseOwner(h, c.id)).length;
    const target = pickCashBuyTarget(c, housing, ownedCount);
    if (!target || target.buyPrice === null) continue;

    const price = target.buyPrice;
    const prevSav = getTotalBuyCash(c);
    spendHouseFundsCashOnly(c, price);

    if (target.ownerId === 'gov') treasury = Math.round((treasury + price) * 100) / 100;
    else {
      const seller = byId.get(target.ownerId);
      if (seller && seller.alive) {
        seller.savings = Math.round((seller.savings + price) * 100) / 100;
        appendLedgerEntry(seller, clock.totalDays, dateLabel, 'income', 'Property Sale', `Sold ${target.name} to ${c.name}`, price);
      }
    }

    target.ownerId = c.id;
    target.coOwnerId = null;
    target.originalBuyPrice = price;
    target.leaseStartDay = clock.totalDays;
    target.forSale = false;
    target.rentPrice = computeLandlordRent(target.baseRent, c);

    if (ownedCount === 0 && c.homeId !== target.id) {
      moveCitizenToHouse({ citizen: c, target, housing, allCitizens: citizens, clock, dateLabel, reason: `Moved into purchased home ${target.name}`, events });
    }
    syncCitizenHousingLinks(citizens, housing.houses, sharity);

    const reason = ownedCount >= 1 ? 'Investment property cash yield' : 'Cash-only homeownership & zero rent';
    const msg = `Bought ${target.name} for ${formatDelta(price)} cash (cash pool ${formatDelta(prevSav)} → ${formatDelta(c.savings)}).`;
    recordConsequentialDecision({
      citizen: c, clock, dateLabel, kind: 'housing_buy', category: 'housing',
      title: `Buy ${target.name}`, chosenOption: `Buy Cash (${formatDelta(price)})`, altOption: 'Keep Renting',
      chosenReason: msg, chosenFactors: [{ label: 'Cash Cushion (1.05x+)', value: 42 }, { label: ownedCount >= 1 ? 'Yield' : 'Ownership', value: 26 }],
      altFactors: [{ label: 'Liquidity Preference', value: 16 }], diarySentence: msg,
    });
    appendLedgerEntry(c, clock.totalDays, dateLabel, 'expense', 'Housing Purchase', `Bought ${target.name}`, price);
    appendLifeLog(c, clock.totalDays, dateLabel, 'money', msg);
    applyEmotionPulse(c.emotions, 'joy', 24, `Purchased ${target.name}`, clock, dateLabel);
    housing.transactions.unshift({
      id: `htx_buy_${clock.totalDays}_${c.id}_${target.id}`, day: clock.totalDays, dateLabel, kind: 'bought',
      citizenId: c.id, citizenName: c.name, houseId: target.id, houseName: target.name, amount: price, note: reason,
    });
    events.push(makeCityEvent(clock, `buy_${c.id}_${target.id}`, {
      type: 'bought-house', citizenId: c.id, citizenName: c.name,
      title: ownedCount >= 1 ? 'Investment Property Bought' : 'Citizen Bought Home', detail: msg,
    }));
    recordSimEvent({ simDay: clock.totalDays, dateLabel, category: 'housing', subType: 'cash_house_buy', subjectId: c.id, subjectKind: 'citizen', subjectName: c.name, summary: msg, detail: { houseId: target.id, price, ownedCount: ownedCount + 1 } });
  }
  return treasury;
}
