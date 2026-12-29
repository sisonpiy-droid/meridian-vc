'use client';

import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import type { FundProfile, FundStage, PortfolioCompany, TeamMember } from '@/lib/vc/types';

interface AddPortfolioCompanyModalProps {
  open: boolean;
  fundProfile: FundProfile;
  teamRoster: TeamMember[];
  onClose: () => void;
  onAddCompany: (company: PortfolioCompany) => void;
}

const BLANK = {
  name: '', sector: '', stage: '' as FundStage | '', leadId: '', invested: '', share: '',
  revenue: '', growth: '', margin: '', burn: '', cash: '', planMargin: '', planGrowth: '', notes: '',
};
type Field = keyof typeof BLANK;

/**
 * Amounts are kept in the fund's unit (crores, or $ millions), and monthly amounts in thousandths of it.
 * Rupee monthly figures are typed in lakhs: 1 lakh = 0.01 crore = 10 thousandths.
 */
const LAKH_TO_THOUSANDTHS = 10;

export function AddPortfolioCompanyModal({ open, fundProfile, teamRoster, onClose, onAddCompany }: AddPortfolioCompanyModalProps) {
  const [f, setF] = useState(BLANK);
  const inr = fundProfile.currency === 'INR';
  const big = inr ? '₹ crore' : `${fundProfile.currency} million`;
  const small = inr ? '₹ lakh' : `${fundProfile.currency} thousand`;

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open || typeof document === 'undefined') return null;

  const set = (k: Field) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => setF((p) => ({ ...p, [k]: e.target.value }));
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const n = (k: Field, blank = 0) => (f[k].trim() === '' ? blank : Number(f[k]));
    const invested = n('invested');
    const share = n('share');
    const margin = n('margin');
    const monthly = inr ? LAKH_TO_THOUSANDTHS : 1;
    const valuation = Math.round((invested / (share / 100)) * 100) / 100;
    const lead = teamRoster.find((m) => m.id === f.leadId);
    const now = new Date().toISOString();
    onAddCompany({
      id: `port-manual-${Date.now()}`,
      companyName: f.name.trim(),
      sector: f.sector.trim() || 'Not set',
      stage: f.stage || fundProfile.stageFocus,
      investedM: invested,
      currentValuationM: valuation,
      ownershipPct: share,
      mrrK: n('revenue') * monthly,
      momGrowthPct: n('growth'),
      grossMarginPct: margin,
      netContributionMarginPct: margin,
      monthlyBurnK: n('burn') * monthly,
      cashOnHandM: n('cash'),
      nrrPct: 100,
      headcount: 0,
      partnerLeadId: lead?.id,
      partnerLeadName: lead?.name,
      latestUpdateText: f.notes.trim(),
      lastUpdatedAt: now,
      source: 'manual',
      underwriting: {
        committedAt: now,
        checkSizeM: invested,
        entryOwnershipPct: share,
        entryValuationM: valuation,
        targetGrossMarginPct: n('planMargin', margin),
        targetNetContributionPct: n('planMargin', margin),
        targetBurnMultiple: 2,
        targetArrGrowthMoMPct: n('planGrowth', n('growth')),
        targetExitValuationM: valuation * 10,
        keyThesisDrivers: [],
        watchedRisks: [],
      },
    });
    setF(BLANK);
    onClose();
  };

  const box = 'mt-1 h-11 w-full rounded-lg border border-[#CFD3C8] bg-white px-3 text-[15px] text-[#111715] focus:border-[#0B3B2E] focus:outline-none focus:ring-1 focus:ring-[#0B3B2E]';
  const num = (k: Field, label: string, hint: string, opts: { required?: boolean; min?: number; max?: number } = {}) => (
    <div>
      <label htmlFor={`co-${k}`} className="block text-[15px] font-medium">{label} <span className="font-normal text-[#4E5A54]">({hint}{opts.required ? '' : ', optional'})</span></label>
      <input id={`co-${k}`} type="number" step="any" inputMode="decimal" value={f[k]} onChange={set(k)} required={opts.required} min={opts.min} max={opts.max} className={box} />
    </div>
  );

  return createPortal(
    <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-[#111715]/50 p-4 sm:py-10" onClick={onClose}>
      <div role="dialog" aria-modal="true" aria-labelledby="add-company" className="w-full max-w-2xl rounded-2xl bg-[#F7F7F3] p-6 text-[#111715] shadow-xl sm:p-8" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-start justify-between gap-4">
          <h2 id="add-company" className="font-serif text-[28px] leading-tight">Add a company</h2>
          <button type="button" onClick={onClose} aria-label="Close" className="rounded-lg p-2 text-[#4E5A54] hover:bg-[#E2E4DD]"><X className="h-5 w-5" /></button>
        </div>
        <form onSubmit={submit} className="mt-5 space-y-7">
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="co-name" className="block text-[15px] font-medium">Company name</label>
              <input id="co-name" autoFocus required value={f.name} onChange={set('name')} className={box} />
            </div>
            <div>
              <label htmlFor="co-sector" className="block text-[15px] font-medium">Sector <span className="font-normal text-[#4E5A54]">(optional)</span></label>
              <input id="co-sector" value={f.sector} onChange={set('sector')} className={box} />
            </div>
            {num('invested', 'You invested', big, { required: true, min: 0.0001 })}
            {num('share', 'Your share', '%', { required: true, min: 0.01, max: 100 })}
            {teamRoster.length > 0 ? (
              <div>
                <label htmlFor="co-lead" className="block text-[15px] font-medium">Who looks after it <span className="font-normal text-[#4E5A54]">(optional)</span></label>
                <select id="co-lead" value={f.leadId} onChange={set('leadId')} className={box}>
                  <option value="">Nobody yet</option>
                  {teamRoster.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
                </select>
              </div>
            ) : null}
          </div>
          <fieldset>
            <legend className="font-serif text-[20px]">How it is doing now</legend>
            <div className="mt-3 grid gap-4 sm:grid-cols-2">
              {num('revenue', 'Revenue a month', small, { required: true, min: 0 })}
              {num('growth', 'Growth a month', '%', { required: true })}
              {num('margin', 'Gross margin', '%', { required: true, max: 100 })}
              {num('burn', 'Cash used a month', small, { required: true, min: 0 })}
              {num('cash', 'Cash in the bank', big, { required: true, min: 0 })}
            </div>
          </fieldset>
          <fieldset>
            <legend className="font-serif text-[20px]">The plan you agreed</legend>
            <p className="mt-1 text-[15px] text-[#4E5A54]">Updates are compared with these. Left blank, today’s figures become the plan.</p>
            <div className="mt-3 grid gap-4 sm:grid-cols-2">
              {num('planMargin', 'Planned gross margin', '%', { max: 100 })}
              {num('planGrowth', 'Planned growth a month', '%')}
            </div>
          </fieldset>
          <div className="flex justify-end gap-3">
            <button type="button" onClick={onClose} className="min-h-[44px] rounded-lg border border-[#CFD3C8] bg-white px-5 text-[15px] font-medium hover:border-[#0B3B2E]">Cancel</button>
            <button type="submit" className="min-h-[44px] rounded-lg bg-[#0B3B2E] px-5 text-[15px] font-medium text-[#F7F7F3] hover:bg-[#082B21]">Add company</button>
          </div>
        </form>
      </div>
    </div>,
    document.body
  );
}
