"use client";

import { Check, ExternalLink, FileText, Mail, Phone, Sparkles, Video, X } from "lucide-react";
import { Avatar } from "@/components/ui/avatar";
import { ScoreBadge, StatusBadge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Disclosure, DisclosureGroup } from "@/components/ui/disclosure";
import { LocalTime } from "@/components/ui/local-time";
import { Meter } from "@/components/ui/meter";
import { cn } from "@/lib/cn";
import { formatDateUTC, STATUS_META } from "@/lib/format";
import type { ScreeningCard } from "@/lib/types";

export type DecisionKind = "approve" | "reject";

interface CandidateCardProps {
  card: ScreeningCard;
  onDecision: (card: ScreeningCard, kind: DecisionKind) => void;
}

const DECIDABLE = new Set(["submitted", "pending_hr", "approved"]);

export function CandidateCard({ card, onDecision }: CandidateCardProps) {
  const name = card.pii?.full_name ?? card.candidate_code;
  const matched = new Set(card.extracted_skills.map((s) => s.toLowerCase()));
  const canDecide = DECIDABLE.has(card.status);

  return (
    <Card as="article" className="flex flex-col" aria-label={`Application from ${name}`}>
      <div className="flex flex-col gap-4 p-5 sm:p-6">
        {/* Summary */}
        <div className="flex items-start gap-4">
          <Avatar name={card.pii?.full_name} />
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1.5">
              <h3 className={cn("truncate font-bold text-fg", !card.pii && "font-mono text-sm tracking-wide")}>{name}</h3>
              <StatusBadge status={card.status} />
            </div>
            <p className="mt-1 truncate text-sm text-fg-muted">
              {card.job_title} <span className="text-fg-subtle">· {card.department}</span>
            </p>
            <p className="mt-0.5 text-xs text-fg-subtle">Applied {formatDateUTC(card.applied_at)}</p>
          </div>
          <ScoreBadge score={card.ai_overall_score} threshold={card.min_passing_score} />
        </div>

        {card.pii && (
          <div className="flex flex-wrap gap-x-4 gap-y-1.5 text-xs text-fg-muted">
            <a className="inline-flex items-center gap-1.5 hover:text-brand-ink" href={`mailto:${card.pii.email}`}>
              <Mail className="size-3.5" aria-hidden /> {card.pii.email}
            </a>
            <span className="inline-flex items-center gap-1.5">
              <Phone className="size-3.5" aria-hidden /> {card.pii.phone}
            </span>
            {card.pii.resume_url && (
              <a
                className="inline-flex items-center gap-1.5 font-semibold text-brand-ink hover:underline"
                href={card.pii.resume_url}
                target="_blank"
                rel="noreferrer"
              >
                <FileText className="size-3.5" aria-hidden /> Resume <ExternalLink className="size-3" aria-hidden />
              </a>
            )}
          </div>
        )}

        {card.ai_summary && (
          <div className="rounded-xl border border-ai/15 bg-ai-soft/50 px-3.5 py-2.5">
            <p className="flex items-center gap-1.5 text-[0.6875rem] font-semibold tracking-wide text-ai-ink uppercase">
              <Sparkles className="size-3" aria-hidden /> AI summary
            </p>
            <p className="mt-1 line-clamp-2 text-sm text-fg-muted">{card.ai_summary}</p>
          </div>
        )}

        {card.interview && (
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-xl border border-line bg-subtle/50 px-3.5 py-2.5 text-xs text-fg-muted">
            <Video className="size-4 text-brand-ink" aria-hidden />
            <span className="font-semibold text-fg">Interview</span>
            <LocalTime iso={card.interview.start_time} />
            {card.interview.interviewer_name && <span>with {card.interview.interviewer_name}</span>}
            {card.interview.mode && <span className="capitalize">· {card.interview.mode}</span>}
            {card.interview.meeting_link && (
              <a href={card.interview.meeting_link} target="_blank" rel="noreferrer" className="font-semibold text-brand-ink hover:underline">
                Join link
              </a>
            )}
          </div>
        )}

        {/* Progressive disclosure: dense metrics live behind toggles */}
        <DisclosureGroup>
          <Disclosure
            title="AI score breakdown"
            meta={card.breakdown ? `${card.breakdown.skills.length + card.breakdown.criteria.length} criteria` : "Not available"}
          >
            {card.breakdown ? (
              <div className="flex flex-col gap-3.5">
                {card.breakdown.skills.map((s) => {
                  const ok = s.matched ?? matched.has(s.skill.toLowerCase());
                  return (
                    <Meter
                      key={s.skill}
                      label={s.skill}
                      value={s.score}
                      tag={[s.mandatory ? "must-have" : null, s.weightage !== undefined ? `${s.weightage}% weight` : null]
                        .filter(Boolean)
                        .join(" · ")}
                      marker={
                        ok ? (
                          <Check className="size-3.5 self-center text-success" strokeWidth={3} aria-label="found" />
                        ) : (
                          <X className="size-3.5 self-center text-danger" strokeWidth={3} aria-label="not found" />
                        )
                      }
                    />
                  );
                })}
                {card.breakdown.criteria.map((c) => (
                  <Meter key={c.key} label={c.label} value={c.score} tone="ai" />
                ))}
                {card.breakdown.notes && <p className="text-xs text-fg-subtle">{card.breakdown.notes}</p>}
                <p className="text-xs text-fg-subtle">Pass threshold for this role: {card.min_passing_score}%</p>
              </div>
            ) : (
              <p className="text-sm text-fg-subtle">The AI has not scored this resume yet.</p>
            )}
          </Disclosure>

          <Disclosure title="Skills" meta={`${card.extracted_skills.length} found · ${card.missing_skills.length} missing`}>
            <div className="flex flex-col gap-4">
              <SkillGroup label="Extracted from resume" skills={card.extracted_skills} kind="have" />
              <SkillGroup label="Missing for this role" skills={card.missing_skills} kind="missing" />
            </div>
          </Disclosure>

          <Disclosure title="Status audit log" meta={`${card.history.length} events`}>
            {card.history.length === 0 ? (
              <p className="text-sm text-fg-subtle">No status changes recorded.</p>
            ) : (
              <ol className="relative ml-1 flex flex-col gap-4 border-l border-line pl-5">
                {card.history.map((h) => (
                  <li key={h.history_id} className="relative text-sm">
                    <span
                      className="absolute top-1.5 -left-[25px] size-2.5 rounded-full ring-4 ring-surface"
                      style={{ background: STATUS_META[h.new_status].color }}
                      aria-hidden
                    />
                    <p className="text-fg">
                      {h.old_status ? <span className="text-fg-muted">{STATUS_META[h.old_status].label} → </span> : null}
                      <strong className="font-semibold">{STATUS_META[h.new_status].label}</strong>
                      <span className="text-fg-subtle"> · by {h.changed_by}</span>
                    </p>
                    {h.note && <p className="mt-0.5 text-xs text-fg-muted">{h.note}</p>}
                    <LocalTime iso={h.changed_at} className="text-xs text-fg-subtle" />
                  </li>
                ))}
              </ol>
            )}
          </Disclosure>
        </DisclosureGroup>
      </div>

      {canDecide && (
        <div className="mt-auto flex flex-wrap justify-end gap-2 border-t border-line px-5 py-3.5 sm:px-6">
          <Button variant="danger-soft" size="sm" onClick={() => onDecision(card, "reject")}>
            Reject
          </Button>
          <Button size="sm" onClick={() => onDecision(card, "approve")}>
            {card.status === "approved" ? "Schedule interview" : "Approve & schedule"}
          </Button>
        </div>
      )}
    </Card>
  );
}

function SkillGroup({ label, skills, kind }: { label: string; skills: string[]; kind: "have" | "missing" }) {
  return (
    <div>
      <p className="mb-2 text-xs font-semibold text-fg-subtle">{label}</p>
      {skills.length === 0 ? (
        <p className="text-sm text-fg-subtle">{kind === "have" ? "None extracted yet." : "Nothing missing."}</p>
      ) : (
        <ul className="flex flex-wrap gap-1.5">
          {skills.map((s) => (
            <li
              key={s}
              className={cn(
                "rounded-full border px-2.5 py-0.5 text-xs font-medium",
                kind === "have" ? "border-line bg-surface text-fg-muted" : "border-dashed border-danger/50 text-danger-ink",
              )}
            >
              {kind === "missing" && <span className="sr-only">Missing: </span>}
              {s}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
