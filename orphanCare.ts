// orphanCare.ts — Immediate adult transition when ALL parents are dead (release trust, enable work, keep home)

import { recordConsequentialDecision } from './citizenDecisionOutcomes';
import { appendLedgerEntry, appendLifeLog } from './citizenLedger';
import { addCitizenMemory } from './citizenMemory';
import { makeCityEvent, type SimClock } from './eventFactory';
import { formatDelta } from './formatters';
import { isHouseOwner, syncCitizenHousingLinks } from './housingScores';
import { recordSimEvent } from './recordsStore';
import type { Citizen, CityEvent, CityState } from './types';

export function makeOrphanAdultImmediately(params: {
  orphan: Citizen;
  deceasedHomeId?: string | null;
  city: CityState;
  clock: SimClock;
  dateLabel: string;
  events: CityEvent[];
}): void {
  const { orphan, deceasedHomeId, city, clock, dateLabel, events } = params;
  if (!orphan.alive) return;
  const wasAlready = orphan.youngAdultPhase === 'independent' && orphan.orphanIndependent;

  // Release any legacy trustFund immediately into savings
  const legacyTrust = orphan.trustFund ?? 0;
  if (legacyTrust > 0) {
    orphan.savings = Math.round((orphan.savings + legacyTrust) * 100) / 100;
    orphan.trustFund = 0;
    appendLedgerEntry(orphan, clock.totalDays, dateLabel, 'income', 'Inheritance', 'Released trust fund upon orphan independence', legacyTrust);
  }

  orphan.youngAdultPhase = 'independent';
  orphan.orphanIndependent = true;
  orphan.guardianId = null;
  if (orphan.roleLevel === 'Unemployed') orphan.jobHunting = true;

  // Ensure orphan stays in inherited home or parents' rented lease, or shared sibling home
  const houses = city.housing.houses;
  const curHome = orphan.homeId ? houses.find((h) => h.id === orphan.homeId && !h.condemned) : undefined;
  const inheritedOwned = houses.find((h) => isHouseOwner(h, orphan.id) && !h.condemned);
  const parentLease = deceasedHomeId ? houses.find((h) => h.id === deceasedHomeId && !h.condemned) : undefined;
  if (!curHome) {
    const target = inheritedOwned ?? parentLease ?? houses.find((h) => !h.condemned && h.type === 'shared_room' && h.occupantIds.length < h.capacity);
    if (target) {
      for (const h of houses) h.occupantIds = h.occupantIds.filter((id) => id !== orphan.id);
      target.occupantIds.push(orphan.id);
      syncCitizenHousingLinks(city.citizens, houses, city.sharity);
    }
  } else if (inheritedOwned && curHome.id !== inheritedOwned.id && curHome.ownerId === 'gov') {
    for (const h of houses) h.occupantIds = h.occupantIds.filter((id) => id !== orphan.id);
    inheritedOwned.occupantIds.push(orphan.id);
    syncCitizenHousingLinks(city.citizens, houses, city.sharity);
  }

  if (wasAlready) return;
  addCitizenMemory(orphan, clock, dateLabel, 'orphan', 'Became an independent adult immediately after losing both parents.', -36);
  appendLifeLog(orphan, clock.totalDays, dateLabel, 'mood', 'Stepped into adult independence immediately after losing both parents; began job hunting.');
  recordConsequentialDecision({
    citizen: orphan, clock, dateLabel, kind: 'orphan_independence', category: 'family',
    title: 'Immediate Orphan Independence', chosenOption: 'Become Independent Adult & Seek Work', altOption: 'Wait Until 25',
    chosenReason: 'All parents passed away; emancipated immediately to keep home and earn income.',
    chosenFactors: [{ label: 'Survival Responsibility', value: 45 }], altFactors: [{ label: 'Youth Dependency', value: -20 }],
  });
  events.push(makeCityEvent(clock, `orphi_${orphan.id}`, {
    type: 'child-adult', citizenId: orphan.id, citizenName: orphan.name,
    title: 'Orphan Emancipated Immediately', detail: `${orphan.name} (age ${orphan.age}) became an independent adult after losing all parents.`,
  }));
  recordSimEvent({
    simDay: clock.totalDays, dateLabel, category: 'citizens', subType: 'orphan_independent',
    subjectId: orphan.id, subjectKind: 'citizen', subjectName: orphan.name,
    summary: `${orphan.name} (age ${orphan.age}) became independent adult immediately`,
    detail: { age: orphan.age, savings: orphan.savings, homeId: orphan.homeId },
  });
}

export function releaseMinorTrustFundAt25(child: Citizen, totalDay: number, dateLabel: string): void {
  const fund = child.trustFund ?? 0;
  if (fund <= 0) { child.guardianId = null; return; }
  child.savings = Math.round((child.savings + fund) * 100) / 100;
  child.trustFund = 0;
  child.guardianId = null;
  appendLedgerEntry(child, totalDay, dateLabel, 'income', 'Trust Fund', 'Age-25 inheritance trust released', fund);
  appendLifeLog(child, totalDay, dateLabel, 'money', `Received ${formatDelta(fund)} inheritance trust fund upon turning 25.`);
}
