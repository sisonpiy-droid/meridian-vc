'use client';

import React, { useState } from 'react';
import { Building2, CheckCircle2, Plus, Sparkles, X } from 'lucide-react';
import { FUND_TEMPLATES } from '@/lib/vc/presets';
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
    const trimmedName = fundName.trim() || `${stageFocus} Fund ${new Date().getFullYear()}`;
    const initialPortfolio: PortfolioCompany[] = [];
    const deployed = 0;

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
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#0E1A36]/65 backdrop-blur-[2px]"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Create New Fund Workspace"
    >
      <div
        className="w-full max-w-2xl rounded-2xl bg-white border border-[#D9DCE5] shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="bg-[#0E1A36] text-[#FBFBFC] px-6 py-4 flex items-center justify-between border-b border-[#1C233D]">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-lg bg-[#1C2A52] border border-[#4A67E8]/50 flex items-center justify-center">
              <Building2 className="w-4 h-4 text-[#8EA2F7]" />
            </div>
            <div>
              <p className="text-[10px] font-mono uppercase tracking-[0.14em] text-[#B8C4F5]">
                Multi-Fund Workspace Provisioning
              </p>
              <h2 className="font-serif text-xl font-semibold text-[#FBFBFC]">
                Create Isolated Fund Workspace
              </h2>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-[#9BA0B0] hover:bg-[#1C2A52] hover:text-white"
            aria-label="Close create fund modal"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-5 max-h-[82vh] overflow-y-auto">
          {/* Quick Mandate Template Selector */}
          <div className="space-y-2">
            <label className="block text-[11px] font-mono uppercase tracking-wider text-[#5E6680] font-semibold">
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
                        ? 'border-[#0E1A36] bg-[#0E1A36] text-[#FBFBFC]'
                        : 'border-[#D9DCE5] bg-[#FBFBFC] hover:bg-white hover:border-[#4A67E8] text-[#121A2E]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1 mb-1">
                      <span
                        className={`text-[10px] font-mono px-1.5 py-0.5 rounded ${
                          active ? 'bg-[#2A3A66] text-[#8EA2F7]' : 'bg-white text-[#1E3FBF] border border-[#B8C4F5]'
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
              <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#3F4863] mb-1">
                New Fund Name
              </label>
              <input
                type="text"
                required
                value={fundName}
                onChange={(e) => setFundName(e.target.value)}
                placeholder="e.g., Meridian Opportunity Fund III or Bharat Seed Fund I"
                className="w-full rounded-lg border border-[#D9DCE5] bg-[#FBFBFC] px-3.5 py-2 text-sm text-[#121A2E] focus:border-[#0E1A36] focus:bg-white focus:outline-none"
              />
            </div>

            <div className="sm:col-span-4">
              <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#3F4863] mb-1">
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
                        ? 'border-[#0E1A36] bg-[#0E1A36] text-[#FBFBFC]'
                        : 'border-[#D9DCE5] bg-[#FBFBFC] text-[#3F4863]'
                    }`}
                  >
                    {cur === 'USD' ? '$ USD' : '₹ INR'}
                  </button>
                ))}
              </div>
            </div>

            <div className="sm:col-span-4">
              <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#3F4863] mb-1">
                Fund Size ({formatMoneyM(fundSizeM, currency, 0)})
              </label>
              <input
                type="number"
                min="1"
                step="1"
                value={fundSizeM}
                onChange={(e) => setFundSizeM(Number(e.target.value))}
                className="w-full rounded-lg border border-[#D9DCE5] bg-[#FBFBFC] px-3 py-2 text-sm font-mono text-[#121A2E]"
              />
            </div>

            <div className="sm:col-span-4">
              <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#3F4863] mb-1">
                Stage Focus
              </label>
              <select
                value={stageFocus}
                onChange={(e) => setStageFocus(e.target.value as FundStage)}
                className="w-full rounded-lg border border-[#D9DCE5] bg-[#FBFBFC] px-3 py-2 text-sm text-[#121A2E]"
              >
                {(['Pre-Seed', 'Seed', 'Series A', 'Growth'] as FundStage[]).map((st) => (
                  <option key={st} value={st}>
                    {st}
                  </option>
                ))}
              </select>
            </div>

            <div className="sm:col-span-4">
              <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#3F4863] mb-1">
                Reserve Ratio (%)
              </label>
              <input
                type="number"
                min="10"
                max="85"
                value={reserveRatioPct}
                onChange={(e) => setReserveRatioPct(Number(e.target.value))}
                className="w-full rounded-lg border border-[#D9DCE5] bg-[#FBFBFC] px-3 py-2 text-sm font-mono text-[#121A2E]"
              />
            </div>

            <div className="sm:col-span-6">
              <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#3F4863] mb-1">
                Target Check ($M Equiv · {formatMoneyM(targetCheckM, currency, 1)})
              </label>
              <input
                type="number"
                min="0.1"
                step="0.1"
                value={targetCheckM}
                onChange={(e) => setTargetCheckM(Number(e.target.value))}
                className="w-full rounded-lg border border-[#D9DCE5] bg-[#FBFBFC] px-3 py-2 text-sm font-mono text-[#121A2E]"
              />
            </div>

            <div className="sm:col-span-6">
              <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#3F4863] mb-1">
                Target Ownership (%)
              </label>
              <input
                type="number"
                min="1"
                max="40"
                step="0.5"
                value={targetOwnershipPct}
                onChange={(e) => setTargetOwnershipPct(Number(e.target.value))}
                className="w-full rounded-lg border border-[#D9DCE5] bg-[#FBFBFC] px-3 py-2 text-sm font-mono text-[#121A2E]"
              />
            </div>
          </div>

          {/* Clean Blank Portfolio Notice */}
          <div className="rounded-xl bg-[#FBFBFC] border border-[#E3E6EE] p-4 space-y-1">
            <span className="text-[11px] font-mono uppercase tracking-wider text-[#0E7A55] font-semibold block">
              Clean Empty Fund Ledger (Strict Data Integrity)
            </span>
            <p className="text-xs text-[#3F4863]">
              New fund workspaces initialize with zero fictional holdings. Add real portfolio companies via CSV upload, manual entry, or human IC approval commit.
            </p>
          </div>

          <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-[#EEF0F5]">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-[#D9DCE5] px-4 py-2 text-xs font-semibold text-[#3F4863] hover:bg-[#FBFBFC]"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="inline-flex items-center gap-2 rounded-lg bg-[#0E1A36] hover:bg-[#1C2A52] text-[#FBFBFC] px-5 py-2 text-xs font-semibold shadow-sm"
            >
              <Plus className="w-3.5 h-3.5 text-[#8EA2F7]" />
              Create &amp; Switch to Fund
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
