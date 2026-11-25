import { Eye, FileCheck2, FileX2, Pencil } from "lucide-react";
import Link from "next/link";
import { Avatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Table, TBody, TD, TH, THead, TR } from "@/components/ui/table";
import { EDUCATION_LEVEL_LABEL, formatExperienceMonths } from "@/lib/candidates/format";
import type { CandidateListItem } from "@/lib/candidates/types";
import { formatDateUTC } from "@/lib/format";
import { DeleteCandidateButton } from "./delete-candidate-button";

/** Table on md+ screens, stacked cards on phones. */
export function CandidatesTable({ candidates }: { candidates: CandidateListItem[] }) {
  return (
    <>
      <div className="hidden md:block">
        <Table caption="Candidates">
          <THead>
            <tr>
              <TH>Candidate</TH>
              <TH>Email</TH>
              <TH>Phone</TH>
              <TH>Education</TH>
              <TH>Experience</TH>
              <TH>Skills</TH>
              <TH>Resume</TH>
              <TH>Added</TH>
              <TH className="text-right">
                <span className="sr-only">Actions</span>
              </TH>
            </tr>
          </THead>
          <TBody>
            {candidates.map((c) => (
              <TR key={c.candidate_id}>
                <TD className="min-w-[12rem]">
                  <div className="flex items-center gap-3">
                    <Avatar name={c.full_name} src={c.avatarUrl} size="sm" />
                    <div className="min-w-0">
                      <Link href={`/hr/candidates/${c.candidate_id}`} className="block truncate font-semibold text-fg hover:text-brand-ink hover:underline">
                        {c.full_name}
                      </Link>
                      {c.status === "inactive" ? <Badge>Inactive</Badge> : c.professional_headline && <p className="max-w-[14rem] truncate text-xs text-fg-subtle">{c.professional_headline}</p>}
                    </div>
                  </div>
                </TD>
                <TD className="max-w-[14rem] truncate">
                  <a href={`mailto:${c.email}`} className="hover:text-brand-ink hover:underline">
                    {c.email}
                  </a>
                </TD>
                <TD className="whitespace-nowrap">{c.phone ?? <Muted />}</TD>
                <TD className="min-w-[9rem]">
                  {c.highest_level ? (
                    <>
                      <p className="text-fg">{EDUCATION_LEVEL_LABEL[c.highest_level]}</p>
                      <p className="max-w-[12rem] truncate text-xs text-fg-subtle">{c.highest_degree}</p>
                    </>
                  ) : (
                    <Muted />
                  )}
                </TD>
                <TD className="whitespace-nowrap">{c.total_experience_months ? formatExperienceMonths(c.total_experience_months) : <Muted />}</TD>
                <TD className="min-w-[11rem]">
                  <SkillChips skills={c.technical_skills} />
                </TD>
                <TD>
                  <ResumeFlag has={c.has_resume} count={c.resume_count} />
                </TD>
                <TD className="whitespace-nowrap">{formatDateUTC(c.created_at)}</TD>
                <TD className="text-right">
                  <RowActions c={c} />
                </TD>
              </TR>
            ))}
          </TBody>
        </Table>
      </div>

      <ul className="flex flex-col divide-y divide-line border-t border-line md:hidden">
        {candidates.map((c) => (
          <li key={c.candidate_id} className="flex flex-col gap-3 px-5 py-4">
            <div className="flex items-start gap-3">
              <Avatar name={c.full_name} src={c.avatarUrl} />
              <div className="min-w-0 flex-1">
                <Link href={`/hr/candidates/${c.candidate_id}`} className="block truncate font-semibold text-fg hover:text-brand-ink">
                  {c.full_name}
                </Link>
                <p className="truncate text-xs text-fg-subtle">{c.email}</p>
                {c.phone && <p className="text-xs text-fg-subtle">{c.phone}</p>}
              </div>
              <RowActions c={c} />
            </div>
            <dl className="grid grid-cols-2 gap-x-4 gap-y-2 text-xs">
              <div>
                <dt className="text-fg-subtle">Education</dt>
                <dd className="text-fg">{c.highest_level ? EDUCATION_LEVEL_LABEL[c.highest_level] : "—"}</dd>
              </div>
              <div>
                <dt className="text-fg-subtle">Experience</dt>
                <dd className="text-fg">{formatExperienceMonths(c.total_experience_months)}</dd>
              </div>
              <div>
                <dt className="text-fg-subtle">Resume</dt>
                <dd>
                  <ResumeFlag has={c.has_resume} count={c.resume_count} />
                </dd>
              </div>
              <div>
                <dt className="text-fg-subtle">Added</dt>
                <dd className="text-fg">{formatDateUTC(c.created_at)}</dd>
              </div>
            </dl>
            <SkillChips skills={c.technical_skills} />
          </li>
        ))}
      </ul>
    </>
  );
}

function RowActions({ c }: { c: CandidateListItem }) {
  const cls = "inline-flex size-8 items-center justify-center rounded-md text-fg-subtle transition-colors hover:bg-subtle hover:text-fg";
  return (
    <div className="flex shrink-0 justify-end gap-0.5">
      <Link href={`/hr/candidates/${c.candidate_id}`} className={cls} aria-label={`View ${c.full_name}`} title="View">
        <Eye className="size-4" aria-hidden />
      </Link>
      <Link href={`/hr/candidates/${c.candidate_id}?edit=1`} className={cls} aria-label={`Edit ${c.full_name}`} title="Edit">
        <Pencil className="size-4" aria-hidden />
      </Link>
      <DeleteCandidateButton candidateId={c.candidate_id} name={c.full_name} hasApplications={c.application_count > 0} />
    </div>
  );
}

function SkillChips({ skills }: { skills: string[] }) {
  if (skills.length === 0) return <Muted />;
  const shown = skills.slice(0, 3);
  return (
    <ul className="flex flex-wrap gap-1">
      {shown.map((s) => (
        <li key={s} className="rounded-md border border-line bg-surface px-1.5 py-0.5 text-xs text-fg-muted">
          {s}
        </li>
      ))}
      {skills.length > 3 && <li className="px-1 py-0.5 text-xs text-fg-subtle">+{skills.length - 3}</li>}
    </ul>
  );
}

function ResumeFlag({ has, count }: { has: boolean; count: number }) {
  return has ? (
    <Badge tone="success" icon={<FileCheck2 className="size-3" aria-hidden />}>
      {count > 1 ? `${count} versions` : "Uploaded"}
    </Badge>
  ) : (
    <Badge icon={<FileX2 className="size-3" aria-hidden />}>None</Badge>
  );
}

function Muted() {
  return <span className="text-fg-subtle">—</span>;
}
