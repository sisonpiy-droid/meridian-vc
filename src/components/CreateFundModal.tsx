'use client';

import React, { useState } from 'react';
import { Building2, CheckCircle2, Plus, Sparkles, X } from 'lucide-react';
import { FUND_TEMPLATES, INDIA_CONSUMER_PORTFOLIO, SEEDED_PORTFOLIO } from '@/lib/vc/presets';
import type {
  CurrencyCode,
  FundProfile,
  FundStage,
  FundWorkspace,
  PortfolioCompany,
  TeamMember,
} from '@/lib/vc/types';
import { formatMoneyM } from './formatters';

interface CreateFundModalProps {
  open: boolean;
  teamRoster: TeamMember[];
  onClose: () => void;
  onCreateFund: (workspace: FundWorkspace) => void;
}

export function CreateFundModal({
  open,
  teamRoster,
  onClose,
  onCreateFund,
}: CreateFundModalProps) {
  const [templateIdx, setTemplateIdx] = useState<number>(0);
  const [fundName, setFundName] = useState('');
  const [currency, setCurrency] = useState<CurrencyCode>('USD');
  const [fundSizeM, setFundSizeM] = useState<number>(75);
  const [stageFocus, setStageFocus] = useState<FundStage>('Seed');
  const [reserveRatioPct, setReserveRatioPct] = useState<number>(45);
  const [targetCheckM, setTargetCheckM] = useState<number>(2.5);
  const [targetOwnershipPct, setTargetOwnershipPct] = useState<number>(12.5);
  const [seedPortfolioMode, setSeedPortfolioMode] = useState<'empty' | 'starter'>('starter');

  if (!open) return null;

  const applyPreset = (idx: number) => {
    setTemplateIdx(idx);
    const p = FUND_TEMPLATES[idx]?.profile;
    if (!p) return;
    setCurrency(p.currency);
    setFundSizeM(p.fundSizeM);
    setStageFocus(p.stageFocus);
    setReserveRatioPct(p.reserveRatioPct);
    setTargetCheckM(p.targetCheckM);
    setTargetOwnershipPct(p.targetOwnershipPct);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const tpl = FUND_TEMPLATES[templateIdx]?.profile || FUND_TEMPLATES[0].profile;
    const trimmedName = fundName.trim() || `${stageFocus} Opportunity Fund ${new Date().getFullYear()}`;
    const lead = teamRoster[0];

    let initialPortfolio: PortfolioCompany[] = [];
    if (seedPortfolioMode === 'starter') {
      const sourceList = currency === 'INR' ? INDIA_CONSUMER_PORTFOLIO.slice(0, 2) : SEEDED_PORTFOLIO.slice(0, 2);
      initialPortfolio = sourceList.map((c, idx) => ({
        ...c,
        id: `port-${Date.now()}-${idx}`,
        partnerLeadId: teamRoster[idx % Math.max(1, teamRoster.length)]?.id || lead?.id,
        partnerLeadName: teamRoster[idx % Math.max(1, teamRoster.length)]?.name || lead?.name,
      }));
    }

    const deployed = initialPortfolio.reduce((sum, c) => sum + c.investedM, 0);

    const newProfile: FundProfile = {
      ...tpl,
      fundName: trimmedName,
      currency,
      fundSizeM: Math.max(1, Number(fundSizeM) || 50),
      deployedCapitalM: Number(deployed.toFixed(1)),
      reserveRatioPct: Math.min(85, Math.max(10, Number(reserveRatioPct) || 45)),
      stageFocus,
      targetCheckM: Math.max(0.1, Number(targetCheckM) || 2.0),
      targetOwnershipPct: Math.min(40, Math.max(1, Number(targetOwnershipPct) || 12)),
      targetSectors: [...tpl.targetSectors],
      negativeThesis: [...tpl.negativeThesis],
    };

    const workspace: FundWorkspace = {
      id: `ws-${Date.now()}`,
      createdAt: new Date().toISOString(),
      fundProfile: newProfile,
      portfolio: initialPortfolio,
      diligenceHistory: [],
      icVotes: {},
      winnerWeightPct: 75,
    };

    onCreateFund(workspace);
    setFundName('');
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#0B251F]/65 backdrop-blur-[2px]"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Create New Fund Workspace"
    >
      <div
        className="w-full max-w-2xl rounded-2xl bg-white border border-[#DFD9CC] shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="bg-[#0B251F] text-[#FAF8F3] px-6 py-4 flex items-center justify-between border-b border-[#194036]">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-lg bg-[#13382F] border border-[#B68D40]/50 flex items-center justify-center">
              <Building2 className="w-4 h-4 text-[#D4AF37]" />
            </div>
            <div>
              <p className="text-[10px] font-mono uppercase tracking-[0.14em] text-[#E5D2A3]">
                Multi-Fund Workspace Provisioning
              </p>
              <h2 className="font-serif text-xl font-semibold text-[#FAF8F3]">
                Create Isolated Fund Workspace
              </h2>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-[#9BB0A8] hover:bg-[#13382F] hover:text-white"
            aria-label="Close create fund modal"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-5 max-h-[82vh] overflow-y-auto">
          {/* Quick Mandate Template Selector */}
          <div className="space-y-2">
            <label className="block text-[11px] font-mono uppercase tracking-wider text-[#6B7A74] font-semibold">
              1. Start From Mandate Blueprint
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              {FUND_TEMPLATES.map((tpl, idx) => {
                const active = templateIdx === idx;
                return (
                  <button
                    key={tpl.id}
                    type="button"
                    onClick={() => applyPreset(idx)}
                    className={`text-left rounded-xl border p-3 transition-all ${
                      active
                        ? 'border-[#0B251F] bg-[#0B251F] text-[#FAF8F3]'
                        : 'border-[#DFD9CC] bg-[#FAF8F3] hover:bg-white hover:border-[#B68D40] text-[#10211B]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1 mb-1">
                      <span
                        className={`text-[10px] font-mono px-1.5 py-0.5 rounded ${
                          active ? 'bg-[#173F35] text-[#D4AF37]' : 'bg-white text-[#8E6923] border border-[#E5D2A3]'
                        }`}
                      >
                        {tpl.badge}
                      </span>
                      {active && <CheckCircle2 className="w-3.5 h-3.5 text-[#5EEAD4]" />}
                    </div>
                    <div className="text-xs font-semibold leading-snug">{tpl.label}</div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Core Fund Parameters */}
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-3.5">
            <div className="sm:col-span-8">
              <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#475852] mb-1">
                New Fund Name
              </label>
              <input
                type="text"
                required
                value={fundName}
                onChange={(e) => setFundName(e.target.value)}
                placeholder="e.g., Meridian Opportunity Fund III or Bharat Seed Fund I"
                className="w-full rounded-lg border border-[#DFD9CC] bg-[#FAF8F3] px-3.5 py-2 text-sm text-[#10211B] focus:border-[#0B251F] focus:bg-white focus:outline-none"
              />
            </div>

            <div className="sm:col-span-4">
              <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#475852] mb-1">
                Reporting Currency
              </label>
              <div className="grid grid-cols-2 gap-1.5">
                {(['USD', 'INR'] as CurrencyCode[]).map((cur) => (
                  <button
                    key={cur}
                    type="button"
                    onClick={() => setCurrency(cur)}
                    className={`rounded-lg border py-2 text-xs font-mono font-semibold ${
                      currency === cur
                        ? 'border-[#0B251F] bg-[#0B251F] text-[#FAF8F3]'
                        : 'border-[#DFD9CC] bg-[#FAF8F3] text-[#475852]'
                    }`}
                  >
                    {cur === 'USD' ? '$ USD' : '₹ INR'}
                  </button>
                ))}
              </div>
            </div>

            <div className="sm:col-span-4">
              <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#475852] mb-1">
                Fund Size ({formatMoneyM(fundSizeM, currency, 0)})
              </label>
              <input
                type="number"
                min="1"
                step="1"
                value={fundSizeM}
                onChange={(e) => setFundSizeM(Number(e.target.value))}
                className="w-full rounded-lg border border-[#DFD9CC] bg-[#FAF8F3] px-3 py-2 text-sm font-mono text-[#10211B]"
              />
            </div>

            <div className="sm:col-span-4">
              <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#475852] mb-1">
                Stage Focus
              </label>
              <select
                value={stageFocus}
                onChange={(e) => setStageFocus(e.target.value as FundStage)}
                className="w-full rounded-lg border border-[#DFD9CC] bg-[#FAF8F3] px-3 py-2 text-sm text-[#10211B]"
              >
                {(['Pre-Seed', 'Seed', 'Series A', 'Growth'] as FundStage[]).map((st) => (
                  <option key={st} value={st}>
                    {st}
                  </option>
                ))}
              </select>
            </div>

            <div className="sm:col-span-4">
              <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#475852] mb-1">
                Reserve Ratio (%)
              </label>
              <input
                type="number"
                min="10"
                max="85"
                value={reserveRatioPct}
                onChange={(e) => setReserveRatioPct(Number(e.target.value))}
                className="w-full rounded-lg border border-[#DFD9CC] bg-[#FAF8F3] px-3 py-2 text-sm font-mono text-[#10211B]"
              />
            </div>

            <div className="sm:col-span-6">
              <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#475852] mb-1">
                Target Check ($M Equiv · {formatMoneyM(targetCheckM, currency, 1)})
              </label>
              <input
                type="number"
                min="0.1"
                step="0.1"
                value={targetCheckM}
                onChange={(e) => setTargetCheckM(Number(e.target.value))}
                className="w-full rounded-lg border border-[#DFD9CC] bg-[#FAF8F3] px-3 py-2 text-sm font-mono text-[#10211B]"
              />
            </div>

            <div className="sm:col-span-6">
              <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#475852] mb-1">
                Target Ownership (%)
              </label>
              <input
                type="number"
                min="1"
                max="40"
                step="0.5"
                value={targetOwnershipPct}
                onChange={(e) => setTargetOwnershipPct(Number(e.target.value))}
                className="w-full rounded-lg border border-[#DFD9CC] bg-[#FAF8F3] px-3 py-2 text-sm font-mono text-[#10211B]"
              />
            </div>
          </div>

          {/* Initial Portfolio Choice */}
          <div className="rounded-xl bg-[#FAF8F3] border border-[#EAE4D7] p-4 space-y-2.5">
            <span className="text-[11px] font-mono uppercase tracking-wider text-[#6B7A74] font-semibold block">
              Initial Portfolio Ledger
            </span>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => setSeedPortfolioMode('starter')}
                className={`text-left rounded-lg border p-3 transition-colors ${
                  seedPortfolioMode === 'starter'
                    ? 'border-[#B68D40] bg-white text-[#10211B]'
                    : 'border-[#DFD9CC] bg-transparent text-[#475852]'
                }`}
              >
                <div className="text-xs font-semibold flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5 text-[#B68D40]" />
                  Pre-Seed 2 Sample Holdings
                </div>
                <p className="text-[11px] text-[#6B7A74] mt-0.5">
                  Explore live TVPI reserve charts &amp; drift alerts immediately.
                </p>
              </button>
              <button
                type="button"
                onClick={() => setSeedPortfolioMode('empty')}
                className={`text-left rounded-lg border p-3 transition-colors ${
                  seedPortfolioMode === 'empty'
                    ? 'border-[#B68D40] bg-white text-[#10211B]'
                    : 'border-[#DFD9CC] bg-transparent text-[#475852]'
                }`}
              >
                <div className="text-xs font-semibold flex items-center gap-1.5">
                  <Plus className="w-3.5 h-3.5 text-[#0F766E]" />
                  Clean Blank Ledger
                </div>
                <p className="text-[11px] text-[#6B7A74] mt-0.5">
                  Start empty and add real companies via 1-click form, CSV, or IC commit.
                </p>
              </button>
            </div>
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
              Create &amp; Switch to Fund
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
