'use client';

import React, { useState } from 'react';
import { CheckCircle2, Clock, MessageSquareText, ThumbsDown, ThumbsUp, Users, XCircle } from 'lucide-react';
import type {
  FirmIdentity,
  PartnerIcVote,
  PartnerVoteChoice,
  TeamMember,
} from '@/lib/vc/types';

interface PartnerIcVotingCardProps {
  dealKey: string;
  companyName: string;
  teamRoster: TeamMember[];
  firmIdentity: FirmIdentity;
  votes: PartnerIcVote[];
  onCastVote: (dealKey: string, vote: PartnerIcVote) => void;
  onClearVote: (dealKey: string, partnerId: string) => void;
}

const VOTE_STYLE: Record<
  PartnerVoteChoice,
  { label: string; activeCls: string; pillCls: string }
> = {
  STRONG_YES: {
    label: 'Strong Yes',
    activeCls: 'bg-[#15803D] text-white border-[#15803D]',
    pillCls: 'bg-[#ECF3F0] text-[#15803D] border-[#B9CFC6]',
  },
  CONDITIONAL: {
    label: 'Conditional',
    activeCls: 'bg-[#0B3B2E] text-white border-[#0B3B2E]',
    pillCls: 'bg-[#ECF3F0] text-[#0B3B2E] border-[#D6C39A]',
  },
  PASS: {
    label: 'Pass',
    activeCls: 'bg-[#B91C1C] text-white border-[#B91C1C]',
    pillCls: 'bg-[#FEF2F2] text-[#B91C1C] border-[#FECACA]',
  },
};

