// pendingDebtChoice.ts — Execute spouse's Day+10 5-option voluntary settlement for inherited loans

import { recordConsequentialDecision } from './citizenDecisionOutcomes';
import { appendLedgerEntry, appendLifeLog } from './citizenLedger';
import { addCitizenMemory } from './citizenMemory';
import { appendCompanyLedger } from './companyLedger';
import type { Company } from './companyTypes';
import { clamp } from './economy';
import { makeCityEvent, type SimClock } from './eventFactory';
import { formatDelta } from './formatters';
import { HOUSE_SPECS } from './housingCatalog';
import type { HousingState } from './housingTypes';
import { recordSimEvent } from './recordsStore';
import { simRandFloat } from './rng';
import type { Citizen, CityEvent } from './types';
import { BANK_PERSONALITIES, LOAN_LABELS } from './vijBankCatalogHelper';
import { syncCitizenDebtMetrics } from './vijBankCredit';
import { ensureCitizenDebtProfile } from './vijBankSetup';
import type { BankLoan, PendingInheritedDebt, VijBankState } from './vijBankTypes';

function liquidateHeirAssets(heir: Citizen, houseIds: string[], housing: HousingState): { total: number; soldLabels: string[] } {
  let total = 0;
  const soldLabels: string[] = [];
  for (const hid of houseIds) {
    const h = housing.houses.find((x) => x.id === hid && x.ownerId === heir.id);
    if (!h) continue;
    const base = h.originalBuyPrice ?? h.buyPrice ?? HOUSE_SPECS[h.type].baseBuyPrice ?? 15000;
    const val = Math.round(base * clamp(0.6 + h.condition * 0.004, 0.55, 1.05));
    h.ownerId = 'gov'; h.coOwnerId = null; h.forSale = h.type !== 'shared_room' && !h.condemned;
    total += val; soldLabels.push(`${h.name} (∆${val})`);
  }
  if (heir.inventory.electronics?.length) {
    let eVal = 0;
    for (const item of heir.inventory.electronics) eVal += Math.round(item.purchasePrice * 0.42);
    if (eVal > 0) { total += eVal; soldLabels.push(`electronics (∆${eVal})`); heir.inventory.electronics = []; }
  }
  return { total, soldLabels };
}

