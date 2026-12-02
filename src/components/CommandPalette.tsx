'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  BarChart3,
  BookOpen,
  Briefcase,
  Building2,
  Cpu,
  FlaskConical,
  Layers,
  Mail,
  Plus,
  Search,
  Settings,
  ShieldCheck,
  Sparkles,
  Webhook,
  X,
} from 'lucide-react';
import { STARTER_DEALS } from '@/lib/vc/presets';
import type { DealInput, FundWorkspace, PortfolioCompany } from '@/lib/vc/types';
import { formatMoneyM } from './formatters';
import type { WorkspaceView } from './navTypes';

interface CommandPaletteProps {
  open: boolean;
  onClose: () => void;
  workspaces: FundWorkspace[];
  activeWorkspaceId: string;
  portfolio: PortfolioCompany[];
  onNavigate: (view: WorkspaceView) => void;
  onSwitchWorkspace: (workspaceId: string) => void;
  onOpenCreateFund: () => void;
  onRunStarterDeal: (deal: DealInput) => void;
  onOpenFounderUpdate: () => void;
  onInspectCompany: (companyId: string) => void;
}

interface PaletteItem {
  id: string;
  group: 'Navigation' | 'Fund Workspaces' | 'Quick Actions' | 'Portfolio Companies';
  label: string;
  subtitle: string;
  icon: React.ComponentType<{ className?: string }>;
  action: () => void;
}

