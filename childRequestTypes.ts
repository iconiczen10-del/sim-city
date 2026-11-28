// childRequestTypes.ts — Data types for dependent child requests, IOUs, conditional tasks, and house savings funds

export type ChildRequestItemKey =
  | 'food_water'
  | 'medicine'
  | 'clothes'
  | 'household_appliance'
  | 'phone'
  | 'recreation';

export interface ChildIOURecord {
  id: string;
  parentId: string;
  parentName: string;
  itemLabel: string;
  amount: number;
  createdDay: number;
}

export interface PendingChildConditional {
  id: string;
  parentId: string;
  itemKey: ChildRequestItemKey;
  itemLabel: string;
  cost: number;
  isNeed: boolean;
  resolveDay: number;
  conditionText: string;
}

export interface ChildRefusalStreak {
  count: number;
  lastDay: number;
}

export interface HouseFundGoal {
  houseId: string;
  houseName: string;
  targetPrice: number;
  estMonths: number;
  startedDay: number;
  delayedUntilDay?: number;
}
