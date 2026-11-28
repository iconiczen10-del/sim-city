// CitizenHousingTab.tsx — Citizen Housing tab: ownership/landlord/rent/arrears/search status, scores, utilities, history, evictions

import { CitizenElectricityAwarenessCard } from './CitizenElectricityAwarenessCard';
import { CitizenHousingHistory } from './CitizenHousingHistory';
import { CitizenHousingSatisfaction } from './CitizenHousingSatisfaction';
import { ElectricityLedgerCard } from './ElectricityLedgerCard';
import { formatDelta } from './formatters';
import { getHouseholdSummary } from './householdPool';
import { DISTRICTS, HOUSE_SPECS } from './housingCatalog';
import { getHouseMonthlyMaintenance, getTenantMonthlyRent, isHouseOwner } from './housingScores';
import type { Citizen, CityState } from './types';

interface CitizenHousingTabProps {
  citizen: Citizen;
  city: CityState;
  onSelectCitizen?: (id: string) => void;
}

export function CitizenHousingTab({ citizen, city, onSelectCitizen }: CitizenHousingTabProps) {
  const byCit = new Map(city.citizens.map((c) => [c.id, c]));
  const house = citizen.homeId ? city.housing.houses.find((h) => h.id === citizen.homeId) ?? null : null;
  const owner = house ? isHouseOwner(house, citizen.id) : false;
  const landlord = house && house.ownerId !== 'gov' && !owner ? byCit.get(house.ownerId) ?? null : null;
  const ownedHouses = city.housing.houses.filter((h) => isHouseOwner(h, citizen.id));
  const roommates = (citizen.roommateIds ?? []).map((id) => byCit.get(id)).filter((c): c is Citizen => Boolean(c));
  const pool = getHouseholdSummary(citizen, city.citizens, city.housing);
  const history = [...(citizen.housingHistory ?? [])].reverse();
  const evictions = [...(citizen.evictionRecords ?? [])].reverse();

  return (
    <div className="space-y-4 text-xs">
      <section className="bg-[#0c1220] border border-slate-800/80 rounded-md p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="font-display text-sm font-semibold text-slate-100">
              {house ? `${house.name} — ${HOUSE_SPECS[house.type].label}` : 'Currently Homeless'}
            </h3>
            {house && (
              <span className="font-mono text-[11px] px-2 py-0.5 rounded border border-slate-700 bg-[#090d16] text-slate-200">
                {house.coOwnerId === citizen.id ? 'Co-Owner' : owner ? 'Homeowner' : landlord ? (
                  <>Tenant ({onSelectCitizen ? <button type="button" onClick={() => onSelectCitizen(landlord.id)} className="text-amber-300 hover:underline cursor-pointer">{landlord.name}</button> : landlord.name})</>
                ) : 'Gov Tenant'}
              </span>
            )}
          </div>
          {house ? (
            <span className="font-mono tabular-nums text-amber-300">
              {DISTRICTS[house.district].label} · Cond {house.condition}/100 · {owner ? `Maint ${formatDelta(getHouseMonthlyMaintenance(house))}/mo` : `Rent ${formatDelta(getTenantMonthlyRent(house, byCit))}/mo`}
              {(citizen.rentArrearsMonths ?? 0) > 0 && <span className="text-rose-400 ml-2">({citizen.rentArrearsMonths}mo overdue)</span>}
            </span>
          ) : (
            <span className="font-mono tabular-nums text-rose-400 font-semibold">Homeless ({citizen.homelessDays ?? 0}d)</span>
          )}
        </div>

        {!house && (
          <div className="text-rose-300/90">
            Without shelter (Shelter 0 · Safety 20 · {citizen.seekingHousing ? 'Actively searching' : 'Waiting'}).
          </div>
        )}

        {house && (
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
            {(['comfort', 'space', 'noise', 'privacy', 'safety'] as const).map((k) => (
              <div key={k} className="bg-[#111827] border border-slate-800 rounded p-2">
                <div className="text-slate-400 capitalize">{k}</div>
                <div className="font-mono tabular-nums text-sm font-semibold text-slate-100 mt-0.5">{Math.round(house.scores[k])}</div>
              </div>
            ))}
          </div>
        )}

        {((citizen.houseFundBalance ?? 0) > 0 || citizen.houseFundGoal) && (
          <div className="flex flex-wrap items-center justify-between gap-2 text-sky-300 font-mono text-[11px] pt-2 border-t border-slate-800/60">
            <span>House Savings Fund{citizen.houseFundGoal ? ` (${citizen.houseFundGoal.houseName})` : ''}</span>
            <span>{formatDelta(citizen.houseFundBalance ?? 0)}{citizen.houseFundGoal ? ` / ${formatDelta(citizen.houseFundGoal.targetPrice)}` : ''}</span>
          </div>
        )}

        {roommates.length > 0 && (
          <div className="text-slate-400 pt-1 border-t border-slate-800/60">
            Roommates:{' '}
            {roommates.map((r, i) => (
              <span key={r.id}>
                <button type="button" onClick={() => onSelectCitizen?.(r.id)} className="text-amber-300 hover:underline cursor-pointer">{r.name}</button>
                {i < roommates.length - 1 ? ', ' : ''}
              </span>
            ))}
          </div>
        )}
      </section>

      {(pool.spouse || pool.dependents.length > 0) && (
        <section className="bg-[#0c1220] border border-cyan-500/30 rounded-md p-3.5 space-y-2">
          <div className="font-semibold text-cyan-300">
            Household Income &amp; Expense Pool ({pool.memberCount} members{pool.spouse ? ` · Spouse: ${pool.spouse.name}` : ''})
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            <div><div className="text-slate-400">Combined Gross</div><div className="font-mono text-emerald-300 font-semibold">{formatDelta(pool.combinedGrossPay)}/mo</div></div>
            <div><div className="text-slate-400">Combined Savings</div><div className="font-mono text-amber-300 font-semibold">{formatDelta(pool.combinedSavings)}</div></div>
            <div><div className="text-slate-400">Household Debt</div><div className="font-mono text-rose-300 font-semibold">{formatDelta(pool.combinedDebt)}</div></div>
            <div><div className="text-slate-400">Est. Monthly Outlay</div><div className="font-mono text-slate-100 font-semibold">{formatDelta(pool.estimatedMonthlyExpenses)}/mo</div></div>
          </div>
        </section>
      )}

      <CitizenHousingSatisfaction citizen={citizen} city={city} house={house} />
      <CitizenElectricityAwarenessCard citizen={citizen} city={city} />
      {house && <ElectricityLedgerCard title="Home Electricity Ledger" ledger={house.electricLedger} profile={house.usageProfile} tariff={city.electricity?.tariff} />}

      {ownedHouses.length > 0 && (
        <section className="bg-[#0c1220] border border-slate-800/80 rounded-md p-4 space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="font-display text-sm font-semibold text-slate-100">Owned Properties ({ownedHouses.length})</h3>
            <span className="font-mono tabular-nums text-emerald-300">Last rental income: {formatDelta(citizen.lastRentalIncome ?? 0)}/mo</span>
          </div>
          <div className="divide-y divide-slate-800/70">
            {ownedHouses.map((oh) => (
              <div key={oh.id} className="py-1.5 flex flex-wrap items-center justify-between gap-2">
                <span className="text-slate-200">{oh.name} · {DISTRICTS[oh.district].label} · {oh.occupantIds.length}/{oh.capacity} occupants</span>
                <span className="font-mono tabular-nums text-slate-400">Rent {formatDelta(oh.rentPrice)}/mo · Cond {oh.condition}</span>
              </div>
            ))}
          </div>
        </section>
      )}

      <CitizenHousingHistory history={history} evictions={evictions} />
    </div>
  );
}
