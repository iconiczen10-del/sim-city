// monthlyCycle.ts — End-of-month company payroll, taxes, job market, citizen settlement, and treasury

import { repayChildIOUsAfter25 } from './childRequests';
import type { CompanyBoardState } from './boardTypes';
import { runCompanyMonthlyAI } from './companyAI';
import { runCompanyMonthEndFinances } from './companyPayroll';
import type { Company, CompanyVacancy, JobMarketEvent } from './companyTypes';
import { processElectricityMonthEnd } from './electricityBilling';
import type { ElectricityState } from './electricityTypes';
import { makeCityEvent, type SimClock } from './eventFactory';
import { formatDelta, formatMonthYear, formatSimDate } from './formatters';
import { processJobMarketMonthEnd } from './jobMarket';
import { stepMonthlyHouseFunds } from './housingFund';
import { processHousingMonthEnd } from './housingMonthly';
import type { HousingState } from './housingTypes';
import { getMartFloorManager } from './martManager';
import type { MartState } from './martTypes';
import { processLivingCitizenMonthEnd } from './monthlyCitizenStep';
import type { SharityState } from './sharityTypes';
import { recordSimEvent } from './recordsStore';
import type { Citizen, CityEvent, TierMovement } from './types';
import { processVijBankMonthEnd } from './vijBankEngine';
import type { VijBankState } from './vijBankTypes';

export function runCityMonthEnd(params: {
  citizens: Citizen[];
  companies: Company[];
  vacancies: CompanyVacancy[];
  jobEvents: JobMarketEvent[];
  treasury: number;
  mart: MartState;
  clock: SimClock;
  events: CityEvent[];
  boardState: CompanyBoardState;
  housing: HousingState;
  sharity: SharityState;
  electricity?: ElectricityState;
  bank?: VijBankState;
}): {
  citizens: Citizen[];
  vacancies: CompanyVacancy[];
  jobEvents: JobMarketEvent[];
  treasury: number;
  taxCollected: number;
  totalPayroll: number;
  businessTaxCollected: number;
  movements: TierMovement[];
} {
  const { citizens, companies, mart, clock, events, boardState, housing, sharity, electricity, bank } = params;
  let treasury = params.treasury;
  const dateLabel = formatSimDate(clock.day, clock.month, clock.year);
  let vacancies = [...params.vacancies];
  let jobEvents = [...params.jobEvents];

  const payrollRes = runCompanyMonthEndFinances({ companies, citizens, mart, jobEvents, clock, dateLabel, events, boardState, electricity });
  let taxCollected = 0;
  const movements: TierMovement[] = [];

  const paidCitizens = citizens.map((c) => {
    if (!c.alive) return c;
    const res = processLivingCitizenMonthEnd(c, payrollRes.citizenPayMap.get(c.id), clock, events, movements);
    taxCollected += res.taxPaid;
    return res.updated;
  });

  repayChildIOUsAfter25(paidCitizens, clock, dateLabel);
  stepMonthlyHouseFunds(paidCitizens, housing, clock, dateLabel);
  treasury = processHousingMonthEnd({ citizens: paidCitizens, housing, sharity, treasury, clock, dateLabel, events });
  const nextCitizens = paidCitizens;
  if (electricity) processElectricityMonthEnd({ electricity, housing, citizens: nextCitizens, companies, sharity, clock, dateLabel, events });
  if (bank) processVijBankMonthEnd({ bank, companies, citizens: nextCitizens, housing, sharity, clock, dateLabel, events });

  mart.monthlyRevenue = 0;
  mart.monthlyWholesaleSpend = 0;

  const hadMartLead = Boolean(getMartFloorManager(nextCitizens));
  runCompanyMonthlyAI({ companies, citizens: nextCitizens, vacancies, jobEvents, mart, clock, dateLabel, events });
  const jmRes = processJobMarketMonthEnd({ citizens: nextCitizens, companies, vacancies, jobEvents, clock, dateLabel, events });
  if (!hadMartLead && getMartFloorManager(nextCitizens)) {
    mart.managerPerformance = 65;
    mart.managerLowPerfMonths = 0;
    mart.panicFreezeDaysLeft = 0;
  }
  vacancies = jmRes.vacancies;
  jobEvents = jmRes.jobEvents;

  const nextTreasury = treasury + taxCollected + payrollRes.businessTaxCollected;
  const alive = nextCitizens.filter((c) => c.alive);
  const totalSavings = alive.reduce((acc, c) => acc + c.savings, 0);

  events.push(makeCityEvent(clock, 'month_summary', {
    type: 'system', title: `Month-End Summary (${formatMonthYear(clock.month, clock.year)})`,
    detail: `Income Tax +${formatDelta(taxCollected)} · Biz Tax +${formatDelta(payrollRes.businessTaxCollected)} · Payroll ${formatDelta(payrollRes.totalPayroll)} · Treasury ${formatDelta(nextTreasury)} · Savings ${formatDelta(totalSavings)}.`,
  }));
  recordSimEvent({
    simDay: clock.totalDays, dateLabel, category: 'city', subType: 'monthly_summary',
    subjectId: 'city', subjectKind: 'city', subjectName: 'City of Vij',
    summary: `Month ${clock.month} Y${clock.year}: Treasury ${formatDelta(nextTreasury)}, Payroll ${formatDelta(payrollRes.totalPayroll)}, Alive ${alive.length}, Tier shifts ${movements.length}`,
    detail: { month: clock.month, year: clock.year, taxCollected, businessTaxCollected: payrollRes.businessTaxCollected, totalPayroll: payrollRes.totalPayroll, treasury: nextTreasury, totalSavings, population: alive.length, homeless: alive.filter((c) => !c.homeId).length, tierMovements: movements.length },
  });

  return {
    citizens: nextCitizens,
    vacancies,
    jobEvents,
    treasury: nextTreasury,
    taxCollected,
    totalPayroll: payrollRes.totalPayroll,
    businessTaxCollected: payrollRes.businessTaxCollected,
    movements,
  };
}
