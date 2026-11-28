// childRequests.ts — Dependent youth self-buy vs parent requests and 10-option parental responses

import { recordChildResponseOutcome, repayChildIOUsAfter25, resolvePendingChildConditionals } from './childRequestLifecycle';
import { PARENT_OPTION_LABELS, scoreParentRequestOptions, type ChildRequestCandidate } from './childRequestScoring';
import { pushDecision } from './citizenDecisions';
import { appendLedgerEntry, appendLifeLog } from './citizenLedger';
import { clamp } from './economy';
import { APPLIANCE_CATALOG } from './electronicsCatalog';
import { buyElectronicsFromMart } from './electronicsMart';
import type { SimClock } from './eventFactory';
import { formatDelta } from './formatters';
import { getHouseholdSummary } from './householdPool';
import type { House, HousingState } from './housingTypes';
import { findStockItem } from './martSetup';
import { purchaseFromMart } from './martShopping';
import type { LivingStandard, MartState } from './martTypes';
import { recordSimEvent } from './recordsStore';
import { simIdSuffix, simRandInt } from './rng';
import { getAffinity } from './sharityAffinity';
import type { SharityState } from './sharityTypes';
import type { Citizen, CityEvent } from './types';

export { repayChildIOUsAfter25 };

function pickChildRequest(child: Citizen, mart: MartState, house: House | undefined): ChildRequestCandidate | null {
  const meals = child.inventory.food.reduce((s, b) => s + b.meals, 0);
  const water = child.inventory.water.reduce((s, w) => s + w.days, 0);
  if (child.health < 68 || (child.healthProfile?.illnessDaysLeft ?? 0) > 0) {
    return { itemKey: 'medicine', itemLabel: 'Medicine & Tonic', price: simRandInt(35, 75), isNeed: true, reason: 'Health recovery care' };
  }
  if (meals < 2 || water < 1) {
    const fp = findStockItem(mart, 'food', child.standards.food)?.sellPrice ?? 3;
    const wp = findStockItem(mart, 'water', child.standards.water)?.sellPrice ?? 1;
    return { itemKey: 'food_water', itemLabel: 'Food & Water Top-Up', price: Math.round(fp * 4 + wp * 2), isNeed: true, reason: 'Daily meals and water running low' };
  }
  if (child.inventory.outfits.length === 0 || child.inventory.outfits[0].condition < 25) {
    const cp = findStockItem(mart, 'clothes', child.standards.clothes)?.sellPrice ?? 28;
    return { itemKey: 'clothes', itemLabel: 'Clothing Outfit', price: Math.round(cp), isNeed: true, reason: 'Outfits worn or empty' };
  }
  if (house && house.ownerId !== 'gov') {
    const missing = (['fridge', 'cooker', 'lamp', 'fan', 'television'] as const).find(
      (id) => !(house.sharedAppliances ?? []).some((a) => a.applianceId === id && !a.broken)
    );
    if (missing) return { itemKey: 'household_appliance', itemLabel: `Shared ${APPLIANCE_CATALOG[missing].name}`, price: APPLIANCE_CATALOG[missing].prices.basic, isNeed: APPLIANCE_CATALOG[missing].essential, reason: 'House needs shared appliance' };
  }
  const hasPhone = (child.inventory.electronics ?? []).some((e) => e.applianceId === 'phone' && !e.broken);
  if (!hasPhone) return { itemKey: 'phone', itemLabel: 'Personal Phone', price: APPLIANCE_CATALOG.phone.prices.basic, isNeed: false, reason: 'Wants working personal phone' };
  if ((child.needs?.fun?.value ?? 60) < 42) return { itemKey: 'recreation', itemLabel: 'Recreation Allowance', price: simRandInt(25, 65), isNeed: false, reason: 'Wants leisure activity funds' };
  return null;
}

