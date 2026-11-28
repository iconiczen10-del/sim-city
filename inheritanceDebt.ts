// inheritanceDebt.ts — Day-0 death debt handling: queue 10-day pending transfer for married spouse; immediate write-off otherwise

import { appendLifeLog } from './citizenLedger';
import { appendCompanyLedger } from './companyLedger';
import { makeCityEvent, type SimClock } from './eventFactory';
import { formatDelta } from './formatters';
import { recordSimEvent } from './recordsStore';
import { simIdSuffix } from './rng';
import type { Citizen, CityEvent, CityState } from './types';

export function settleDeceasedEstateAndDebt(params: {
  deceased: Citizen;
  initialEstate: number;
  spouse: Citizen | undefined;
  livingChildren: Citizen[];
  inheritedHouseIds?: string[];
  city: CityState;
  clock: SimClock;
  dateLabel: string;
  events: CityEvent[];
}): { remainingEstate: number } {
  const { deceased, initialEstate, spouse, inheritedHouseIds = [], city, clock, dateLabel, events } = params;
  const bank = city.bank;
  const vijCapital = city.companies.find((c) => c.id === 'vijcapital');
  if (!bank) return { remainingEstate: initialEstate };

  const activeLoans = bank.loans.filter(
    (l) => l.borrowerId === deceased.id && (l.status === 'active' || l.status === 'restructured' || l.status === 'defaulted') && l.balance > 0
  );
  if (activeLoans.length === 0) return { remainingEstate: initialEstate };

  const totalDebt = Math.round(activeLoans.reduce((s, l) => s + l.balance, 0) * 100) / 100;

  if (spouse && spouse.alive) {
    // Part 5A/5B: NEVER deduct on Day 0; queue 10-day transfer to surviving married spouse
    for (const loan of activeLoans) loan.pendingTransfer = true;
    const dueDay = clock.totalDays + 10;
    bank.pendingInheritedDebts = [
      ...(bank.pendingInheritedDebts ?? []),
      {
        id: `pdebt_${clock.totalDays}_${deceased.id}_${simIdSuffix()}`,
        fromId: deceased.id, fromName: deceased.name, heirId: spouse.id,
        loanIds: activeLoans.map((l) => l.id), inheritedHouseIds, deathDay: clock.totalDays, dueDay,
      },
    ];
    appendLifeLog(spouse, clock.totalDays, dateLabel, 'money', `Inherited full estate from ${deceased.name}; ${formatDelta(totalDebt)} debt scheduled for Day+10 review.`);
    events.push(makeCityEvent(clock, `inhq_${deceased.id}`, {
      type: 'inheritance', citizenId: spouse.id, citizenName: spouse.name, companyId: 'vijcapital',
      title: '10-Day Debt Notice for Spouse', detail: `${spouse.name} has 10 days before ${formatDelta(totalDebt)} of ${deceased.name}'s Vij Bank debt transfers for decision.`,
    }));
    recordSimEvent({
      simDay: clock.totalDays, dateLabel, category: 'companies', subType: 'inherited_debt_queued',
      subjectId: spouse.id, subjectKind: 'citizen', subjectName: spouse.name,
      summary: `Queued ${formatDelta(totalDebt)} debt from ${deceased.name} to spouse ${spouse.name} (due Day ${dueDay})`,
      detail: { totalDebt, loanCount: activeLoans.length, dueDay, inheritedHouseIds },
    });
    return { remainingEstate: initialEstate };
  }

  // Part 5C: No living married spouse — children NEVER inherit debt; Vij Bank absorbs full write-off
  let writeOff = 0;
  for (const loan of activeLoans) {
    writeOff += loan.balance;
    loan.pendingTransfer = false;
    loan.status = 'written_off';
    bank.totalDefaultsLoss = Math.round((bank.totalDefaultsLoss + loan.balance) * 100) / 100;
    if (vijCapital) {
      vijCapital.monthlyOtherCost = Math.round((vijCapital.monthlyOtherCost + loan.balance) * 100) / 100;
      appendCompanyLedger(vijCapital, clock, dateLabel, {
        kind: 'outflow', category: 'loan_writeoff', label: `Deceased Write-Off (${deceased.name})`,
        detail: 'No living married spouse; children exempt from debt', amount: loan.balance, balanceAfter: vijCapital.cash,
      });
    }
  }
  events.push(makeCityEvent(clock, `inhwo_${deceased.id}`, {
    type: 'inheritance', companyId: 'vijcapital', citizenId: deceased.id, citizenName: deceased.name,
    title: 'Estate Debt Written Off', detail: `Vij Bank wrote off ${formatDelta(writeOff)} debt after ${deceased.name} passed (children exempt).`,
  }));
  recordSimEvent({
    simDay: clock.totalDays, dateLabel, category: 'companies', subType: 'estate_debt_writeoff',
    subjectId: deceased.id, subjectKind: 'citizen', subjectName: deceased.name,
    summary: `Vij Bank wrote off ${formatDelta(writeOff)} for ${deceased.name} (no married spouse)`,
    detail: { writeOff, loanCount: activeLoans.length },
  });
  return { remainingEstate: initialEstate };
}
