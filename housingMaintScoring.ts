// housingMaintScoring.ts — Compute scaled maintenance costs/gains and weighted 10-option owner scores

import type { DecisionOption } from './citizenInspectorTypes';
import { clamp } from './economy';
import {
  HOUSE_MAINTENANCE_OPTIONS, HOUSE_TYPE_MAINT_SCALE, MAINT_CONDITION_THRESHOLD, MAX_HOUSE_MAINT_COST,
} from './housingCatalog';
import type { House } from './housingTypes';
import { simRandFloat } from './rng';
import { getAffinity } from './sharityAffinity';
import type { SharityState } from './sharityTypes';
import type { Citizen } from './types';

export interface EvaluatedMaintOption {
  id: number;
  label: string;
  cost: number;
  ownerShare: number;
  condGain: number;
  score: number;
  contributors: Citizen[];
}

export function evaluateHouseMaintenanceOptions(params: {
  house: House;
  owner: Citizen;
  occupants: Citizen[];
  sharity?: SharityState;
}): { chosen: EvaluatedMaintOption; decisionOptions: DecisionOption[] } {
  const { house, owner, occupants, sharity } = params;
  const t = owner.traits;
  const scale = HOUSE_TYPE_MAINT_SCALE[house.type] ?? 1.0;
  const negDiscount = t.thriftiness >= 60 || t.discipline >= 65
    ? clamp(1 - ((t.thriftiness - 45) * 0.002 + (t.discipline - 45) * 0.001), 0.85, 1.0)
    : 1.0;
  const reserve = 150 + (owner.childrenIds?.length ?? 0) * 40;
  const avail = Math.max(0, owner.savings - reserve);
  const needsUrgent = house.condition < MAINT_CONDITION_THRESHOLD;
  const veryPoor = house.condition < 40;

  const consentingPeers = occupants.filter(
    (m) => m.id !== owner.id && m.youngAdultPhase !== 'dependent_youth'
      && m.savings >= 180 && ((sharity ? getAffinity(sharity, m.id, owner.id) >= 20 : true) || m.traits.kindness >= 55)
  );

  const skillFactor = clamp((owner.skill + owner.health) / 140, 0.55, 1.35);
  const priced: EvaluatedMaintOption[] = HOUSE_MAINTENANCE_OPTIONS.map((spec) => {
    const rawMid = (spec.costRange[0] + spec.costRange[1]) * 0.5 + simRandFloat(-0.2, 0.2) * (spec.costRange[1] - spec.costRange[0]);
    let cost = spec.costRange[1] === 0 ? 0 : Math.round(clamp(rawMid * scale * negDiscount, spec.costRange[0] * 0.7, MAX_HOUSE_MAINT_COST));
    if (spec.id === 2) cost = Math.round(clamp(cost / skillFactor, 20, 150));
    const contributors = spec.id === 5 ? consentingPeers : [];
    const ownerShare = spec.id === 5 && contributors.length > 0 ? Math.round(cost / (contributors.length + 1)) : cost;
    const condGain = spec.id === 2
      ? Math.round(clamp(2 + skillFactor * 2.8, 2, 6))
      : Math.round((spec.condGainRange[0] + spec.condGainRange[1]) / 2);

    const canAfford = ownerShare === 0 || avail >= ownerShare;
    let s = -400;
    if (canAfford) {
      if (spec.id === 1) s = (needsUrgent ? -12 : 24) + (avail < 120 ? 32 : 0) - t.neatness * 0.25 - t.discipline * 0.2;
      else if (spec.id === 2) s = (needsUrgent ? 22 : 12) + owner.skill * 0.22 + (owner.needs?.energy?.value ?? 60) * 0.16 + t.thriftiness * 0.24 - t.pride * 0.16;
      else if (spec.id === 3) s = (needsUrgent ? 18 : 16) + t.thriftiness * 0.22 - t.impulsiveness * 0.1;
      else if (spec.id === 4) s = (needsUrgent ? 28 : 8) + t.discipline * 0.22 + t.neatness * 0.18;
      else if (spec.id === 5) s = contributors.length > 0 ? (needsUrgent ? 34 : 10) + t.sociability * 0.25 + t.thriftiness * 0.15 : -400;
      else if (spec.id === 6) s = (needsUrgent ? 32 : 4) + t.neatness * 0.22 + t.pride * 0.16 - t.thriftiness * 0.15;
      else if (spec.id === 7) s = (veryPoor ? 38 : needsUrgent ? 20 : -6) + t.pride * 0.24 + t.neatness * 0.2 - t.thriftiness * 0.22;
      else if (spec.id === 8) s = (veryPoor && avail < 400 ? 44 : 2) + (house.occupantIds.length < house.capacity ? 16 : -25) + t.thriftiness * 0.15;
      else if (spec.id === 9) s = (house.condition >= 55 && avail >= ownerShare * 1.4 ? 14 : -10) + t.pride * 0.34 + t.impulsiveness * 0.2 + t.ambition * 0.2 - t.thriftiness * 0.32;
      else if (spec.id === 10) s = (veryPoor && avail < 250 ? 48 : -22) + (owner.savings < 250 ? 28 : -15) - t.pride * 0.2;
    }
    return { id: spec.id, label: spec.label, cost, ownerShare, condGain, score: Math.round((s + simRandFloat(-4, 4)) * 10) / 10, contributors };
  });

  const sorted = [...priced].sort((a, b) => b.score - a.score);
  const chosen = sorted[0];
  const decisionOptions: DecisionOption[] = sorted.map((o) => ({
    label: `${o.label}${o.ownerShare > 0 ? ` (∆${o.ownerShare})` : ''}`,
    totalScore: o.score,
    chosen: o.id === chosen.id,
    factors: [
      { label: 'House Condition', value: Math.round((house.condition - 60) * 0.3) },
      { label: 'Affordable Savings', value: o.ownerShare <= avail ? 18 : -50 },
    ],
  }));
  return { chosen, decisionOptions };
}
