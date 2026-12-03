'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  BarChart3,
  BookMarked,
  BookOpen,
  Briefcase,
  Building2,
  Calculator,
  ClipboardCheck,
  Cpu,
  FileSearch,
  FlaskConical,
  FolderKanban,
  KeyRound,
  Layers,
  Mail,
  Network,
  Plug,
  Plus,
  Search,
  Settings,
  ShieldCheck,
  Webhook,
  X,
} from 'lucide-react';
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
  group:
    | 'Deals'
    | 'Research & Decisions'
    | 'Portfolio'
    | 'Knowledge & Administration'
    | 'Fund Workspaces'
    | 'Portfolio Companies';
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
        id: 'nav-deal-rooms',
        group: 'Deals',
        label: 'Unified 10-Tab Deal Rooms',
        subtitle: 'Documents, 20-Check Forensics, 17-Cap Diligence, Memo Studio, Human IC Quorum & AI Assistant',
        icon: FolderKanban,
        action: () => onNavigate('deal-rooms'),
      },
      {
        id: 'nav-ic',
        group: 'Deals',
        label: 'Quick IC Screen & Batch CSV',
        subtitle: 'Quick pitch extraction, bottom-up TAM audit & inbound CSV triage',
        icon: ShieldCheck,
        action: () => onNavigate('ic'),
      },
      {
        id: 'nav-founder-portal',
        group: 'Deals',
        label: 'Founder Data Portal Manager',
        subtitle: 'Create scoped diligence requests & issue expiring HMAC /founder-portal/[token] links',
        icon: KeyRound,
        action: () => onNavigate('founder-portal'),
      },
      {
        id: 'nav-forensics',
        group: 'Research & Decisions',
        label: '20-Check Financial Forensics',
        subtitle: '8-Dimension Financial Quality Assessment & explicit FX reconciliation policy',
        icon: FileSearch,
        action: () => onNavigate('forensics'),
      },
      {
        id: 'nav-decision-graph',
        group: 'Research & Decisions',
        label: 'Investment Decision Graph',
        subtitle: '11-role interactive node-edge graph with version-preserving impact propagation',
        icon: Network,
        action: () => onNavigate('decision-graph'),
      },
      {
        id: 'nav-studio',
        group: 'Research & Decisions',
        label: 'Deep Lab & ThesisRadar Handoff',
        subtitle: 'Multi-doc sensitivity charts, sector frameworks & ThesisRadar Handoff 1.0',
        icon: FlaskConical,
        action: () => onNavigate('studio'),
      },
      {
        id: 'nav-portfolio',
        group: 'Portfolio',
        label: 'Portfolio & Reserve Ledger',
        subtitle: 'Founder update NLP, follow-on reserve optimizer & LP reporting',
        icon: Briefcase,
        action: () => onNavigate('portfolio'),
      },
      {
        id: 'nav-interventions',
        group: 'Portfolio',
        label: 'Interventions & Thesis Drift Timeline',
        subtitle: 'Partner-gated proposed → approved → completed → outcome workflow',
        icon: ClipboardCheck,
        action: () => onNavigate('interventions'),
      },
      {
        id: 'nav-fund-lab',
        group: 'Portfolio',
        label: 'Fund Construction Lab',
        subtitle: 'Deterministic fee drag, fund-returner math, 4 power-law scenarios & PME',
        icon: Calculator,
        action: () => onNavigate('fund-lab'),
      },
      {
        id: 'act-founder-email',
        group: 'Portfolio',
        label: 'Ingest Founder Update Email',
        subtitle: 'Parse raw monthly founder email & diff against IC underwriting baseline',
        icon: Mail,
        action: () => onOpenFounderUpdate(),
      },
      {
        id: 'nav-memory',
        group: 'Knowledge & Administration',
        label: 'Institutional Memory 2.0',
        subtitle: '6-type Fund Knowledge Graph & anti-hindsight historical Q&A with sample guard',
        icon: BookMarked,
        action: () => onNavigate('memory'),
      },
      {
        id: 'nav-providers',
        group: 'Knowledge & Administration',
        label: 'Provider & Integration Center',
        subtitle: 'Honest readiness status & live Test Connection across Neon, OpenRouter, Tavily & CRM',
        icon: Plug,
        action: () => onNavigate('providers'),
      },
      {
        id: 'nav-integrations',
        group: 'Knowledge & Administration',
        label: 'Webhooks & Outbound Alerts',
        subtitle: 'SSRF-safe Slack, Affinity & Notion deal sync',
        icon: Webhook,
        action: () => onNavigate('integrations'),
      },
      {
        id: 'nav-evals',
        group: 'Knowledge & Administration',
        label: 'AI Trust & Evals',
        subtitle: 'Ablation Study & unseen adversarial evaluation ledger',
        icon: BarChart3,
        action: () => onNavigate('evals'),
      },
      {
        id: 'nav-arch',
        group: 'Knowledge & Administration',
        label: 'Architecture',
        subtitle: 'Closed-loop IC ↔ Portfolio multi-agent DAG schematic',
        icon: Cpu,
        action: () => onNavigate('architecture'),
      },
      {
        id: 'nav-settings',
        group: 'Knowledge & Administration',
        label: 'Settings & Team',
        subtitle: 'Multi-Fund mandates, firm branding, IC Team Roster & BYOK LLMs',
        icon: Settings,
        action: () => onNavigate('settings'),
      },
      {
        id: 'nav-guide',
        group: 'Knowledge & Administration',
        label: 'Workspace Home & Onboarding',
        subtitle: 'Clean empty-workspace launch checklist & operating cadence',
        icon: BookOpen,
        action: () => onNavigate('guide'),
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

    const companyItems: PaletteItem[] = portfolio.map((c) => ({
      id: `comp-${c.id}`,
      group: 'Portfolio Companies',
      label: c.companyName,
      subtitle: `${c.sector} · MRR $${c.mrrK}K · Cash $${c.cashOnHandM}M · Inspect Drift`,
      icon: Building2,
      action: () => onInspectCompany(c.id),
    }));

    return [...navItems, ...fundItems, ...companyItems];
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
    'Deals',
    'Research & Decisions',
    'Portfolio',
    'Knowledge & Administration',
    'Fund Workspaces',
    'Portfolio Companies',
  ];

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center pt-[10vh] px-4 bg-[#0E1A36]/55 backdrop-blur-[2px]"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Command Palette"
    >
      <div
        className="w-full max-w-xl rounded-2xl bg-[#FFFFFF] border border-[#D9DCE5] shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-3 px-4 py-3.5 border-b border-[#EEF0F5] bg-[#FBFBFC]">
          <Search className="w-4 h-4 text-[#1E3FBF] shrink-0" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Jump to workspace view, screen a deal, or inspect a portfolio company..."
            className="flex-1 bg-transparent text-sm text-[#121A2E] placeholder:text-[#8A8D98] focus:outline-none"
          />
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded-md text-[#5E6680] hover:text-[#121A2E] hover:bg-[#E3E6EE]"
            aria-label="Close command palette"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="max-h-[58vh] overflow-y-auto p-2 space-y-3">
          {filtered.length === 0 ? (
            <div className="py-10 text-center text-sm text-[#5E6680]">
              No matching views, deals, or portfolio companies for &ldquo;{query}&rdquo;.
            </div>
          ) : (
            groups.map((grp) => {
              const groupItems = filtered.filter((i) => i.group === grp);
              if (!groupItems.length) return null;
              return (
                <div key={grp}>
                  <div className="px-3 py-1 text-[10px] font-mono uppercase tracking-[0.14em] text-[#1E3FBF] font-semibold">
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
                              ? 'bg-[#0E1A36] text-[#FBFBFC]'
                              : 'text-[#121A2E] hover:bg-[#FBFBFC]'
                          }`}
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <Icon
                              className={`w-4 h-4 shrink-0 ${
                                isActive ? 'text-[#8EA2F7]' : 'text-[#5E6680]'
                              }`}
                            />
                            <div className="min-w-0">
                              <div className="text-sm font-medium truncate">{item.label}</div>
                              <div
                                className={`text-xs truncate ${
                                  isActive ? 'text-[#C2C6D3]' : 'text-[#5E6680]'
                                }`}
                              >
                                {item.subtitle}
                              </div>
                            </div>
                          </div>
                          <ArrowRight
                            className={`w-3.5 h-3.5 shrink-0 ${
                              isActive ? 'text-[#8EA2F7]' : 'text-[#C4BBA8]'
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

        <div className="px-4 py-2.5 border-t border-[#EEF0F5] bg-[#FBFBFC] flex items-center justify-between text-[11px] text-[#5E6680] font-mono">
          <span>↑↓ navigate · ↵ select</span>
          <span>ESC to dismiss</span>
        </div>
      </div>
    </div>
  );
}