export function PartnerIcVotingCard({
  dealKey,
  companyName,
  teamRoster,
  firmIdentity,
  votes,
  onCastVote,
  onClearVote,
}: PartnerIcVotingCardProps) {
  const [noteDrafts, setNoteDrafts] = useState<Record<string, string>>({});

  const voteMap = new Map(votes.map((v) => [v.partnerId, v]));
  const totalPartners = Math.max(1, teamRoster.length);
  const quorumRequired = Math.min(totalPartners, Math.max(1, firmIdentity.icQuorumRequired || 2));

  const strongYesCount = votes.filter((v) => v.vote === 'STRONG_YES').length;
  const conditionalCount = votes.filter((v) => v.vote === 'CONDITIONAL').length;
  const passCount = votes.filter((v) => v.vote === 'PASS').length;

  const quorumMet = strongYesCount >= quorumRequired;
  const declinedByQuorum = !quorumMet && passCount >= quorumRequired;
  const progressPct = Math.min(100, Math.round((strongYesCount / quorumRequired) * 100));

  const handleSelectVote = (member: TeamMember, choice: PartnerVoteChoice) => {
    const existing = voteMap.get(member.id);
    const noteText =
      noteDrafts[member.id] !== undefined ? noteDrafts[member.id] : existing?.note || '';

    onCastVote(dealKey, {
      partnerId: member.id,
      partnerName: member.name,
      partnerRole: member.role,
      partnerInitials: member.initials,
      vote: choice,
      note: noteText.trim(),
      updatedAt: new Date().toISOString(),
    });
  };

  const handleCommitNote = (member: TeamMember) => {
    const existing = voteMap.get(member.id);
    if (!existing) return;
    const noteText = (noteDrafts[member.id] ?? existing.note).trim();
    if (noteText === existing.note) return;
    onCastVote(dealKey, {
      ...existing,
      note: noteText,
      updatedAt: new Date().toISOString(),
    });
  };

  return (
    <div className="px-6 py-4 bg-white border-b border-[#E2E4DD] space-y-3.5">
      {/* Quorum Progress Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-lg bg-[#0B3B2E] text-[#D6C39A] flex items-center justify-center shrink-0">
            <Users className="w-4 h-4" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs text-[#0B3B2E] font-semibold">
                Partner votes
              </span>
              <span className="text-xs font-mono text-[#5F6B65]">· {firmIdentity.firmName}</span>
            </div>
            <h3 className="font-serif text-base font-semibold text-[#111715]">
              Votes so far: {companyName}
            </h3>
          </div>
        </div>

        {/* Live Quorum Status Badge */}
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="hidden sm:flex items-center gap-1.5 text-xs font-mono text-[#5F6B65]">
            <span className="text-[#15803D] font-semibold">{strongYesCount} Yes</span>
            <span>·</span>
            <span className="text-[#0B3B2E] font-semibold">{conditionalCount} Cond.</span>
            <span>·</span>
            <span className="text-[#B91C1C] font-semibold">{passCount} Pass</span>
          </div>

          <div
            className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-mono font-semibold ${
              quorumMet
                ? 'bg-[#ECF3F0] border-[#15803D] text-[#15803D]'
                : declinedByQuorum
                ? 'bg-[#FEF2F2] border-[#FECACA] text-[#B91C1C]'
                : 'bg-[#ECF3F0] border-[#D6C39A] text-[#0B3B2E]'
            }`}
          >
            {quorumMet ? (
              <CheckCircle2 className="w-3.5 h-3.5" />
            ) : declinedByQuorum ? (
              <XCircle className="w-3.5 h-3.5" />
            ) : (
              <Clock className="w-3.5 h-3.5" />
            )}
            <span>
              {quorumMet
                ? `${strongYesCount}/${quorumRequired} Partners Approved — Quorum Met`
                : declinedByQuorum
                ? `${passCount}/${quorumRequired} Partners Passed — IC Declined`
                : `${strongYesCount}/${quorumRequired} Approved — Quorum Pending`}
            </span>
          </div>
        </div>
      </div>

      {/* Quorum Progress Bar */}
      <div className="h-1.5 w-full rounded-full bg-[#F0F1EC] overflow-hidden">
        <div
          className={`h-full rounded-full transition-all duration-300 ${
            quorumMet ? 'bg-[#15803D]' : declinedByQuorum ? 'bg-[#B91C1C]' : 'bg-[#0B3B2E]'
          }`}
          style={{ width: `${declinedByQuorum ? 100 : progressPct}%` }}
        />
      </div>

      {/* Partner Roster Live Voting Rows */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-2.5">
        {teamRoster.map((member) => {
          const existing = voteMap.get(member.id);
          const noteVal =
            noteDrafts[member.id] !== undefined ? noteDrafts[member.id] : existing?.note || '';

          return (
            <div
              key={member.id}
              className={`rounded-xl border p-3 space-y-2.5 transition-colors ${
                existing
                  ? 'border-[#D4CBB8] bg-[#F7F7F3]'
                  : 'border-[#E2E4DD] bg-white hover:border-[#D4CBB8]'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <div className="w-7 h-7 rounded-full bg-[#0B3B2E] text-[#D6C39A] font-mono text-xs font-bold flex items-center justify-center shrink-0 border border-[#0B3B2E]/40">
                    {member.initials}
                  </div>
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-[#111715] truncate">{member.name}</div>
                    <div className="text-xs text-[#5F6B65] truncate">{member.role}</div>
                  </div>
                </div>
                {existing && (
                  <button
                    type="button"
                    onClick={() => {
                      onClearVote(dealKey, member.id);
                      setNoteDrafts((prev) => ({ ...prev, [member.id]: '' }));
                    }}
                    className="text-xs font-mono text-[#5F6B65] hover:text-[#B91C1C]"
                    title="Clear vote"
                  >
                    Clear
                  </button>
                )}
              </div>

              {/* 3 Vote Buttons */}
              <div className="grid grid-cols-3 gap-1.5">
                {(['STRONG_YES', 'CONDITIONAL', 'PASS'] as PartnerVoteChoice[]).map((choice) => {
                  const isSelected = existing?.vote === choice;
                  const meta = VOTE_STYLE[choice];
                  return (
                    <button
                      key={choice}
                      type="button"
                      onClick={() => handleSelectVote(member, choice)}
                      className={`inline-flex items-center justify-center gap-1 rounded-lg border px-1.5 py-1.5 text-[10px] font-semibold transition-colors ${
                        isSelected
                          ? meta.activeCls
                          : 'border-[#E2E4DD] bg-white hover:bg-[#F7F7F3] text-[#4E5A54]'
                      }`}
                    >
                      {choice === 'STRONG_YES' && <ThumbsUp className="w-2.5 h-2.5" />}
                      {choice === 'PASS' && <ThumbsDown className="w-2.5 h-2.5" />}
                      <span>{meta.label}</span>
                    </button>
                  );
                })}
              </div>

              {/* Short Conviction Note */}
              <div className="relative">
                <MessageSquareText className="w-3 h-3 text-[#5F6B65] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={noteVal}
                  onChange={(e) => setNoteDrafts((prev) => ({ ...prev, [member.id]: e.target.value }))}
                  onBlur={() => handleCommitNote(member)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleCommitNote(member);
                    }
                  }}
                  placeholder={
                    existing ? 'Why? (saved for you)' : 'Why are you voting this way?'
                  }
                  className="w-full rounded-lg border border-[#E2E4DD] bg-white pl-7 pr-2.5 py-1.5 text-xs text-[#111715] placeholder:text-[#9699A3] focus:border-[#0B3B2E] focus:outline-none"
                />
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
