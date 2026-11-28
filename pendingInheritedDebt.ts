// pendingInheritedDebt.ts — Daily queue processor for Day+10 spouse inherited debt decisions

import { appendCompanyLedger } from './companyLedger';
import type { Company } from './companyTypes';
import type { SimClock } from './eventFactory';
import type { HousingState } from './housingTypes';
import { applySpouseFiveOptionChoice } from './pendingDebtChoice';
import type { Citizen, CityEvent } from './types';
import type { PendingInheritedDebt, VijBankState } from './vijBankTypes';

export function stepPendingInheritedDebtsDaily(params: {
  bank: VijBankState; vijCapital: Company | undefined; citizens: Citizen[]; housing: HousingState;
  clock: SimClock; dateLabel: string; events: CityEvent[];
}): void {
  const { bank, vijCapital, citizens, housing, clock, dateLabel, events } = params;
  const list = bank.pendingInheritedDebts;
  if (!list?.length) return;
  const byId = new Map(citizens.map((c) => [c.id, c]));
  const remaining: PendingInheritedDebt[] = [];

  for (const entry of list) {
    const heir = byId.get(entry.heirId);
    const loans = bank.loans.filter((l) => entry.loanIds.includes(l.id) && l.balance > 0 && l.status !== 'paid' && l.status !== 'written_off');
    if (loans.length === 0) continue;
    if (!heir || !heir.alive) {
      let wo = 0;
      for (const l of loans) {
        l.pendingTransfer = false;
        l.status = 'written_off';
        wo += l.balance;
        bank.totalDefaultsLoss = Math.round((bank.totalDefaultsLoss + l.balance) * 100) / 100;
      }
      if (vijCapital && wo > 0) {
        vijCapital.monthlyOtherCost = Math.round((vijCapital.monthlyOtherCost + wo) * 100) / 100;
        appendCompanyLedger(vijCapital, clock, dateLabel, {
          kind: 'outflow', category: 'loan_writeoff', label: 'Heir Deceased Write-Off',
          detail: `${entry.fromName}'s debt written off`, amount: wo, balanceAfter: vijCapital.cash,
        });
      }
      continue;
    }
    if (clock.totalDays < entry.dueDay) { remaining.push(entry); continue; }
    applySpouseFiveOptionChoice({ entry, loans, heir, bank, vijCapital, housing, allCitizens: citizens, clock, dateLabel, events });
  }
  bank.pendingInheritedDebts = remaining;
}
