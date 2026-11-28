// dailySimExtras.ts — Coordinates daily dependent-child requests, house fund emergencies, and shared house appliances

import { stepDependentChildRequestsDaily } from './childRequests';
import type { SimClock } from './eventFactory';
import { stepDailyHouseFundEmergencyChecks } from './housingFund';
import { stepSharedAppliancesDaily } from './sharedAppliancesEngine';
import type { CityEvent, CityState } from './types';

export function stepDailyCityUpgrades(
  city: CityState,
  clock: SimClock,
  dateLabel: string,
  events: CityEvent[]
): void {
  stepDailyHouseFundEmergencyChecks(city.citizens, clock, dateLabel);
  stepDependentChildRequestsDaily({
    citizens: city.citizens,
    housing: city.housing,
    mart: city.mart,
    sharity: city.sharity,
    clock,
    dateLabel,
    events,
  });
  stepSharedAppliancesDaily({
    housing: city.housing,
    citizens: city.citizens,
    mart: city.mart,
    sharity: city.sharity,
    clock,
    dateLabel,
    events,
  });
}
