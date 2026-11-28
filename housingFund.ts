// housingFund.ts — Monthly house-purchase savings fund goal, 5-30% net-pay savings transfer, and emergency withdrawals

import { appendLedgerEntry, appendLifeLog } from './citizenLedger';
import { clamp } from './economy';
import type { SimClock } from './eventFactory';
import { formatDelta } from './formatters';
import { isHouseOwner } from './housingScores';
import type { House, HousingState } from './housingTypes';
import { recordSimEvent } from './recordsStore';
import type { Citizen } from './types';

function pickTargetBuyHouse(c: Citizen, houses: House[]): House | undefined {
  const prefType = c.housingPrefs?.preferredType ?? 'small_flat';
  const cands = houses
    .filter((h) => !h.condemned && h.forSale && h.buyPrice !== null && (h.ownerId === 'gov' || h.occupantIds.length === 0 || h.id === c.homeId))
    .sort((a, b) => {
      const aPref = (a.type === prefType ? 1500 : 0) + (a.id === c.homeId ? 800 : 0);
      const bPref = (b.type === prefType ? 1500 : 0) + (b.id === c.homeId ? 800 : 0);
      return ((a.buyPrice ?? 999999) - aPref) - ((b.buyPrice ?? 999999) - bPref);
    });
  return cands[0];
}

export function withdrawHouseFundForEmergency(
  c: Citizen,
  neededAmount: number,
  reason: string,
  severeCrisis: boolean,
  clock: SimClock,
  dateLabel: string
): number {
  const fund = c.houseFundBalance ?? 0;
  if (fund <= 0) {
    if (severeCrisis && c.houseFundGoal) {
      c.houseFundGoal = { ...c.houseFundGoal, delayedUntilDay: clock.totalDays + 90 };
    }
    return 0;
  }
  const take = severeCrisis ? fund : Math.min(fund, Math.max(0, neededAmount));
  if (take <= 0) return 0;
  c.houseFundBalance = Math.round((fund - take) * 100) / 100;
  c.savings = Math.round((c.savings + take) * 100) / 100;
  if (severeCrisis) {
    c.houseFundGoal = c.houseFundBalance <= 0 ? null : { ...c.houseFundGoal!, delayedUntilDay: clock.totalDays + 90 };
  }
  appendLedgerEntry(c, clock.totalDays, dateLabel, 'income', 'House Fund Withdrawal', reason, take);
  appendLifeLog(c, clock.totalDays, dateLabel, 'money', `Withdrew ${formatDelta(take)} from House Fund (${reason}).`);
  recordSimEvent({
    simDay: clock.totalDays, dateLabel, category: 'housing', subType: 'house_fund_withdraw',
    subjectId: c.id, subjectKind: 'citizen', subjectName: c.name,
    summary: `${c.name} withdrew ${formatDelta(take)} from House Fund (${reason})`,
    detail: { amount: take, severeCrisis, remainingFund: c.houseFundBalance },
  });
  return take;
}

export function stepDailyHouseFundEmergencyChecks(citizens: Citizen[], clock: SimClock, dateLabel: string): void {
  for (const c of citizens) {
    if (!c.alive || (c.houseFundBalance ?? 0) <= 0) continue;
    const hungerOrThirstRisk = c.hunger < 45 || c.thirst < 45;
    const arrearsRisk = (c.rentArrearsMonths ?? 0) >= 1 || (c.electricUnpaidMonths ?? 0) >= 1;
    if (!hungerOrThirstRisk && !arrearsRisk && c.savings >= 60) continue;
    const severe = (c.rentArrearsMonths ?? 0) >= 2 || (c.electricUnpaidMonths ?? 0) >= 2 || c.savings + (c.houseFundBalance ?? 0) < 120;
    const needed = Math.max(120, (c.rentArrears ?? 0) + (c.electricArrears ?? 0) + 80);
    const reason = arrearsRisk ? 'Arrears / bill emergency' : 'Food & water emergency';
    withdrawHouseFundForEmergency(c, needed, reason, severe, clock, dateLabel);
  }
}

export function stepMonthlyHouseFunds(citizens: Citizen[], housing: HousingState, clock: SimClock, dateLabel: string): void {
  for (const c of citizens) {
    if (!c.alive || (c.youngAdultPhase === 'dependent_youth' && !c.orphanIndependent)) continue;
    if (housing.houses.some((h) => isHouseOwner(h, c.id))) {
      if ((c.houseFundBalance ?? 0) > 0) {
        c.savings = Math.round((c.savings + (c.houseFundBalance ?? 0)) * 100) / 100;
        c.houseFundBalance = 0;
      }
      c.houseFundGoal = null;
      continue;
    }

    if ((c.rentArrearsMonths ?? 0) > 0 || (c.electricUnpaidMonths ?? 0) > 0) {
      withdrawHouseFundForEmergency(c, (c.rentArrears ?? 0) + (c.electricArrears ?? 0) + 60, 'Monthly arrears protection', (c.rentArrearsMonths ?? 0) >= 2, clock, dateLabel);
      continue;
    }
    if (c.houseFundGoal?.delayedUntilDay && clock.totalDays < c.houseFundGoal.delayedUntilDay) continue;

    const netPay = Math.max(0, c.lastGrossPay - c.lastTax + (c.lastRentalIncome ?? 0));
    if (netPay <= 180 || c.savings < 250) continue;

    const target = pickTargetBuyHouse(c, housing.houses);
    if (!target || target.buyPrice === null) continue;

    const savePct = clamp(0.05 + (c.traits.thriftiness * 0.001 + c.traits.discipline * 0.0008 + c.traits.pride * 0.0006), 0.05, 0.30);
    const monthlyPut = Math.round(netPay * savePct);
    const neededCash = Math.max(0, target.buyPrice * 1.05 - (c.houseFundBalance ?? 0) - Math.max(0, c.savings - 300));
    const estMonths = Math.ceil(neededCash / Math.max(40, monthlyPut));

    if (estMonths > 36) continue;
    const isNewGoal = !c.houseFundGoal || c.houseFundGoal.houseId !== target.id;
    c.houseFundGoal = { houseId: target.id, houseName: target.name, targetPrice: target.buyPrice, estMonths, startedDay: c.houseFundGoal?.startedDay ?? clock.totalDays };

    const transfer = Math.min(monthlyPut, Math.max(0, c.savings - 200));
    if (transfer >= 20) {
      c.savings = Math.round((c.savings - transfer) * 100) / 100;
      c.houseFundBalance = Math.round(((c.houseFundBalance ?? 0) + transfer) * 100) / 100;
      appendLedgerEntry(c, clock.totalDays, dateLabel, 'expense', 'House Fund', `Saved toward ${target.name}`, transfer);
      if (isNewGoal) {
        appendLifeLog(c, clock.totalDays, dateLabel, 'money', `Started House Fund for ${target.name} (${formatDelta(target.buyPrice)}, ~${estMonths} mo).`);
        recordSimEvent({
          simDay: clock.totalDays, dateLabel, category: 'housing', subType: 'house_fund_goal',
          subjectId: c.id, subjectKind: 'citizen', subjectName: c.name,
          summary: `${c.name} set House Fund goal: ${target.name} (${formatDelta(target.buyPrice)}, ~${estMonths} mo)`,
          detail: { houseId: target.id, targetPrice: target.buyPrice, estMonths, savePct: Math.round(savePct * 100) },
        });
      }
    }
  }
}
