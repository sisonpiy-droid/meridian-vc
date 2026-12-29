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
  Home,
  Kanban,
  KeyRound,
  Layers,
  Mail,
  Network,
  Plug,
  Plus,
  Scale,
  Search,
  Settings,
  ShieldCheck,
  Webhook,
  X,
} from 'lucide-react';
import type { DealInput, FundWorkspace, PortfolioCompany } from '@/lib/vc/types';
import { formatMoneyM } from './formatters';
import type { WorkspaceView } from './navTypes';
import { VIEW_INFO } from './viewInfo';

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
    | 'Numbers'
    | 'Portfolio'
    | 'More'
    | 'Your funds'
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
        id: 'nav-home',
        group: 'Deals',
        label: 'Home: check a deck',
        subtitle: 'Compare a pitch deck with the accounts',
        icon: Home,
        action: () => onNavigate('home'),
      },
      {
        id: 'nav-pipeline',
        group: 'Deals',
        label: VIEW_INFO['pipeline'].title,
        subtitle: VIEW_INFO['pipeline'].what,
        icon: Kanban,
        action: () => onNavigate('pipeline'),
      },
      {
        id: 'nav-deal-rooms',
        group: 'Deals',
        label: VIEW_INFO['deal-rooms'].title,
        subtitle: VIEW_INFO['deal-rooms'].what,
        icon: FolderKanban,
        action: () => onNavigate('deal-rooms'),
      },
      {
        id: 'nav-ic',
        group: 'Deals',
        label: VIEW_INFO['ic'].title,
        subtitle: VIEW_INFO['ic'].what,
        icon: ShieldCheck,
        action: () => onNavigate('ic'),
      },
      {
        id: 'nav-founder-portal',
        group: 'Deals',
        label: VIEW_INFO['founder-portal'].title,
        subtitle: VIEW_INFO['founder-portal'].what,
        icon: KeyRound,
        action: () => onNavigate('founder-portal'),
      },
      {
        id: 'nav-term-sheet',
        group: 'Numbers',
        label: VIEW_INFO['term-sheet'].title,
        subtitle: VIEW_INFO['term-sheet'].what,
        icon: Scale,
        action: () => onNavigate('term-sheet'),
      },
      {
        id: 'nav-fund-lab',
        group: 'Numbers',
        label: VIEW_INFO['fund-lab'].title,
        subtitle: VIEW_INFO['fund-lab'].what,
        icon: Calculator,
        action: () => onNavigate('fund-lab'),
      },
      {
        id: 'nav-forensics',
        group: 'Numbers',
        label: VIEW_INFO['forensics'].title,
        subtitle: VIEW_INFO['forensics'].what,
        icon: FileSearch,
        action: () => onNavigate('forensics'),
      },
      {
        id: 'nav-portfolio',
        group: 'Portfolio',
        label: VIEW_INFO['portfolio'].title,
        subtitle: VIEW_INFO['portfolio'].what,
        icon: Briefcase,
        action: () => onNavigate('portfolio'),
      },
      {
        id: 'nav-interventions',
        group: 'Portfolio',
        label: VIEW_INFO['interventions'].title,
        subtitle: VIEW_INFO['interventions'].what,
        icon: ClipboardCheck,
        action: () => onNavigate('interventions'),
      },
      {
        id: 'act-founder-email',
        group: 'Portfolio',
        label: 'Paste a founder’s update',
        subtitle: 'See what changed against the plan',
        icon: Mail,
        action: () => onOpenFounderUpdate(),
      },
      {
        id: 'nav-decision-graph',
        group: 'More',
        label: VIEW_INFO['decision-graph'].title,
        subtitle: VIEW_INFO['decision-graph'].what,
        icon: Network,
        action: () => onNavigate('decision-graph'),
      },
      {
        id: 'nav-studio',
        group: 'More',
        label: VIEW_INFO['studio'].title,
        subtitle: VIEW_INFO['studio'].what,
        icon: FlaskConical,
        action: () => onNavigate('studio'),
      },
      {
        id: 'nav-memory',
        group: 'More',
        label: VIEW_INFO['memory'].title,
        subtitle: VIEW_INFO['memory'].what,
        icon: BookMarked,
        action: () => onNavigate('memory'),
      },
      {
        id: 'nav-providers',
        group: 'More',
        label: VIEW_INFO['providers'].title,
        subtitle: VIEW_INFO['providers'].what,
        icon: Plug,
        action: () => onNavigate('providers'),
      },
      {
        id: 'nav-integrations',
        group: 'More',
        label: VIEW_INFO['integrations'].title,
        subtitle: VIEW_INFO['integrations'].what,
        icon: Webhook,
        action: () => onNavigate('integrations'),
      },
      {
        id: 'nav-evals',
        group: 'More',
        label: VIEW_INFO['evals'].title,
        subtitle: VIEW_INFO['evals'].what,
        icon: BarChart3,
        action: () => onNavigate('evals'),
      },
      {
        id: 'nav-arch',
        group: 'More',
        label: VIEW_INFO['architecture'].title,
        subtitle: VIEW_INFO['architecture'].what,
        icon: Cpu,
        action: () => onNavigate('architecture'),
      },
      {
        id: 'nav-settings',
        group: 'More',
        label: VIEW_INFO['settings'].title,
        subtitle: VIEW_INFO['settings'].what,
        icon: Settings,
        action: () => onNavigate('settings'),
      },
      {
        id: 'nav-guide',
        group: 'More',
        label: VIEW_INFO['guide'].title,
        subtitle: VIEW_INFO['guide'].what,
        icon: BookOpen,
        action: () => onNavigate('guide'),
      },
    ];

    const fundItems: PaletteItem[] = [
      ...workspaces.map((ws) => ({
        id: `ws-${ws.id}`,
        group: 'Your funds' as const,
        label: `${ws.fundProfile.fundName}${ws.id === activeWorkspaceId ? ' (Active)' : ''}`,
        subtitle: `${formatMoneyM(ws.fundProfile.fundSizeM, ws.fundProfile.currency, 0)} · ${ws.fundProfile.stageFocus} · ${ws.portfolio.length} portfolio cos`,
        icon: Layers,
        action: () => onSwitchWorkspace(ws.id),
      })),
      {
        id: 'ws-create-new',
        group: 'Your funds' as const,
        label: 'Add a fund',
        subtitle: 'With its own portfolio and deals',
        icon: Plus,
        action: () => onOpenCreateFund(),
      },
    ];

    const companyItems: PaletteItem[] = portfolio.map((c) => ({
      id: `comp-${c.id}`,
      group: 'Portfolio Companies',
      label: c.companyName,
      subtitle: `${c.sector}. Compare it with the plan`,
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
    'Numbers',
    'Portfolio',
    'More',
    'Your funds',
    'Portfolio Companies',
  ];

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center pt-[10vh] px-4 bg-[#111715]/45 backdrop-blur-[2px]"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Search"
    >
      <div
        className="w-full max-w-xl rounded-2xl bg-[#FFFFFF] border border-[#E2E4DD] sovereign-sheet-shadow overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-3 px-4 py-3.5 border-b border-[#E2E4DD] bg-[#F7F7F3]">
          <Search className="w-4 h-4 text-[#0B3B2E] shrink-0" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search pages, funds and companies"
            className="flex-1 bg-transparent text-sm text-[#111715] placeholder:text-[#5F6B65] focus:outline-none"
          />
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded-md text-[#4E5A54] hover:text-[#111715] hover:bg-[#E2E4DD]/60"
            aria-label="Close search"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="max-h-[58vh] overflow-y-auto p-2 space-y-3">
          {filtered.length === 0 ? (
            <div className="py-10 text-center text-sm text-[#4E5A54]">
              No matching views, deals, or portfolio companies for &ldquo;{query}&rdquo;.
            </div>
          ) : (
            groups.map((grp) => {
              const groupItems = filtered.filter((i) => i.group === grp);
              if (!groupItems.length) return null;
              return (
                <div key={grp}>
                  <div className="px-3 py-1 text-xs text-[#0B3B2E] font-semibold">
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
                              ? 'bg-[#0B3B2E] text-[#F7F7F3]'
                              : 'text-[#111715] hover:bg-[#F7F7F3]'
                          }`}
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <Icon
                              className={`w-4 h-4 shrink-0 ${
                                isActive ? 'text-[#D6C39A]' : 'text-[#4E5A54]'
                              }`}
                            />
                            <div className="min-w-0">
                              <div className="text-sm font-medium truncate">{item.label}</div>
                              <div
                                className={`text-xs truncate ${
                                  isActive ? 'text-[#C8DBD3]' : 'text-[#4E5A54]'
                                }`}
                              >
                                {item.subtitle}
                              </div>
                            </div>
                          </div>
                          <ArrowRight
                            className={`w-3.5 h-3.5 shrink-0 ${
                              isActive ? 'text-[#D6C39A]' : 'text-[#9A7B3E]'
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

        <div className="px-4 py-2.5 border-t border-[#E2E4DD] bg-[#F7F7F3] flex items-center justify-between text-xs text-[#4E5A54] font-mono">
          <span>↑↓ navigate · ↵ select</span>
          <span>ESC to dismiss</span>
        </div>
      </div>
    </div>
  );
}