export function CommandPalette({
  open,
  onClose,
  workspaces,
  activeWorkspaceId,
  portfolio,
  onNavigate,
  onSwitchWorkspace,
  onOpenCreateFund,
  onRunStarterDeal,
  onOpenFounderUpdate,
  onInspectCompany,
}: CommandPaletteProps) {
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  const items: PaletteItem[] = useMemo(() => {
    const navItems: PaletteItem[] = [
      {
        id: 'nav-guide',
        group: 'Navigation',
        label: 'How to Use',
        subtitle: '3-step launch checklist, 1-click guided quick-start & operating cadence',
        icon: BookOpen,
        action: () => onNavigate('guide'),
      },
      {
        id: 'nav-ic',
        group: 'Navigation',
        label: 'IC Diligence',
        subtitle: 'Quick Mode & Full Model audit, 3-Partner Debate & Partner IC Voting',
        icon: ShieldCheck,
        action: () => onNavigate('ic'),
      },
      {
        id: 'nav-portfolio',
        group: 'Navigation',
        label: 'Portfolio & Reserves',
        subtitle: 'Thesis drift detection, founder email NLP, Partner Leads & TVPI simulator',
        icon: Briefcase,
        action: () => onNavigate('portfolio'),
      },
      {
        id: 'nav-studio',
        group: 'Navigation',
        label: 'Deep Lab & Studio',
        subtitle: 'Multi-Doc Conflict Detector, Financial Sensitivity Lab, 6-Lens Virtual IC, Memo Studio & ThesisRadar Handoff',
        icon: FlaskConical,
        action: () => onNavigate('studio'),
      },
      {
        id: 'nav-integrations',
        group: 'Navigation',
        label: 'Integrations',
        subtitle: 'SSRF-safe Slack, Affinity CRM, and Notion deal sync',
        icon: Webhook,
        action: () => onNavigate('integrations'),
      },
      {
        id: 'nav-evals',
        group: 'Navigation',
        label: 'AI Trust & Evals',
        subtitle: '3-Arm Ablation Study & 28-case institutional audit ledger',
        icon: BarChart3,
        action: () => onNavigate('evals'),
      },
      {
        id: 'nav-arch',
        group: 'Navigation',
        label: 'Architecture',
        subtitle: 'Closed-loop IC ↔ Portfolio multi-agent DAG schematic',
        icon: Cpu,
        action: () => onNavigate('architecture'),
      },
      {
        id: 'nav-settings',
        group: 'Navigation',
        label: 'Settings & Team',
        subtitle: 'Multi-Fund mandates, White-Label branding, IC Team Roster & BYOK LLMs',
        icon: Settings,
        action: () => onNavigate('settings'),
      },
    ];

    const fundItems: PaletteItem[] = [
      ...workspaces.map((ws) => ({
        id: `ws-${ws.id}`,
        group: 'Fund Workspaces' as const,
        label: `${ws.fundProfile.fundName}${ws.id === activeWorkspaceId ? ' (Active)' : ''}`,
        subtitle: `${formatMoneyM(ws.fundProfile.fundSizeM, ws.fundProfile.currency, 0)} · ${ws.fundProfile.stageFocus} · ${ws.portfolio.length} portfolio cos`,
        icon: Layers,
        action: () => onSwitchWorkspace(ws.id),
      })),
      {
        id: 'ws-create-new',
        group: 'Fund Workspaces' as const,
        label: '+ Create New Fund Workspace',
        subtitle: 'Provision an isolated USD or INR fund with its own portfolio & IC ledger',
        icon: Plus,
        action: () => onOpenCreateFund(),
      },
    ];

    const actionItems: PaletteItem[] = [
      {
        id: 'act-founder-email',
        group: 'Quick Actions',
        label: 'Ingest Messy Founder Update Email',
        subtitle: 'Parse raw monthly update & diff against IC underwriting',
        icon: Mail,
        action: () => onOpenFounderUpdate(),
      },
      ...STARTER_DEALS.map((d) => ({
        id: `act-deal-${d.id}`,
        group: 'Quick Actions' as const,
        label: `Screen Deal: ${d.companyName}`,
        subtitle: `${d.sector} · ${d.geography} · GM ${d.grossMarginPct}%`,
        icon: Sparkles,
        action: () => onRunStarterDeal(d),
      })),
    ];

    const companyItems: PaletteItem[] = portfolio.map((c) => ({
      id: `comp-${c.id}`,
      group: 'Portfolio Companies',
      label: c.companyName,
      subtitle: `${c.sector} · MRR $${c.mrrK}K · Cash $${c.cashOnHandM}M · Inspect Drift`,
      icon: Building2,
      action: () => onInspectCompany(c.id),
    }));

    return [...navItems, ...fundItems, ...actionItems, ...companyItems];
  }, [
    workspaces,
    activeWorkspaceId,
    portfolio,
    onNavigate,
    onSwitchWorkspace,
    onOpenCreateFund,
    onOpenFounderUpdate,
    onRunStarterDeal,
    onInspectCompany,
  ]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return items;
    return items.filter(
      (i) =>
        i.label.toLowerCase().includes(q) ||
        i.subtitle.toLowerCase().includes(q) ||
        i.group.toLowerCase().includes(q)
    );
  }, [items, query]);

  useEffect(() => {
    if (open) {
      setQuery('');
      setActiveIndex(0);
      setTimeout(() => inputRef.current?.focus(), 20);
    }
  }, [open]);

  useEffect(() => {
    setActiveIndex(0);
  }, [query]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        setActiveIndex((prev) => (filtered.length ? (prev + 1) % filtered.length : 0));
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setActiveIndex((prev) =>
          filtered.length ? (prev - 1 + filtered.length) % filtered.length : 0
        );
      } else if (e.key === 'Enter' && filtered[activeIndex]) {
        e.preventDefault();
        filtered[activeIndex].action();
        onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, filtered, activeIndex, onClose]);

  if (!open) return null;

  const groups: Array<PaletteItem['group']> = [
    'Navigation',
    'Fund Workspaces',
    'Quick Actions',
    'Portfolio Companies',
  ];

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center pt-[10vh] px-4 bg-[#0B251F]/55 backdrop-blur-[2px]"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Command Palette"
    >
      <div
        className="w-full max-w-xl rounded-2xl bg-[#FFFFFF] border border-[#DFD9CC] shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-3 px-4 py-3.5 border-b border-[#EFECE3] bg-[#FAF8F3]">
          <Search className="w-4 h-4 text-[#8E6923] shrink-0" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Jump to workspace view, screen a deal, or inspect a portfolio company..."
            className="flex-1 bg-transparent text-sm text-[#10211B] placeholder:text-[#8A9891] focus:outline-none"
          />
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded-md text-[#6B7A74] hover:text-[#10211B] hover:bg-[#EAE4D7]"
            aria-label="Close command palette"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="max-h-[58vh] overflow-y-auto p-2 space-y-3">
          {filtered.length === 0 ? (
            <div className="py-10 text-center text-sm text-[#6B7A74]">
              No matching views, deals, or portfolio companies for &ldquo;{query}&rdquo;.
            </div>
          ) : (
            groups.map((grp) => {
              const groupItems = filtered.filter((i) => i.group === grp);
              if (!groupItems.length) return null;
              return (
                <div key={grp}>
                  <div className="px-3 py-1 text-[10px] font-mono uppercase tracking-[0.14em] text-[#8E6923] font-semibold">
                    {grp}
                  </div>
                  <div className="space-y-0.5">
                    {groupItems.map((item) => {
                      const flatIdx = filtered.findIndex((f) => f.id === item.id);
                      const isActive = flatIdx === activeIndex;
                      const Icon = item.icon;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onMouseEnter={() => setActiveIndex(flatIdx)}
                          onClick={() => {
                            item.action();
                            onClose();
                          }}
                          className={`w-full flex items-center justify-between gap-3 rounded-lg px-3 py-2.5 text-left transition-colors ${
                            isActive
                              ? 'bg-[#0B251F] text-[#FAF8F3]'
                              : 'text-[#10211B] hover:bg-[#FAF8F3]'
                          }`}
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <Icon
                              className={`w-4 h-4 shrink-0 ${
                                isActive ? 'text-[#D4AF37]' : 'text-[#6B7A74]'
                              }`}
                            />
                            <div className="min-w-0">
                              <div className="text-sm font-medium truncate">{item.label}</div>
                              <div
                                className={`text-xs truncate ${
                                  isActive ? 'text-[#C2D3CD]' : 'text-[#6B7A74]'
                                }`}
                              >
                                {item.subtitle}
                              </div>
                            </div>
                          </div>
                          <ArrowRight
                            className={`w-3.5 h-3.5 shrink-0 ${
                              isActive ? 'text-[#D4AF37]' : 'text-[#C4BBA8]'
                            }`}
                          />
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })
          )}
        </div>

        <div className="px-4 py-2.5 border-t border-[#EFECE3] bg-[#FAF8F3] flex items-center justify-between text-[11px] text-[#6B7A74] font-mono">
          <span>↑↓ navigate · ↵ select</span>
          <span>ESC to dismiss</span>
        </div>
      </div>
    </div>
  );
}