function fulfillItem(child: Citizen, payer: Citizen | null, req: ChildRequestCandidate, discount: number, mart: MartState, housing: HousingState, clock: SimClock, dateLabel: string, events: CityEvent[]): boolean {
  const cost = Math.round(req.price * discount);
  if (req.itemKey === 'food_water') {
    const std = (discount < 0.8 ? 1 : child.standards.food) as LivingStandard;
    const fOk = purchaseFromMart(child, mart, 'food', std, 3, clock, dateLabel, events, { payer: payer ?? undefined, housing, ledgerCategory: 'Child Request' });
    purchaseFromMart(child, mart, 'water', 1, 2, clock, dateLabel, events, { payer: payer ?? undefined, housing, ledgerCategory: 'Child Request' });
    return fOk;
  }
  if (req.itemKey === 'clothes') {
    const std = (discount < 0.8 ? 1 : child.standards.clothes) as LivingStandard;
    return purchaseFromMart(child, mart, 'clothes', std, 1, clock, dateLabel, events, { payer: payer ?? undefined, housing, ledgerCategory: 'Child Request' });
  }
  if (req.itemKey === 'medicine') {
    const src = payer ?? child;
    if (src.savings < cost) return false;
    src.savings = Math.round((src.savings - cost) * 100) / 100;
    child.health = clamp(child.health + 12, 0, 100);
    appendLedgerEntry(src, clock.totalDays, dateLabel, 'expense', 'Child Care', `${req.itemLabel} for ${child.name}`, cost);
    return true;
  }
  if (req.itemKey === 'phone') return Boolean(buyElectronicsFromMart({ citizen: payer ?? child, mart, applianceId: 'phone', tier: 'basic', clock, dateLabel, events }));
  const src = payer ?? child;
  if (src.savings < cost) return false;
  src.savings = Math.round((src.savings - cost) * 100) / 100;
  if (req.itemKey === 'recreation' && child.needs?.fun) child.needs.fun.value = clamp(child.needs.fun.value + 25, 0, 100);
  if (payer) { child.savings = Math.round((child.savings + Math.round(cost * 0.4)) * 100) / 100; appendLedgerEntry(payer, clock.totalDays, dateLabel, 'expense', 'Child Request', `${req.itemLabel} (${child.name})`, cost); }
  return true;
}

