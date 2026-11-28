// childRequestLifecycle.ts — Dependent child memory outcomes, 7-day conditional resolution, and post-25 IOU repayments

import { PARENT_OPTION_LABELS, type ChildRequestCandidate, type ParentOptionId } from './childRequestScoring';
import { pushDecision } from './citizenDecisions';
import { appendLedgerEntry, appendLifeLog } from './citizenLedger';
import { addCitizenMemory } from './citizenMemory';
import { clamp } from './economy';
import type { SimClock } from './eventFactory';
import type { HousingState } from './housingTypes';
import type { MartState } from './martTypes';
import { simRand } from './rng';
import { adjustAffinity } from './sharityAffinity';
import type { SharityState } from './sharityTypes';
import type { Citizen, CityEvent } from './types';

export function recordChildResponseOutcome(params: {
  child: Citizen; parent: Citizen; req: ChildRequestCandidate; optId: ParentOptionId;
  sharity: SharityState; clock: SimClock; dateLabel: string;
}): void {
  const { child, parent, req, optId, sharity, clock, dateLabel } = params;
  let baseWt = 0;
  if (optId <= 5) baseWt = optId === 1 || optId === 3 ? 2 : 1;
  else if (optId <= 8) baseWt = optId === 7 ? -4 : optId === 6 ? -6 : -8;
  else if (optId === 9) baseWt = parent.traits.kindness >= 50 ? -6 : -12;
  else baseWt = -20;

  if (!child.childRefusalStreaks) child.childRefusalStreaks = {};
  const prev = child.childRefusalStreaks[parent.id];
  const decayed = prev ? Math.max(0, prev.count - Math.floor((clock.totalDays - prev.lastDay) / 30)) : 0;
  let stackExtra = 0;
  if (optId >= 9) {
    const nextCount = decayed + 1;
    child.childRefusalStreaks[parent.id] = { count: nextCount, lastDay: clock.totalDays };
    stackExtra = -(nextCount - 1) * 2;
    adjustAffinity(sharity, child.id, parent.id, optId === 10 ? -6 : -3);
  } else if (optId <= 5) {
    child.childRefusalStreaks[parent.id] = { count: Math.max(0, decayed - 1), lastDay: clock.totalDays };
    adjustAffinity(sharity, child.id, parent.id, optId <= 3 ? 3 : 2);
  } else adjustAffinity(sharity, child.id, parent.id, -1);

  const mult = req.isNeed ? 2 : 1;
  const finalWeight = Math.round(clamp(baseWt * mult + stackExtra, -45, 8));
  addCitizenMemory(child, clock, dateLabel, optId <= 5 ? 'parent_gift' : 'parent_refusal', `${parent.name} responded "${PARENT_OPTION_LABELS[optId]}" to ${req.itemLabel} (${req.isNeed ? 'need' : 'want'}).`, finalWeight, true);
  if (optId >= 9 && req.isNeed) child.stress = Math.round(clamp(child.stress + 3, 0, 100) * 10) / 10;
}

export function resolvePendingChildConditionals(params: {
  child: Citizen; byId: Map<string, Citizen>; mart: MartState; housing: HousingState;
  sharity: SharityState; clock: SimClock; dateLabel: string; events: CityEvent[];
  fulfill: (child: Citizen, payer: Citizen | null, req: ChildRequestCandidate, discount: number, mart: MartState, housing: HousingState, clock: SimClock, dateLabel: string, events: CityEvent[]) => boolean;
}): void {
  const { child, byId, mart, housing, sharity, clock, dateLabel, events, fulfill } = params;
  if (!child.pendingChildConditionals?.length) return;
  const rem = [];
  for (const cond of child.pendingChildConditionals) {
    if (clock.totalDays < cond.resolveDay) { rem.push(cond); continue; }
    const par = byId.get(cond.parentId);
    const passed = par && par.alive && simRand() < clamp(0.45 + child.traits.discipline * 0.003 + child.traits.loyalty * 0.002, 0.25, 0.92);
    if (passed && par && par.savings >= cond.cost + 80) {
      fulfill(child, par, { itemKey: cond.itemKey, itemLabel: cond.itemLabel, price: cond.cost, isNeed: cond.isNeed, reason: cond.conditionText }, 1, mart, housing, clock, dateLabel, events);
      addCitizenMemory(child, clock, dateLabel, 'parent_gift', `Completed "${cond.conditionText}"; ${par.name} fulfilled ${cond.itemLabel}.`, cond.isNeed ? 4 : 2, true);
      adjustAffinity(sharity, child.id, par.id, 3);
    } else if (par) addCitizenMemory(child, clock, dateLabel, 'parent_refusal', `Conditional request (${cond.itemLabel}) expired unfulfilled.`, cond.isNeed ? -6 : -3, true);
  }
  child.pendingChildConditionals = rem;
}

export function repayChildIOUsAfter25(citizens: Citizen[], clock: SimClock, dateLabel: string): void {
  const byId = new Map(citizens.map((c) => [c.id, c]));
  for (const c of citizens) {
    if (!c.alive || c.age < 25 || !c.childIOUs?.length) continue;
    const netPay = Math.max(0, c.lastGrossPay - c.lastTax);
    let budget = Math.min(Math.max(0, c.savings - 80), Math.round(netPay * 0.2));
    if (budget <= 0) continue;
    const remaining = [];
    for (const iou of c.childIOUs) {
      const par = byId.get(iou.parentId);
      if (!par || !par.alive || iou.amount <= 0) continue;
      const pay = Math.min(budget, iou.amount);
      if (pay > 0) {
        budget -= pay; c.savings = Math.round((c.savings - pay) * 100) / 100; par.savings = Math.round((par.savings + pay) * 100) / 100;
        iou.amount = Math.round((iou.amount - pay) * 100) / 100;
        appendLedgerEntry(c, clock.totalDays, dateLabel, 'expense', 'Parent IOU Repay', `Repaid ${par.name} (${iou.itemLabel})`, pay);
        appendLedgerEntry(par, clock.totalDays, dateLabel, 'income', 'Child IOU Repaid', `${c.name} repaid ${iou.itemLabel}`, pay);
        appendLifeLog(c, clock.totalDays, dateLabel, 'money', `Repaid ∆${pay} IOU to ${par.name} (${iou.itemLabel}).`);
        if (iou.amount <= 0.5) {
          pushDecision(c, {
            totalDay: clock.totalDays, dateLabel, kind: 'child_iou_repay', category: 'family',
            title: `Settled Parent IOU (${par.name})`, chosenOption: `Repay ${iou.itemLabel}`,
            chosenReason: `Repaid parental loan out of post-25 earnings.`, linkedMemoryIds: [],
            options: [{ label: `Repay ∆${pay}`, totalScore: 30, chosen: true, factors: [{ label: 'Honesty & Duty', value: Math.round(c.traits.honesty * 0.3) }] }],
          });
        }
      }
      if (iou.amount > 0.5) remaining.push(iou);
    }
    c.childIOUs = remaining;
  }
}
