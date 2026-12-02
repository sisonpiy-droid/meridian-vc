'use client';

import React, { useEffect, useState } from 'react';
import { Briefcase, Plus, X } from 'lucide-react';
import type { FundProfile, FundStage, PortfolioCompany, TeamMember } from '@/lib/vc/types';
import { formatMoneyM } from './formatters';

interface AddPortfolioCompanyModalProps {
  open: boolean;
  fundProfile: FundProfile;
  teamRoster: TeamMember[];
  onClose: () => void;
  onAddCompany: (company: PortfolioCompany) => void;
}

export function AddPortfolioCompanyModal({
  open,
  fundProfile,
  teamRoster,
  onClose,
  onAddCompany,
}: AddPortfolioCompanyModalProps) {
  const [companyName, setCompanyName] = useState('');
  const [sector, setSector] = useState(fundProfile.targetSectors[0] || 'Vertical AI SaaS');
  const [stage, setStage] = useState<FundStage>(fundProfile.stageFocus);
  const [websiteUrl, setWebsiteUrl] = useState('');
  const [partnerLeadId, setPartnerLeadId] = useState(teamRoster[0]?.id || '');

  const [investedM, setInvestedM] = useState(fundProfile.targetCheckM);
  const [currentValuationM, setCurrentValuationM] = useState(
    Number(
      (
        fundProfile.targetCheckM / Math.max(0.05, fundProfile.targetOwnershipPct / 100)
      ).toFixed(1)
    )
  );
  const [ownershipPct, setOwnershipPct] = useState(fundProfile.targetOwnershipPct);
  const [mrrK, setMrrK] = useState(125);
  const [momGrowthPct, setMomGrowthPct] = useState(9.0);
  const [grossMarginPct, setGrossMarginPct] = useState(76);
  const [monthlyBurnK, setMonthlyBurnK] = useState(115);
  const [cashOnHandM, setCashOnHandM] = useState(2.2);
  const [nrrPct, setNrrPct] = useState(118);
  const [notes, setNotes] = useState('');

  useEffect(() => {
    if (open) {
      setSector(fundProfile.targetSectors[0] || 'Vertical AI SaaS');
      setStage(fundProfile.stageFocus);
      setInvestedM(fundProfile.targetCheckM);
      setOwnershipPct(fundProfile.targetOwnershipPct);
      setCurrentValuationM(
        Number(
          (
            fundProfile.targetCheckM / Math.max(0.05, fundProfile.targetOwnershipPct / 100)
          ).toFixed(1)
        )
      );
      if (!partnerLeadId && teamRoster[0]?.id) {
        setPartnerLeadId(teamRoster[0].id);
      }
    }
  }, [open, fundProfile, teamRoster, partnerLeadId]);

  if (!open) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const name = companyName.trim();
    if (!name) return;

    const lead = teamRoster.find((m) => m.id === partnerLeadId) || teamRoster[0];
    const cleanUrl = websiteUrl.trim()
      ? /^https?:\/\//i.test(websiteUrl.trim())
        ? websiteUrl.trim()
        : `https://${websiteUrl.trim()}`
      : undefined;

    const gm = Math.max(0, Math.min(99, Number(grossMarginPct) || 72));
    const netCm = Math.round(gm >= 70 ? gm - 14 : gm - 22);
    const inv = Math.max(0.05, Number(investedM) || 1.5);
    const val = Math.max(inv * 2, Number(currentValuationM) || 15);
    const own = Math.max(0.5, Math.min(60, Number(ownershipPct) || 10));
    const mrr = Math.max(1, Number(mrrK) || 100);
    const mom = Number(momGrowthPct) || 0;
    const burn = Math.max(0, Number(monthlyBurnK) || 100);
    const cash = Math.max(0.05, Number(cashOnHandM) || 1.5);
    const nrr = Math.max(40, Math.min(250, Number(nrrPct) || 112));

    const newCompany: PortfolioCompany = {
      id: `port-manual-${Date.now()}`,
      companyName: name,
      sector: sector.trim() || 'Vertical AI SaaS',
      stage,
      websiteUrl: cleanUrl,
      investedM: inv,
      currentValuationM: val,
      ownershipPct: own,
      mrrK: mrr,
      momGrowthPct: mom,
      grossMarginPct: gm,
      netContributionMarginPct: netCm,
      monthlyBurnK: burn,
      cashOnHandM: cash,
      nrrPct: nrr,
      headcount: Math.max(4, Math.round(burn / 8)),
      partnerLeadId: lead?.id,
      partnerLeadName: lead?.name,
      latestUpdateText:
        notes.trim() ||
        `Added to ${fundProfile.fundName} portfolio ledger: MRR $${mrr}k (+${mom}% MoM), Gross Margin ${gm}%, NRR ${nrr}%, monthly burn $${burn}k, cash $${cash}M.`,
      lastUpdatedAt: new Date().toISOString(),
      source: 'manual',
      underwriting: {
        committedAt: new Date().toISOString(),
        checkSizeM: inv,
        entryOwnershipPct: own,
        entryValuationM: Math.max(inv * 3, Number((val * 0.85).toFixed(1))),
        targetGrossMarginPct: Math.max(gm, 70),
        targetNetContributionPct: Math.max(netCm, 45),
        targetBurnMultiple: 1.6,
        targetArrGrowthMoMPct: 8.5,
        targetExitValuationM: Math.max(250, Math.round(val * 12)),
        keyThesisDrivers: [`${sector.trim() || 'Core'} market expansion & recurring retention`],
        watchedRisks: ['Burn multiple discipline & gross margin durability'],
      },
    };

    onAddCompany(newCompany);
    setCompanyName('');
    setWebsiteUrl('');
    setNotes('');
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#0B251F]/65 backdrop-blur-[2px]"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Add Portfolio Company"
    >
      <div
        className="w-full max-w-2xl rounded-2xl bg-white border border-[#DFD9CC] shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="bg-[#0B251F] text-[#FAF8F3] px-6 py-4 flex items-center justify-between border-b border-[#194036]">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-lg bg-[#13382F] border border-[#B68D40]/50 flex items-center justify-center">
              <Briefcase className="w-4 h-4 text-[#D4AF37]" />
            </div>
            <div>
              <p className="text-[10px] font-mono uppercase tracking-[0.14em] text-[#E5D2A3]">
                15-Second Portfolio Onboarding · {fundProfile.fundName}
              </p>
              <h2 className="font-serif text-xl font-semibold text-[#FAF8F3]">
                Add Real Portfolio Company
              </h2>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-[#9BB0A8] hover:bg-[#13382F] hover:text-white"
            aria-label="Close modal"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4 max-h-[82vh] overflow-y-auto">
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
            <div className="sm:col-span-6">
              <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#475852] mb-1">
                Company Name *
              </label>
              <input
                type="text"
                required
                value={companyName}
                onChange={(e) => setCompanyName(e.target.value)}
                placeholder="e.g., Helios Payments"
                className="w-full rounded-lg border border-[#DFD9CC] bg-[#FAF8F3] px-3 py-2 text-sm text-[#10211B] focus:border-[#0B251F] focus:bg-white focus:outline-none"
              />
            </div>

            <div className="sm:col-span-6">
              <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#475852] mb-1">
                Partner Lead (Board / Deal Owner)
              </label>
              <select
                value={partnerLeadId}
                onChange={(e) => setPartnerLeadId(e.target.value)}
                className="w-full rounded-lg border border-[#DFD9CC] bg-[#FAF8F3] px-3 py-2 text-sm text-[#10211B] focus:border-[#0B251F] focus:bg-white focus:outline-none"
              >
                {teamRoster.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name} ({m.role})
                  </option>
                ))}
              </select>
            </div>

            <div className="sm:col-span-5">
              <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#475852] mb-1">
                Sector
              </label>
              <input
                type="text"
                value={sector}
                onChange={(e) => setSector(e.target.value)}
                list="meridian-sector-suggestions"
                className="w-full rounded-lg border border-[#DFD9CC] bg-[#FAF8F3] px-3 py-2 text-sm text-[#10211B]"
              />
              <datalist id="meridian-sector-suggestions">
                {fundProfile.targetSectors.map((s) => (
                  <option key={s} value={s} />
                ))}
              </datalist>
            </div>

            <div className="sm:col-span-3">
              <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#475852] mb-1">
                Stage
              </label>
              <select
                value={stage}
                onChange={(e) => setStage(e.target.value as FundStage)}
                className="w-full rounded-lg border border-[#DFD9CC] bg-[#FAF8F3] px-2.5 py-2 text-sm text-[#10211B]"
              >
                {(['Pre-Seed', 'Seed', 'Series A', 'Growth'] as FundStage[]).map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>

            <div className="sm:col-span-4">
              <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#475852] mb-1">
                Website (Optional)
              </label>
              <input
                type="text"
                value={websiteUrl}
                onChange={(e) => setWebsiteUrl(e.target.value)}
                placeholder="https://company.com"
                className="w-full rounded-lg border border-[#DFD9CC] bg-[#FAF8F3] px-3 py-2 text-sm font-mono text-[#10211B]"
              />
            </div>
          </div>

          <div className="rounded-xl bg-[#FAF8F3] border border-[#EAE4D7] p-4 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-mono uppercase tracking-wider text-[#8E6923] font-semibold">
                Position &amp; Live Operating Telemetry
              </span>
              <span className="text-[10px] font-mono text-[#6B7A74]">
                Check: {formatMoneyM(investedM, fundProfile.currency, 1)} · Mark:{' '}
                {formatMoneyM(currentValuationM, fundProfile.currency, 1)}
              </span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-[10px] font-mono uppercase text-[#6B7A74] mb-1">Invested ($M eq)</label>
                <input
                  type="number"
                  step="0.1"
                  min="0.05"
                  value={investedM}
                  onChange={(e) => setInvestedM(Number(e.target.value))}
                  className="w-full rounded-lg border border-[#DFD9CC] bg-white px-2.5 py-1.5 text-xs font-mono text-[#10211B]"
                />
              </div>
              <div>
                <label className="block text-[10px] font-mono uppercase text-[#6B7A74] mb-1">Current Val ($M eq)</label>
                <input
                  type="number"
                  step="0.5"
                  min="0.5"
                  value={currentValuationM}
                  onChange={(e) => setCurrentValuationM(Number(e.target.value))}
                  className="w-full rounded-lg border border-[#DFD9CC] bg-white px-2.5 py-1.5 text-xs font-mono text-[#10211B]"
                />
              </div>
              <div>
                <label className="block text-[10px] font-mono uppercase text-[#6B7A74] mb-1">Ownership (%)</label>
                <input
                  type="number"
                  step="0.1"
                  min="0.5"
                  max="50"
                  value={ownershipPct}
                  onChange={(e) => setOwnershipPct(Number(e.target.value))}
                  className="w-full rounded-lg border border-[#DFD9CC] bg-white px-2.5 py-1.5 text-xs font-mono text-[#10211B]"
                />
              </div>

              <div>
                <label className="block text-[10px] font-mono uppercase text-[#6B7A74] mb-1">Current MRR ($K)</label>
                <input
                  type="number"
                  step="5"
                  min="1"
                  value={mrrK}
                  onChange={(e) => setMrrK(Number(e.target.value))}
                  className="w-full rounded-lg border border-[#DFD9CC] bg-white px-2.5 py-1.5 text-xs font-mono text-[#10211B]"
                />
              </div>
              <div>
                <label className="block text-[10px] font-mono uppercase text-[#6B7A74] mb-1">MoM Growth (%)</label>
                <input
                  type="number"
                  step="0.5"
                  value={momGrowthPct}
                  onChange={(e) => setMomGrowthPct(Number(e.target.value))}
                  className="w-full rounded-lg border border-[#DFD9CC] bg-white px-2.5 py-1.5 text-xs font-mono text-[#10211B]"
                />
              </div>
              <div>
                <label className="block text-[10px] font-mono uppercase text-[#6B7A74] mb-1">Gross Margin (%)</label>
                <input
                  type="number"
                  step="1"
                  value={grossMarginPct}
                  onChange={(e) => setGrossMarginPct(Number(e.target.value))}
                  className="w-full rounded-lg border border-[#DFD9CC] bg-white px-2.5 py-1.5 text-xs font-mono text-[#10211B]"
                />
              </div>

              <div>
                <label className="block text-[10px] font-mono uppercase text-[#6B7A74] mb-1">Monthly Burn ($K)</label>
                <input
                  type="number"
                  step="5"
                  min="0"
                  value={monthlyBurnK}
                  onChange={(e) => setMonthlyBurnK(Number(e.target.value))}
                  className="w-full rounded-lg border border-[#DFD9CC] bg-white px-2.5 py-1.5 text-xs font-mono text-[#10211B]"
                />
              </div>
              <div>
                <label className="block text-[10px] font-mono uppercase text-[#6B7A74] mb-1">Cash on Hand ($M)</label>
                <input
                  type="number"
                  step="0.1"
                  min="0.05"
                  value={cashOnHandM}
                  onChange={(e) => setCashOnHandM(Number(e.target.value))}
                  className="w-full rounded-lg border border-[#DFD9CC] bg-white px-2.5 py-1.5 text-xs font-mono text-[#10211B]"
                />
              </div>
              <div>
                <label className="block text-[10px] font-mono uppercase text-[#6B7A74] mb-1">NRR (%)</label>
                <input
                  type="number"
                  step="1"
                  value={nrrPct}
                  onChange={(e) => setNrrPct(Number(e.target.value))}
                  className="w-full rounded-lg border border-[#DFD9CC] bg-white px-2.5 py-1.5 text-xs font-mono text-[#10211B]"
                />
              </div>
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#475852] mb-1">
              Latest Update Summary (Optional)
            </label>
            <textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Optional latest founder check-in or board note..."
              className="w-full rounded-lg border border-[#DFD9CC] bg-[#FAF8F3] px-3 py-2 text-xs text-[#10211B] focus:border-[#0B251F] focus:bg-white focus:outline-none"
            />
          </div>

          <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-[#EFECE3]">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-[#DFD9CC] px-4 py-2 text-xs font-semibold text-[#475852] hover:bg-[#FAF8F3]"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="inline-flex items-center gap-2 rounded-lg bg-[#0B251F] hover:bg-[#13382F] text-[#FAF8F3] px-5 py-2 text-xs font-semibold shadow-sm"
            >
              <Plus className="w-3.5 h-3.5 text-[#D4AF37]" />
              Add to {fundProfile.fundName}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
