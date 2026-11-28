// citizenStress.ts — Daily citizen stress (0-100), signed stress breakdown, and mood/health impact

import type { SignedFactor } from './citizenInspectorTypes';
import { getMemorySignals } from './citizenMemory';
import { calculateFixedMonthlyCosts, clamp } from './economy';
import { estimateMonthlyShoppingCost } from './standards';
import type { Citizen } from './types';

function r1(n: number): number {
  return Math.round(n * 10) / 10;
}

export function buildStressFactors(citizen: Citizen, allCitizens?: Citizen[]): {
  targetStress: number;
  factors: SignedFactor[];
} {
  const fixed = calculateFixedMonthlyCosts(citizen.homeType).total;
  const estMonthly = fixed + estimateMonthlyShoppingCost(citizen.standards);
  const monthsSaved = estMonthly > 0 ? citizen.savings / estMonthly : 0;
  const mem = getMemorySignals(citizen);

  const factors: SignedFactor[] = [];
  factors.push({ label: 'Baseline Vigilance', value: 14 });

  if (citizen.hunger < 25) factors.push({ label: 'Severe Hunger', value: 24 });
  else if (citizen.hunger < 55) factors.push({ label: 'Low Food / Hunger', value: 11 });

  if (citizen.thirst < 25) factors.push({ label: 'Severe Dehydration', value: 28 });
  else if (citizen.thirst < 55) factors.push({ label: 'Thirst Deficit', value: 13 });

  if (citizen.health < 50) factors.push({ label: 'Poor Health / Illness', value: 16 });
  else if (citizen.health < 75) factors.push({ label: 'Health Strain', value: 7 });

  const hasLivingParent = citizen.youngAdultPhase === 'dependent_youth' && (
    allCitizens
      ? (citizen.parentIds ?? []).some((id) => allCitizens.some((p) => p.id === id && p.alive))
      : (citizen.parentIds ?? []).length > 0 && !citizen.orphanIndependent
  );

  if (!hasLivingParent) {
    if (monthsSaved < 0.25) factors.push({ label: 'Critically Low Savings', value: 18 });
    else if (monthsSaved < 1) factors.push({ label: 'Thin Savings Cushion', value: 9 });
    else if (monthsSaved >= 3) factors.push({ label: 'Financial Security', value: -7 });

    if (citizen.roleLevel === 'Unemployed') {
      factors.push({ label: 'Unemployment Worry', value: 10 });
    }
  }

  const memStress = clamp(mem.negWeight * 0.14, 0, 24);
  if (memStress >= 1) {
    factors.push({ label: 'Painful Memories', value: r1(memStress) });
  }

  const posRelief = clamp(mem.posWeight * 0.12, 0, 12);
  if (posRelief >= 1) {
    factors.push({ label: 'Positive Memories Relief', value: r1(-posRelief) });
  }

  if (citizen.standards.food >= 3 && citizen.hunger > 65 && citizen.thirst > 65) {
    const stdRelief = citizen.standards.food >= 4 ? -7 : -4;
    factors.push({ label: 'Good Daily Living Relief', value: stdRelief });
  }

  const discBuffer = (citizen.traits.discipline - 50) * -0.08;
  if (Math.abs(discBuffer) >= 0.5) {
    factors.push({ label: 'Discipline Composure', value: r1(discBuffer) });
  }

  if (citizen.needs?.energy?.value < 40) factors.push({ label: 'Fatigue / Low Energy', value: r1((40 - citizen.needs.energy.value) * 0.35) });
  if (citizen.needs?.safety?.value < 45) factors.push({ label: 'Low Safety Worry', value: r1((45 - citizen.needs.safety.value) * 0.3) });
  if (citizen.needs?.fun?.value < 32) factors.push({ label: 'Lack of Recreation', value: 4 });

  for (const sl of citizen.sharityStressLines ?? []) {
    if (Math.abs(sl.value) >= 0.2) factors.push({ label: sl.label, value: r1(sl.value) });
  }

  const rawTarget = factors.reduce((s, f) => s + f.value, 0);
  const targetStress = clamp(rawTarget, 2, 98);
  return { targetStress, factors };
}

export function stepDailyStress(
  citizen: Citizen,
  immediateShock = 0,
  allCitizens?: Citizen[]
): { stress: number; breakdown: SignedFactor[] } {
  const goodDayBoost = citizen.mood >= 62 ? 0.85 : 1;
  if (Array.isArray(citizen.sharityStressLines)) {
    citizen.sharityStressLines = citizen.sharityStressLines
      .map((l) => ({ ...l, value: r1(l.value * l.decayRate * (l.value > 0 ? goodDayBoost : 1)) }))
      .filter((l) => Math.abs(l.value) >= 0.25);
  }
  const { targetStress, factors } = buildStressFactors(citizen, allCitizens);
  const resRecover = 1 + (citizen.traits.resilience - 50) * 0.004;
  const driftRate = targetStress > citizen.stress ? 0.22 / resRecover : 0.12 * resRecover;
  const nextStress = r1(clamp(citizen.stress + (targetStress - citizen.stress) * driftRate + immediateShock, 0, 100));

  const factorSum = factors.reduce((s, f) => s + f.value, 0);
  const diff = r1(nextStress - factorSum);
  const finalFactors = Math.abs(diff) >= 0.1
    ? [...factors, { label: 'Daily Recovery / Momentum', value: diff }]
    : factors;

  return { stress: nextStress, breakdown: finalFactors };
}

export function getStressMoodPenalty(stress: number): number {
  if (stress >= 75) return -16;
  if (stress >= 55) return -10;
  if (stress >= 35) return -4;
  return 0;
}

export function getStressHealthDrain(stress: number): number {
  if (stress >= 85) return 2.2;
  if (stress >= 70) return 1.1;
  if (stress >= 58) return 0.4;
  return 0;
}
