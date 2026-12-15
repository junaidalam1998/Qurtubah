// src/components/ZakatCalculator.jsx
import { useState } from 'react';
import { Calculator, ShieldCheck, RotateCcw, Info } from 'lucide-react';

const INITIAL_FORM = {
  cashAndBank: '',
  goldSilverValue: '',
  businessInventory: '',
  investments: '',
  liabilities: '',
  nisabBdt: '135000',
};

const ASSET_FIELDS = [
  {
    key: 'cashAndBank',
    label: 'Cash in Hand & Bank Accounts (৳)',
    hint: 'Liquid cash, savings, and current account balances',
  },
  {
    key: 'goldSilverValue',
    label: 'Gold & Silver Current Market Value (৳)',
    hint: 'Estimated BDT market value of held gold and silver',
  },
  {
    key: 'businessInventory',
    label: 'Business Inventory & Receivables (৳)',
    hint: 'Resale stock and collectible trade receivables',
  },
  {
    key: 'investments',
    label: 'Investments & Shares (৳)',
    hint: 'Stocks, mutual funds, or other zakatable holdings',
  },
];

function parseNum(value) {
  const num = Number(value);
  return Number.isFinite(num) && num > 0 ? num : 0;
}

function formatBdt(amount) {
  const safe = Number.isFinite(amount) ? amount : 0;
  return `৳${safe.toLocaleString('en-BD', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export default function ZakatCalculator() {
  const [form, setForm] = useState(INITIAL_FORM);

  function handleChange(field, rawValue) {
    setForm((prev) => ({
      ...prev,
      [field]: rawValue,
    }));
  }

  function handleReset() {
    setForm(INITIAL_FORM);
  }

  const cashAndBank = parseNum(form.cashAndBank);
  const goldSilverValue = parseNum(form.goldSilverValue);
  const businessInventory = parseNum(form.businessInventory);
  const investments = parseNum(form.investments);
  const liabilities = parseNum(form.liabilities);
  const nisabThreshold = parseNum(form.nisabBdt);

  const totalAssets = cashAndBank + goldSilverValue + businessInventory + investments;
  const netZakatableWealth = totalAssets - liabilities;
  const isEligible = netZakatableWealth >= nisabThreshold && netZakatableWealth > 0;
  const zakatPayable = isEligible ? netZakatableWealth * 0.025 : 0;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between border-b border-stone-200 pb-4">
        <div>
          <div className="flex items-center gap-2 text-emerald-800 text-xs font-semibold uppercase tracking-wide">
            <Calculator className="w-4 h-4 shrink-0" />
            <span>Zakat Calculator · 2.5% (BDT)</span>
          </div>
          <h2 className="text-xl font-bold text-stone-900 mt-1">
            Client-Side BDT Zakat Estimator
          </h2>
          <p className="text-xs text-stone-500 mt-0.5">
            Calculates net zakatable wealth against your configured Nisab threshold in Bangladeshi Taka
          </p>
        </div>

        <button
          type="button"
          onClick={handleReset}
          className="inline-flex items-center gap-1.5 rounded-xl border border-stone-300 bg-white px-3.5 py-2 text-xs sm:text-sm font-semibold text-stone-700 hover:bg-stone-100 transition cursor-pointer self-start sm:self-auto"
        >
          <RotateCcw className="w-4 h-4" />
          <span>Reset Values</span>
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {ASSET_FIELDS.map(({ key, label, hint }) => (
              <label key={key} className="block space-y-1">
                <span className="block text-xs sm:text-sm font-semibold text-stone-800">
                  {label}
                </span>
                <input
                  type="number"
                  min="0"
                  step="any"
                  inputMode="decimal"
                  value={form[key]}
                  onChange={(e) => handleChange(key, e.target.value)}
                  placeholder="0"
                  className="w-full rounded-xl border border-stone-300 bg-stone-50 px-3.5 py-2.5 text-sm font-medium text-stone-900 tabular-nums focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600"
                />
                <span className="block text-[11px] text-stone-500">{hint}</span>
              </label>
            ))}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-stone-200">
            <label className="block space-y-1">
              <span className="block text-xs sm:text-sm font-semibold text-stone-800">
                Short-Term Debts &amp; Liabilities (৳)
              </span>
              <input
                type="number"
                min="0"
                step="any"
                inputMode="decimal"
                value={form.liabilities}
                onChange={(e) => handleChange('liabilities', e.target.value)}
                placeholder="0"
                className="w-full rounded-xl border border-stone-300 bg-stone-50 px-3.5 py-2.5 text-sm font-medium text-stone-900 tabular-nums focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600"
              />
              <span className="block text-[11px] text-stone-500">
                Immediate due payables deducted from total assets
              </span>
            </label>

            <label className="block space-y-1">
              <span className="block text-xs sm:text-sm font-semibold text-stone-800">
                Nisab Threshold (৳)
              </span>
              <input
                type="number"
                min="0"
                step="any"
                inputMode="decimal"
                value={form.nisabBdt}
                onChange={(e) => handleChange('nisabBdt', e.target.value)}
                placeholder="135000"
                className="w-full rounded-xl border border-stone-300 bg-stone-50 px-3.5 py-2.5 text-sm font-medium text-stone-900 tabular-nums focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600"
              />
              <span className="block text-[11px] text-stone-500">
                Default: ৳135,000 (verify current BAJUS silver/gold Nisab rates)
              </span>
            </label>
          </div>

          <div className="rounded-xl bg-amber-50 border border-amber-200/90 p-3.5 flex items-start gap-2.5 text-xs text-amber-950">
            <Info className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
            <p className="leading-relaxed">
              Please verify current <strong>BAJUS (Bangladesh Jeweller&apos;s Association)</strong>{' '}
              silver and gold bullion rates and consult a qualified scholar for specific rulings on
              jewelry, retirement funds, or business receivables.
            </p>
          </div>
        </div>

        <aside className="lg:col-span-5">
          <div className="rounded-2xl bg-emerald-950 text-emerald-50 p-5 sm:p-6 border border-emerald-800 space-y-5 shadow-xs">
            <div className="flex items-center justify-between border-b border-emerald-800/80 pb-3">
              <span className="text-xs font-semibold uppercase tracking-wider text-emerald-300">
                Summary (BDT)
              </span>
              <ShieldCheck className="w-4 h-4 text-emerald-300" />
            </div>

            <dl className="space-y-2.5 text-sm">
              <div className="flex items-center justify-between gap-2">
                <dt className="text-emerald-200/85">Total Zakatable Assets</dt>
                <dd className="font-semibold text-white tabular-nums">{formatBdt(totalAssets)}</dd>
              </div>
              <div className="flex items-center justify-between gap-2">
                <dt className="text-emerald-200/85">Less: Liabilities</dt>
                <dd className="font-semibold text-amber-200 tabular-nums">
                  - {formatBdt(liabilities)}
                </dd>
              </div>
              <div className="flex items-center justify-between gap-2 pt-2 border-t border-emerald-800/80">
                <dt className="font-semibold text-white">Net Zakatable Wealth</dt>
                <dd className="font-bold text-white tabular-nums">
                  {formatBdt(netZakatableWealth)}
                </dd>
              </div>
              <div className="flex items-center justify-between gap-2 text-xs text-emerald-200/80">
                <dt>Configured Nisab Threshold</dt>
                <dd className="tabular-nums">{formatBdt(nisabThreshold)}</dd>
              </div>
            </dl>

            <div className="rounded-xl bg-emerald-900/70 border border-emerald-700/70 p-4 space-y-1">
              {isEligible ? (
                <>
                  <p className="text-xs font-semibold uppercase tracking-wide text-emerald-200">
                    Zakat Payable (2.5%)
                  </p>
                  <p className="text-2xl sm:text-3xl font-bold text-white tabular-nums">
                    {formatBdt(zakatPayable)}
                  </p>
                </>
              ) : (
                <>
                  <p className="text-xs font-semibold uppercase tracking-wide text-emerald-200">
                    Eligibility Status
                  </p>
                  <p className="text-base sm:text-lg font-bold text-emerald-100">
                    Below Nisab Threshold (No Zakat Due)
                  </p>
                </>
              )}
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}