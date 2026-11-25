import { Check, CircleHelp, X } from "lucide-react";
import { Card, CardHeader } from "@/components/ui/card";
import { cn } from "@/lib/cn";
import type { SkillResult } from "@/lib/ai/scoring";

const SOURCE: Record<SkillResult["source"], string> = {
  ai: "AI evidence",
  resume_skills: "Listed on resume",
  not_assessed: "Not found in resume",
};

/** Every job skill with its status and the evidence behind it. */
export function SkillMatchList({ skills }: { skills: SkillResult[] }) {
  const required = skills.filter((s) => s.required);
  const optional = skills.filter((s) => !s.required);
  return (
    <Card as="section" aria-labelledby="skills-title">
      <CardHeader
        title={<span id="skills-title">Skills match</span>}
        description={`${required.filter((s) => s.status !== "absent").length}/${required.length} required · ${optional.filter((s) => s.status !== "absent").length}/${optional.length} optional`}
      />
      <div className="grid gap-5 px-5 pt-4 pb-5 sm:px-6 md:grid-cols-2">
        <Group title="Required skills" skills={required} />
        <Group title="Optional skills" skills={optional} />
      </div>
    </Card>
  );
}

function Group({ title, skills }: { title: string; skills: SkillResult[] }) {
  return (
    <div>
      <h3 className="mb-2 text-xs font-semibold tracking-wider text-fg-subtle uppercase">{title}</h3>
      {skills.length === 0 ? (
        <p className="text-sm text-fg-subtle">None listed on the job.</p>
      ) : (
        <ul className="flex flex-col gap-2">
          {skills.map((s) => (
            <li key={s.skill} className="flex items-start gap-2.5 text-sm">
              <span
                className={cn(
                  "mt-0.5 inline-flex size-5 shrink-0 items-center justify-center rounded-full",
                  s.status === "present" ? "bg-success-soft text-success-ink" : s.status === "related" ? "bg-info-soft text-info-ink" : "bg-danger-soft text-danger-ink",
                )}
                aria-hidden
              >
                {s.status === "present" ? <Check className="size-3" strokeWidth={3} /> : s.status === "related" ? <CircleHelp className="size-3" /> : <X className="size-3" strokeWidth={3} />}
              </span>
              <div className="min-w-0">
                <p className="font-semibold text-fg">
                  {s.skill} <span className="text-xs font-medium text-fg-subtle">· {s.status === "present" ? "matched" : s.status === "related" ? "related skill" : s.required ? "missing" : "not found"}</span>
                </p>
                <p className="text-xs text-fg-muted">{s.evidence ?? SOURCE[s.source]}</p>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
