// CitizenFinancials.tsx — Fixed monthly costs, estimated Mart spending, house fund, and parental IOUs

import { FIXED_NON_RENT_COSTS } from './constants';
import { calculateFixedMonthlyCosts } from './economy';
import { formatDelta, formatSignedDelta, HOME_LABELS } from './formatters';
import { estimateMonthlyShoppingCost } from './standards';
import type { Citizen } from './types';

interface CitizenFinancialsProps {
  citizen: Citizen;
}

export function CitizenFinancials({ citizen }: CitizenFinancialsProps) {
  const netPay = citizen.lastGrossPay - citizen.lastTax;
  const fixed = calculateFixedMonthlyCosts(citizen.homeType);
  const estMartSpend = estimateMonthlyShoppingCost(citizen.standards);
  const estMonthlyBalance = netPay - fixed.total - estMartSpend;

  return (
    <div className="bg-[#0c1220] border border-slate-800/80 rounded-md p-4 space-y-2">
      <div className="text-xs font-semibold text-slate-200 mb-2">Monthly Budget &amp; Fixed Costs</div>
      <div className="flex justify-between text-xs">
        <span className="text-slate-400">Gross Monthly Pay</span>
        <span className="font-mono tabular-nums text-slate-100">{formatDelta(citizen.lastGrossPay)}</span>
      </div>
      <div className="flex justify-between text-xs">
        <span className="text-slate-400">Income Tax (Marginal)</span>
        <span className="font-mono tabular-nums text-rose-300">-{formatDelta(citizen.lastTax)}</span>
      </div>
      <div className="flex justify-between text-xs pt-1 border-t border-slate-800/70">
        <span className="text-slate-300">Net Monthly Income</span>
        <span className="font-mono tabular-nums font-medium text-slate-100">{formatDelta(netPay)}</span>
      </div>
      <div className="flex justify-between text-xs">
        <span className="text-slate-400">Rent ({HOME_LABELS[citizen.homeType]})</span>
        <span className="font-mono tabular-nums text-slate-300">-{formatDelta(fixed.rent)}</span>
      </div>
      <div className="flex justify-between text-xs">
        <span className="text-slate-400">Utilities, Transport, Health, Net</span>
        <span className="font-mono tabular-nums text-slate-300">-{formatDelta(FIXED_NON_RENT_COSTS.total)}</span>
      </div>
      <div className="flex justify-between text-xs">
        <span className="text-slate-400">Est. Vij Mart Living Spend</span>
        <span className="font-mono tabular-nums text-slate-300">-{formatDelta(estMartSpend)}</span>
      </div>
      {citizen.rentArrears > 0 && (
        <div className="flex justify-between text-xs">
          <span className="text-rose-300">Unpaid Rent Arrears</span>
          <span className="font-mono tabular-nums text-rose-300">{formatDelta(citizen.rentArrears)}</span>
        </div>
      )}
      {((citizen.houseFundBalance ?? 0) > 0 || citizen.houseFundGoal) && (
        <div className="flex justify-between text-xs">
          <span className="text-sky-300">House Savings Fund</span>
          <span className="font-mono tabular-nums text-sky-300">
            {formatDelta(citizen.houseFundBalance ?? 0)}{citizen.houseFundGoal ? ` / ${formatDelta(citizen.houseFundGoal.targetPrice)}` : ''}
          </span>
        </div>
      )}
      {(citizen.childIOUs ?? []).filter((i) => i.amount > 0).length > 0 && (
        <div className="flex justify-between text-xs">
          <span className="text-amber-300">Parental IOUs Owed</span>
          <span className="font-mono tabular-nums text-amber-300">
            {formatDelta((citizen.childIOUs ?? []).reduce((s, i) => s + i.amount, 0))}
          </span>
        </div>
      )}
      <div className="flex justify-between text-xs pt-1.5 border-t border-slate-800">
        <span className="font-medium text-slate-200">Est. Net Monthly Surplus</span>
        <span className={`font-mono tabular-nums font-semibold ${estMonthlyBalance >= 0 ? 'text-emerald-300' : 'text-rose-300'}`}>
          {formatSignedDelta(estMonthlyBalance)}
        </span>
      </div>
    </div>
  );
}
