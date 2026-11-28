// childRequestScoring.ts — Item specs and 10-option weighted parent response scorer for dependent child requests

import type { DecisionOption } from './citizenInspectorTypes';
import type { ChildRequestItemKey } from './childRequestTypes';
import { clamp } from './economy';
import { simRandFloat } from './rng';
import type { Citizen } from './types';

export interface ChildRequestCandidate {
  itemKey: ChildRequestItemKey;
  itemLabel: string;
  price: number;
  isNeed: boolean;
  reason: string;
}

export type ParentOptionId = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10;

export const PARENT_OPTION_LABELS: Record<ParentOptionId, string> = {
  1: 'Give in full',
  2: 'Give part',
  3: 'Buy it directly',
  4: 'Buy cheaper substitute',
  5: 'Share family stock',
  6: 'Delay until payday',
  7: 'Make it conditional',
  8: 'Lend as IOU',
  9: 'Refuse kindly',
  10: 'Refuse harshly / ignore',
};

export function scoreParentRequestOptions(params: {
  parent: Citizen;
  child: Citizen;
  req: ChildRequestCandidate;
  dependentsCount: number;
  canShareStock: boolean;
  canSubCheaper: boolean;
}): { chosenId: ParentOptionId; options: DecisionOption[] } {
  const { parent, child, req, dependentsCount, canShareStock, canSubCheaper } = params;
  const t = parent.traits;
  const reserve = 140 + dependentsCount * 45;
  const avail = parent.savings - reserve;
  const priceRatio = req.price / Math.max(1, avail);
  const stressDrag = parent.stress * 0.28;
  const affPull = (t.kindness * 0.42 + t.loyalty * 0.28 - t.thriftiness * 0.22);
  const needPush = req.isNeed ? 28 : -8;
  const affordFull = avail >= req.price;
  const affordHalf = avail >= Math.round(req.price * 0.45);
  const affordSub = canSubCheaper && avail >= Math.round(req.price * 0.55);

  const rawScores: Record<ParentOptionId, number> = {
    1: (affordFull ? 32 + affPull + needPush - priceRatio * 24 - stressDrag * 0.5 : -200),
    2: (affordHalf && child.savings >= req.price * 0.25 ? 24 + t.discipline * 0.25 + t.kindness * 0.2 + needPush * 0.6 - stressDrag * 0.3 : -200),
    3: (affordFull ? 28 + t.discipline * 0.3 + t.kindness * 0.25 + needPush * 0.9 - priceRatio * 20 : -200),
    4: (affordSub ? 20 + t.thriftiness * 0.42 + t.kindness * 0.12 + needPush * 0.4 - t.pride * 0.15 : -200),
    5: (canShareStock ? 36 + t.thriftiness * 0.35 + t.kindness * 0.22 + needPush * 0.7 : -200),
    6: 12 + (avail < req.price ? 26 : -6) + t.patience * 0.2 + t.thriftiness * 0.18 - (req.isNeed ? 12 : 0),
    7: 16 + t.discipline * 0.44 + (100 - t.impulsiveness) * 0.14 - (req.isNeed ? 8 : -10),
    8: (affordFull && !req.isNeed ? 14 : 6) + t.thriftiness * 0.24 + t.discipline * 0.22 + t.greed * 0.18 - t.kindness * 0.15,
    9: 18 + (avail < req.price ? 24 : 0) + t.kindness * 0.32 + t.thriftiness * 0.22 - needPush * 0.9 + dependentsCount * 4,
    10: 4 + stressDrag * 0.95 + t.greed * 0.32 - t.kindness * 0.55 - t.loyalty * 0.25 - needPush * 0.8 + (avail < 20 ? 18 : 0),
  };

  const entries = ([1, 2, 3, 4, 5, 6, 7, 8, 9, 10] as ParentOptionId[])
    .map((id) => ({
      id,
      score: Math.round(clamp(rawScores[id] + simRandFloat(-4, 4), -250, 150) * 10) / 10,
    }))
    .sort((a, b) => b.score - a.score);

  const chosenId = entries[0].id;
  const options: DecisionOption[] = entries.map((e) => ({
    label: PARENT_OPTION_LABELS[e.id],
    totalScore: e.score,
    chosen: e.id === chosenId,
    factors: [
      { label: 'Budget After Reserve', value: Math.round(avail >= req.price ? 20 : -20) },
      { label: req.isNeed ? 'Need Priority' : 'Want Discretionary', value: req.isNeed ? 18 : -6 },
      { label: 'Kindness / Discipline', value: Math.round((t.kindness + t.discipline - 100) * 0.25) },
    ],
  }));

  return { chosenId, options };
}