export function applySpouseFiveOptionChoice(params: {
  entry: PendingInheritedDebt; loans: BankLoan[]; heir: Citizen; bank: VijBankState;
  vijCapital: Company | undefined; housing: HousingState; allCitizens: Citizen[]; clock: SimClock; dateLabel: string; events: CityEvent[];
}): void {
  const { entry, loans, heir, bank, vijCapital, housing, allCitizens, clock, dateLabel, events } = params;
  const prof = ensureCitizenDebtProfile(heir);
  const spec = BANK_PERSONALITIES[bank.personality];
  const totalDebt = Math.round(loans.reduce((s, l) => s + l.balance, 0) * 100) / 100;
  const hasAssets = entry.inheritedHouseIds.some((id) => housing.houses.some((h) => h.id === id && h.ownerId === heir.id)) || (heir.inventory.electronics?.length ?? 0) > 0;
  const t = heir.traits;
  const duty = t.honesty * 0.4 + t.loyalty * 0.35 + t.discipline * 0.25;

  const scores = {
    pay_full: (heir.savings >= totalDebt + 80 ? 38 + duty * 0.35 : -250) + simRandFloat(-3, 3),
    pay_part_restructure: (heir.savings >= 160 ? 30 + duty * 0.3 - t.greed * 0.15 : -200) + simRandFloat(-3, 3),
    negotiate: 28 + t.thriftiness * 0.3 + t.discipline * 0.2 + (spec.harshness < 60 ? 12 : -4) + simRandFloat(-3, 3),
    sell_assets: (hasAssets ? 24 + (heir.savings < totalDebt * 0.5 ? 20 : -6) + t.honesty * 0.2 : -250) + simRandFloat(-3, 3),
    refuse_walk: 14 + t.greed * 0.3 + (heir.savings < 250 ? 22 : 0) - duty * 0.38 + simRandFloat(-3, 3),
  };
  const chosen = (Object.entries(scores) as [keyof typeof scores, number][]).sort((a, b) => b[1] - a[1])[0][0];

  for (const loan of loans) {
    loan.pendingTransfer = false; loan.originalBorrowerId = entry.fromId;
    loan.borrowerId = heir.id; loan.borrowerName = heir.name;
    loan.inheritedFromId = entry.fromId; loan.inheritedFromName = entry.fromName;
  }

  let optLabel = '';
  if (chosen === 'pay_full') {
    optLabel = 'Pay in full from savings';
    heir.savings = Math.round((heir.savings - totalDebt) * 100) / 100;
    for (const l of loans) { l.heirAction = 'accepted'; l.balance = 0; l.status = 'paid'; }
    if (vijCapital) { vijCapital.cash = Math.round((vijCapital.cash + totalDebt) * 100) / 100; bank.totalRepaid += totalDebt; appendCompanyLedger(vijCapital, clock, dateLabel, { kind: 'inflow', category: 'loan_repayment', label: `Inherited Debt Paid (${heir.name})`, detail: `From ${entry.fromName}`, amount: totalDebt, balanceAfter: vijCapital.cash }); }
    appendLedgerEntry(heir, clock.totalDays, dateLabel, 'expense', 'Inherited Debt', `Paid ${entry.fromName}'s loans in full`, totalDebt);
  } else if (chosen === 'pay_part_restructure') {
    optLabel = 'Pay part & restructure';
    const pool = Math.round(heir.savings * 0.5);
    let rem = pool;
    heir.savings = Math.round((heir.savings - pool) * 100) / 100;
    for (const l of loans) {
      const p = Math.min(rem, l.balance); rem -= p; l.balance = Math.round((l.balance - p) * 100) / 100;
      l.heirAction = 'accepted';
      if (l.balance <= 1) { l.balance = 0; l.status = 'paid'; }
      else { l.monthsRemaining = Math.min(24, Math.max(4, l.monthsRemaining + 4)); l.monthlyInstallment = Math.round((l.balance / l.monthsRemaining) * 100) / 100; l.status = 'restructured'; }
    }
    const paid = pool - rem;
    if (vijCapital && paid > 0) { vijCapital.cash = Math.round((vijCapital.cash + paid) * 100) / 100; bank.totalRepaid += paid; }
    appendLedgerEntry(heir, clock.totalDays, dateLabel, 'expense', 'Inherited Debt', `Partial payment on ${entry.fromName}'s debt`, paid);
  } else if (chosen === 'negotiate') {
    optLabel = 'Negotiate reduced balance';
    const cutPct = bank.personality === 'community_banker' ? 0.4 : bank.personality === 'prudent_guardian' ? 0.25 : bank.personality === 'predator' ? 0 : 0.12;
    for (const l of loans) {
      const cut = Math.round(l.balance * cutPct * 100) / 100;
      l.balance = Math.max(0, Math.round((l.balance - cut) * 100) / 100);
      l.monthsRemaining = Math.min(24, l.monthsRemaining + 4);
      l.monthlyInstallment = Math.round((l.balance / Math.max(1, l.monthsRemaining)) * 100) / 100;
      l.status = 'restructured'; l.heirAction = 'negotiated';
      if (cut > 0) bank.totalDefaultsLoss = Math.round((bank.totalDefaultsLoss + cut) * 100) / 100;
    }
  } else if (chosen === 'sell_assets') {
    optLabel = 'Sell inherited assets';
    const sold = liquidateHeirAssets(heir, entry.inheritedHouseIds, housing);
    let pool = sold.total;
    let paid = 0;
    for (const l of loans) {
      const p = Math.min(pool, l.balance); pool -= p; paid += p; l.balance = Math.round((l.balance - p) * 100) / 100;
      l.heirAction = 'accepted';
      if (l.balance <= 1) { l.balance = 0; l.status = 'paid'; }
      else { l.status = 'restructured'; l.monthsRemaining = Math.min(24, l.monthsRemaining + 4); l.monthlyInstallment = Math.round((l.balance / l.monthsRemaining) * 100) / 100; }
    }
    if (pool > 0) heir.savings = Math.round((heir.savings + pool) * 100) / 100;
    if (vijCapital && paid > 0) { vijCapital.cash = Math.round((vijCapital.cash + paid) * 100) / 100; bank.totalRepaid += paid; }
    appendLifeLog(heir, clock.totalDays, dateLabel, 'money', `Liquidated ${sold.soldLabels.join(', ') || 'assets'} to settle ${entry.fromName}'s debt.`);
  } else {
    optLabel = 'Refuse & walk away';
    heir.respect = Math.round(clamp(heir.respect - 9, 0, 100) * 10) / 10;
    heir.socialReputation = Math.round(clamp(heir.socialReputation - 8, 0, 100));
    for (const l of loans) {
      l.heirAction = 'refused';
      if (spec.harshness >= 70) { l.status = 'defaulted'; prof.garnishmentPct = Math.max(prof.garnishmentPct, bank.personality === 'predator' ? 25 : 15); }
      else if (spec.harshness <= 30) { const forg = Math.round(l.balance * 0.5 * 100) / 100; l.balance = Math.round((l.balance - forg) * 100) / 100; bank.totalDefaultsLoss = Math.round((bank.totalDefaultsLoss + forg) * 100) / 100; }
      else l.status = 'refused_heir';
    }
  }

  heir.inheritedDebtNote = `${optLabel}: ${formatDelta(totalDebt)} from ${entry.fromName}`;
  addCitizenMemory(heir, clock, dateLabel, 'inherited_debt', `${heir.inheritedDebtNote}.`, -26);
  appendLifeLog(heir, clock.totalDays, dateLabel, 'money', `Day+10 inherited debt decision (${entry.fromName}): ${optLabel}.`);
  recordConsequentialDecision({
    citizen: heir, clock, dateLabel, kind: 'inherited_debt_choice', category: 'family',
    title: `Settle ${entry.fromName}'s Debt (Day 10)`, chosenOption: optLabel, altOption: 'Refuse Debt',
    chosenReason: `10-day inherited debt review (${LOAN_LABELS[loans[0].type]}, total ${formatDelta(totalDebt)}, ${spec.label}).`,
    chosenFactors: [{ label: 'Duty & Loyalty', value: Math.round(duty * 0.35) }], altFactors: [{ label: 'Debt Burden', value: 22 }],
  });
  events.push(makeCityEvent(clock, `inhd10_${entry.id}`, { type: 'inheritance', citizenId: heir.id, citizenName: heir.name, companyId: 'vijcapital', title: 'Spouse Settled Inherited Debt', detail: `${heir.name} chose "${optLabel}" on ${formatDelta(totalDebt)} from ${entry.fromName}.` }));
  recordSimEvent({ simDay: clock.totalDays, dateLabel, category: 'companies', subType: 'inherited_debt_day10', subjectId: heir.id, subjectKind: 'citizen', subjectName: heir.name, summary: `${heir.name} chose "${optLabel}" (${formatDelta(totalDebt)})`, detail: { fromId: entry.fromId, totalDebt, choice: chosen } });
  syncCitizenDebtMetrics(heir, bank.loans, allCitizens, bank);
}