export function stepDependentChildRequestsDaily(params: {
  citizens: Citizen[]; housing: HousingState; mart: MartState; sharity: SharityState;
  clock: SimClock; dateLabel: string; events: CityEvent[];
}): void {
  const { citizens, housing, mart, sharity, clock, dateLabel, events } = params;
  const byId = new Map(citizens.map((c) => [c.id, c]));
  const byHouse = new Map(housing.houses.map((h) => [h.id, h]));

  for (const child of citizens) {
    if (!child.alive || child.age >= 25 || child.youngAdultPhase !== 'dependent_youth') continue;
    const parents = (child.parentIds ?? []).map((id) => byId.get(id)).filter((p): p is Citizen => Boolean(p && p.alive));
    if (parents.length === 0) continue;

    resolvePendingChildConditionals({ child, byId, mart, housing, sharity, clock, dateLabel, events, fulfill: fulfillItem });
    if (clock.totalDays - (child.lastChildRequestDay ?? 0) < 4) continue;
    const req = pickChildRequest(child, mart, child.homeId ? byHouse.get(child.homeId) : undefined);
    if (!req) continue;
    child.lastChildRequestDay = clock.totalDays;

    const parent = [...parents].sort((a, b) => (b.savings + b.traits.kindness * 12) - (a.savings + a.traits.kindness * 12))[0];
    const aff = getAffinity(sharity, child.id, parent.id);
    const askTendency = (100 - child.traits.pride) * 0.35 + (100 - child.traits.thriftiness) * 0.2 + child.traits.loyalty * 0.2 + aff * 0.25 + (req.isNeed ? 12 : 0);
    if (req.itemKey !== 'household_appliance' && child.savings >= req.price + 60 && askTendency < 52) {
      fulfillItem(child, null, req, 1, mart, housing, clock, dateLabel, events);
      continue;
    }

    const canShare = (req.itemKey === 'food_water' && parent.inventory.food.length > 1) || (req.itemKey === 'household_appliance' && (parent.inventory.electronics?.length ?? 0) > 1);
    const depCount = getHouseholdSummary(parent, citizens).dependents.length;
    const { chosenId, options } = scoreParentRequestOptions({ parent, child, req, dependentsCount: depCount, canShareStock: canShare, canSubCheaper: req.price >= 35 });

    if (chosenId === 1) { child.savings = Math.round((child.savings + req.price) * 100) / 100; parent.savings = Math.round((parent.savings - req.price) * 100) / 100; appendLedgerEntry(parent, clock.totalDays, dateLabel, 'expense', 'Child Gift', `Gave ${req.itemLabel} funds to ${child.name}`, req.price); fulfillItem(child, null, req, 1, mart, housing, clock, dateLabel, events); }
    else if (chosenId === 2) { const half = Math.round(req.price * 0.55); parent.savings = Math.round((parent.savings - half) * 100) / 100; child.savings = Math.round((child.savings + half) * 100) / 100; appendLedgerEntry(parent, clock.totalDays, dateLabel, 'expense', 'Child Support', `Shared cost of ${req.itemLabel}`, half); fulfillItem(child, null, req, 1, mart, housing, clock, dateLabel, events); }
    else if (chosenId === 3) fulfillItem(child, parent, req, 1, mart, housing, clock, dateLabel, events);
    else if (chosenId === 4) fulfillItem(child, parent, req, 0.55, mart, housing, clock, dateLabel, events);
    else if (chosenId === 5 && req.itemKey === 'food_water' && parent.inventory.food[0]) { const give = Math.min(2, parent.inventory.food[0].meals); parent.inventory.food[0].meals -= give; if (give > 0) child.inventory.food.push({ ...parent.inventory.food[0], meals: give }); }
    else if (chosenId === 7) child.pendingChildConditionals = [...(child.pendingChildConditionals ?? []), { id: `ccond_${clock.totalDays}_${simIdSuffix()}`, parentId: parent.id, itemKey: req.itemKey, itemLabel: req.itemLabel, cost: req.price, isNeed: req.isNeed, resolveDay: clock.totalDays + 7, conditionText: 'Help at home & keep good routine' }].slice(0, 6);
    else if (chosenId === 8 && parent.savings >= req.price) { parent.savings = Math.round((parent.savings - req.price) * 100) / 100; child.savings = Math.round((child.savings + req.price) * 100) / 100; child.childIOUs = [...(child.childIOUs ?? []), { id: `iou_${clock.totalDays}_${simIdSuffix()}`, parentId: parent.id, parentName: parent.name, itemLabel: req.itemLabel, amount: req.price, createdDay: clock.totalDays }].slice(0, 12); fulfillItem(child, null, req, 1, mart, housing, clock, dateLabel, events); }

    recordChildResponseOutcome({ child, parent, req, optId: chosenId, sharity, clock, dateLabel });
    pushDecision(parent, { totalDay: clock.totalDays, dateLabel, kind: 'child_request_response', category: 'family', title: `${child.name} Asked: ${req.itemLabel}`, chosenOption: PARENT_OPTION_LABELS[chosenId], chosenReason: `${req.reason} (${req.isNeed ? 'NEED' : 'WANT'}, ${formatDelta(req.price)}).`, linkedMemoryIds: [], options });
    appendLifeLog(parent, clock.totalDays, dateLabel, 'money', `Answered ${child.name}'s ${req.itemLabel} request: ${PARENT_OPTION_LABELS[chosenId]}.`);
    recordSimEvent({ simDay: clock.totalDays, dateLabel, category: 'citizens', subType: 'child_request', subjectId: child.id, subjectKind: 'citizen', subjectName: child.name, summary: `${child.name} requested ${req.itemLabel} -> ${parent.name}: ${PARENT_OPTION_LABELS[chosenId]}`, detail: { parentId: parent.id, itemKey: req.itemKey, isNeed: req.isNeed, price: req.price, optionId: chosenId } });
  }
}
