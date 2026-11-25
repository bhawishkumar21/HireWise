import { Check, Circle } from "lucide-react";
import Link from "next/link";
import { Card, CardHeader } from "@/components/ui/card";
import { ScoreRing } from "@/components/ui/score-ring";
import { profileCompletion } from "@/lib/candidates/completion";
import type { CandidateProfile } from "@/lib/candidates/types";

interface ProfileCompletionCardProps {
  profile: CandidateProfile;
  /** Base path for "fix it" links: "/portal/profile" or "/hr/candidates/:id". */
  profileHref: string;
  /** Where the resume item links to. */
  resumeHref: string;
  compact?: boolean;
}

export function ProfileCompletionCard({ profile, profileHref, resumeHref, compact = false }: ProfileCompletionCardProps) {
  const { percent, items } = profileCompletion(profile);
  const todo = items.filter((i) => !i.done);

  return (
    <Card as="section" aria-labelledby="completion-title">
      <CardHeader
        title={<span id="completion-title">Profile completion</span>}
        description={percent === 100 ? "Everything recruiters look for is filled in." : `${todo.length} step${todo.length === 1 ? "" : "s"} left`}
      />
      <div className="flex items-center gap-5 px-5 pt-4 pb-5 sm:px-6">
        <ScoreRing value={percent} size={compact ? 72 : 88} label="complete" />
        <ul className="flex min-w-0 flex-1 flex-col gap-1.5 text-sm">
          {(compact ? todo.slice(0, 4) : items).map((i) => (
            <li key={i.key} className="flex items-center gap-2">
              {i.done ? (
                <Check className="size-4 shrink-0 text-success" strokeWidth={3} aria-label="done" />
              ) : (
                <Circle className="size-4 shrink-0 text-fg-subtle" aria-label="to do" />
              )}
              {i.done ? (
                <span className="truncate text-fg-subtle line-through decoration-fg-subtle/40">{i.label}</span>
              ) : (
                <Link href={i.anchor === "resume" ? resumeHref : `${profileHref}${i.anchor}`} className="truncate font-medium text-fg hover:text-brand-ink hover:underline">
                  {i.label}
                </Link>
              )}
            </li>
          ))}
          {compact && todo.length === 0 && <li className="text-fg-muted">Your profile is complete. 🎉</li>}
        </ul>
      </div>
    </Card>
  );
}
