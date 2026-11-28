// familyDeathInheritance.ts — Widowing, Day-0 estate/house inheritance, 10-day debt queue, and immediate orphan adulthood

import { applyEmotionPulse } from './citizenEmotions';
import { finalizeCitizenDeath } from './citizenHealthEvents';
import { appendLedgerEntry, appendLifeLog } from './citizenLedger';
import { addCitizenMemory } from './citizenMemory';
import { clamp } from './economy';
import type { SimClock } from './eventFactory';
import { formatDelta } from './formatters';
import { isHouseOwner, syncCitizenHousingLinks } from './housingScores';
import { settleDeceasedEstateAndDebt } from './inheritanceDebt';
import { openVacancy } from './jobScoring';
import { makeOrphanAdultImmediately } from './orphanCare';
import { recordSimEvent } from './recordsStore';
import { simRandInt } from './rng';
import type { Citizen, CityEvent, CityState, DeathCause } from './types';

export function applyFamilyEffectsOnDeath(params: {
  deceased: Citizen; estate: number; city: CityState; clock: SimClock; dateLabel: string; events: CityEvent[];
}): number {
  const { deceased, estate: rawEstate, city, clock, dateLabel, events } = params;
  const byId = new Map(city.citizens.map((c) => [c.id, c]));
  const prevHomeId = deceased.homeId;
  const partnerId = deceased.relationship?.stage === 'married' ? deceased.relationship.partnerId : null;
  const spouse = partnerId ? byId.get(partnerId) : undefined;
  const hasSpouse = Boolean(spouse && spouse.alive);
  const livingChildren = (deceased.childrenIds ?? [])
    .map((id) => byId.get(id))
    .filter((c): c is Citizen => Boolean(c && c.alive))
    .sort((a, b) => b.age - a.age);

  if (spouse && spouse.alive && spouse.relationship) {
    const griefDays = simRandInt(90, 180);
    spouse.relationship = {
      ...spouse.relationship, stage: 'widowed', partnerId: null, stageSinceDay: clock.totalDays,
      griefUntilDay: clock.totalDays + griefDays, lastBirthDayInMarriage: undefined, nextConceptionDay: undefined,
      conceptionRuleNote: undefined, pastSpouseIds: [...new Set([...spouse.relationship.pastSpouseIds, deceased.id])],
    };
    spouse.mood = Math.round(clamp(spouse.mood - 24, 0, 100) * 10) / 10;
    spouse.stress = Math.round(clamp(spouse.stress + 20, 0, 100) * 10) / 10;
    spouse.healthProfile.mental = Math.round(clamp(spouse.healthProfile.mental - 16, 0, 100) * 10) / 10;
    applyEmotionPulse(spouse.emotions, 'sadness', 42, `Lost spouse ${deceased.name}`, clock, dateLabel);
    applyEmotionPulse(spouse.emotions, 'loneliness', 36, `Widowed after losing ${deceased.name}`, clock, dateLabel);
    addCitizenMemory(spouse, clock, dateLabel, 'widowed', `Lost beloved spouse ${deceased.name}.`, -55);
    appendLifeLog(spouse, clock.totalDays, dateLabel, 'mood', `Widowed after ${deceased.name} passed away.`);
    recordSimEvent({
      simDay: clock.totalDays, dateLabel, category: 'citizens', subType: 'widowed',
      subjectId: spouse.id, subjectKind: 'citizen', subjectName: spouse.name,
      summary: `${spouse.name} became widowed after ${deceased.name} passed away (${griefDays}d mourning)`,
      detail: { spouseId: deceased.id, spouseName: deceased.name, griefUntilDay: clock.totalDays + griefDays },
    });
  }

  // Day 0 House & Savings Distribution (married spouse gets everything on Day 0; otherwise children any age)
  const ownedHouses = city.housing.houses.filter((h) => isHouseOwner(h, deceased.id));
  const heirs: Citizen[] = hasSpouse && spouse ? [spouse] : livingChildren;
  const inheritedHouseIds: string[] = [];

  if (heirs.length > 0) {
    ownedHouses.forEach((h, idx) => {
      const heir = heirs[idx % heirs.length];
      if (h.ownerId === deceased.id) h.ownerId = hasSpouse && spouse ? spouse.id : heir.id;
      if (h.coOwnerId === deceased.id) h.coOwnerId = null;
      if (!hasSpouse) h.coOwnerId = null;
      h.forSale = false; // sharedAppliances stay on h intact
      inheritedHouseIds.push(h.id);
      appendLifeLog(heir, clock.totalDays, dateLabel, 'money', `Inherited ${h.name} from ${deceased.name}.`);
    });
    if (rawEstate > 0) {
      const share = Math.floor(rawEstate / heirs.length);
      let rem = rawEstate - share * heirs.length;
      for (const heir of heirs) {
        const amt = share + (rem-- > 0 ? 1 : 0);
        if (amt <= 0) continue;
        heir.savings = Math.round((heir.savings + amt) * 100) / 100;
        appendLedgerEntry(heir, clock.totalDays, dateLabel, 'income', 'Inheritance', `Estate from ${deceased.name}`, amt);
        appendLifeLog(heir, clock.totalDays, dateLabel, 'money', `Inherited ${formatDelta(amt)} from ${deceased.name}.`);
      }
    }
    recordSimEvent({
      simDay: clock.totalDays, dateLabel, category: 'citizens', subType: 'inheritance',
      subjectId: deceased.id, subjectKind: 'citizen', subjectName: deceased.name,
      summary: `${deceased.name}'s estate (${formatDelta(rawEstate)}) & ${ownedHouses.length} house(s) inherited by ${heirs.map((h) => h.name).join(', ')}`,
      detail: { estate: rawEstate, houseCount: ownedHouses.length, heirIds: heirs.map((h) => h.id) },
    });
  }

  // Part 5B/5C: Queue 10-day spouse debt transfer OR immediately write off debt (children never inherit debt)
  settleDeceasedEstateAndDebt({
    deceased, initialEstate: rawEstate, spouse: hasSpouse ? spouse : undefined,
    livingChildren, inheritedHouseIds, city, clock, dateLabel, events,
  });

  // Part 5D: Children become adult immediately if ALL parents are dead & not cared by surviving married spouse
  for (const ch of livingChildren) {
    if (ch.age >= 25 || ch.youngAdultPhase !== 'dependent_youth') continue;
    const anyParentAlive = (ch.parentIds ?? []).some((pid) => pid !== deceased.id && Boolean(byId.get(pid)?.alive));
    if (!anyParentAlive && !hasSpouse) {
      makeOrphanAdultImmediately({ orphan: ch, deceasedHomeId: prevHomeId, city, clock, dateLabel, events });
    }
  }
  syncCitizenHousingLinks(city.citizens, city.housing.houses, city.sharity);
  return heirs.length > 0 ? 0 : rawEstate;
}

export function killCitizenWithFamily(params: {
  citizen: Citizen; cause: DeathCause; city: CityState; clock: SimClock; dateLabel: string; events: CityEvent[];
}): number {
  const { citizen, cause, city, clock, dateLabel, events } = params;
  const prevEmp = citizen.employerId, prevRole = citizen.roleLevel;
  const estate = finalizeCitizenDeath(citizen, clock, dateLabel, events, cause);
  if (prevEmp && prevRole !== 'Unemployed' && prevRole !== 'Retired') {
    const comp = city.companies.find((co) => co.id === prevEmp);
    if (comp) openVacancy(city.vacancies, comp, prevRole, `${citizen.name} passed away`, clock, dateLabel, comp.id === 'gjelectricity' ? citizen.gjJobTitle : undefined, comp.id === 'vijcapital' ? citizen.bankJobTitle : undefined);
  }
  citizen.employerId = null; citizen.bossId = null; citizen.gjJobTitle = undefined; citizen.bankJobTitle = undefined;
  const node = city.family?.nodes[citizen.id];
  if (node) node.alive = false;
  return applyFamilyEffectsOnDeath({ deceased: citizen, estate, city, clock, dateLabel, events });
}
