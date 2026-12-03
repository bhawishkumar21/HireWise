import {
  Award,
  Briefcase,
  CalendarDays,
  Download,
  ExternalLink,
  FileText,
  FolderGit2,
  GraduationCap,
  History,
  Mail,
  MapPin,
  MessageSquareText,
  Phone,
  ScanSearch,
  Sparkles,
  UserRound,
  UserX,
} from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense, type ReactNode } from "react";
import { AiAdvisoryNote, RecommendationBadge, ScreeningStatusBadge } from "@/components/ai/ai-badges";
import { AiConfigAlert } from "@/components/ai/ai-config-alert";
import { MatchScoreIndicator } from "@/components/ai/match-score";
import { ScoreBreakdown } from "@/components/ai/score-breakdown";
import { SkillMatchList } from "@/components/ai/skill-lists";
import { ApplicationInterviews } from "@/components/interviews/application-interviews";
import { BackLink } from "@/components/jobs/job-page-parts";
import { AssignmentSelector, NotesSection, ScreenApplicationButton } from "@/components/pipeline/application-actions";
import { StatusControl } from "@/components/pipeline/stage-select";
import { Alert } from "@/components/ui/alert";
import { Avatar } from "@/components/ui/avatar";
import { Badge, StatusBadge } from "@/components/ui/badge";
import { ButtonLink, buttonStyles } from "@/components/ui/button";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { LocalTime } from "@/components/ui/local-time";
import { SectionError } from "@/components/ui/section-error";
import { Skeleton } from "@/components/ui/skeleton";
import { isAiConfigured } from "@/lib/ai/gemini";
import { getApplicationDetail, listHrUsers, type ApplicationDetail, type HistoryEntry } from "@/lib/applications/queries";
import { REJECTION_LABEL } from "@/lib/applications/status";
import { fileFormatLabel, formatFileSize } from "@/lib/candidates/storage";
import { formatDateUTC, STATUS_META } from "@/lib/format";
import { requireHrPage, type HrActor } from "@/lib/hr-auth";
import { getApplicationInterviews } from "@/lib/interviews/queries";

export const metadata: Metadata = { title: "Application" };
export const maxDuration = 300;

export default function ApplicationPage({ params }: PageProps<"/hr/applications/[applicationId]">) {
  return (
    <div className="flex flex-col gap-6">
      <BackLink href="/hr/pipeline" label="Pipeline" />
      <Suspense fallback={<DetailSkeleton />}>
        <Detail params={params} />
      </Suspense>
    </div>
  );
}

async function Detail({ params }: { params: PageProps<"/hr/applications/[applicationId]">["params"] }) {
  await connection();
  const actor = await requireHrPage();
  const { applicationId } = await params;
  const result = await Promise.all([getApplicationDetail(applicationId), listHrUsers(), getApplicationInterviews(applicationId)]).catch((err: unknown) => err as Error);
  if (result instanceof Error) {
    console.error(result);
    return <SectionError title="This application could not be loaded" error={result} />;
  }
  const [d, hrUsers, interviews] = result;
  if (!d) notFound();

  return (
    <>
      <Overview d={d} />
      <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_23rem]">
        <div className="flex min-w-0 flex-col gap-6">
          <AiSection d={d} />
          <ApplicationInterviews applicationId={d.application.application_id} status={d.application.status} interviews={interviews.interviews} decisions={interviews.decisions} />
          <ProfileSection d={d} />
          <TimelineSection d={d} actor={actor} />
        </div>
        <aside className="flex min-w-0 flex-col gap-6 xl:sticky xl:top-20">
          <ActionsSection d={d} actor={actor} hrUsers={hrUsers} />
          <ResumeSection d={d} />
        </aside>
      </div>
    </>
  );
}

/* ---------- A. Overview ---------- */

function Overview({ d }: { d: ApplicationDetail }) {
  const c = d.profile.candidate;
  const a = d.application;
  return (
    <Card as="section" aria-label="Overview" className="p-5 sm:p-6">
      <div className="flex flex-col gap-5 md:flex-row md:items-center">
        <div className="flex min-w-0 flex-1 items-center gap-4">
          <Avatar name={c.full_name} src={d.profile.avatarUrl} size="lg" />
          <div className="min-w-0">
            <p className="eyebrow">Application</p>
            <h1 className="truncate text-2xl font-bold tracking-tight text-fg">{c.full_name}</h1>
            <p className="truncate text-sm text-fg-muted">
              for{" "}
              <Link href={`/hr/jobs/${d.job.job_id}`} className="font-semibold text-fg hover:text-brand-ink hover:underline">
                {d.job.title}
              </Link>{" "}
              · {d.job.department_name}
            </p>
          </div>
        </div>
        <dl className="grid grid-cols-2 gap-x-6 gap-y-3 text-sm sm:grid-cols-4 md:flex md:flex-wrap md:justify-end">
          <OverviewFact label="Status" value={<StatusBadge status={a.status} />} />
          <OverviewFact label="Applied" value={<LocalTime iso={a.applied_at} />} />
          <OverviewFact label="Last update" value={<LocalTime iso={a.updated_at} />} />
          <OverviewFact label="Assigned HR" value={a.assigned_name ?? <span className="text-fg-subtle">Unassigned</span>} />
        </dl>
      </div>
    </Card>
  );
}

function OverviewFact({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className="text-xs text-fg-subtle">{label}</dt>
      <dd className="mt-0.5 font-medium text-fg">{value}</dd>
    </div>
  );
}

/* ---------- B. Candidate profile (read-only snapshot) ---------- */

function ProfileSection({ d }: { d: ApplicationDetail }) {
  const p = d.profile;
  const c = p.candidate;
  const technical = p.skills.filter((s) => s.category === "technical");
  const other = p.skills.filter((s) => s.category !== "technical");
  return (
    <Card as="section" aria-labelledby="profile-title">
      <CardHeader
        title={<span id="profile-title">Candidate profile</span>}
        description="Current profile details. Edit them from the candidate's page."
        action={
          <ButtonLink href={`/hr/candidates/${c.candidate_id}`} variant="secondary" size="sm">
            <UserRound className="size-4" aria-hidden /> Full profile
          </ButtonLink>
        }
      />
      <CardBody className="flex flex-col gap-6">
        <div className="grid gap-x-6 gap-y-2 text-sm sm:grid-cols-2">
          <InfoLine icon={<Mail />} value={<a href={`mailto:${c.email}`} className="break-all hover:text-brand-ink hover:underline">{c.email}</a>} />
          <InfoLine icon={<Phone />} value={c.phone || <span className="text-fg-subtle">No phone</span>} />
          <InfoLine icon={<MapPin />} value={c.location || <span className="text-fg-subtle">No location</span>} />
          {c.professional_headline && <InfoLine icon={<Briefcase />} value={c.professional_headline} />}
        </div>

        <Block title="Professional summary">
          {c.professional_summary ? <p className="text-sm leading-relaxed whitespace-pre-line text-fg-muted">{c.professional_summary}</p> : <Empty>No summary.</Empty>}
        </Block>

        <Block title="Experience" icon={<Briefcase />}>
          {p.experience.length === 0 ? (
            <Empty>No experience listed.</Empty>
          ) : (
            <ul className="flex flex-col gap-3">
              {p.experience.map((e) => (
                <li key={e.experience_id} className="text-sm">
                  <p className="font-semibold text-fg">
                    {e.job_title} <span className="font-normal text-fg-muted">· {e.company_name}</span>
                  </p>
                  <p className="text-xs text-fg-subtle">
                    {formatDateUTC(e.start_date)} – {e.currently_working || !e.end_date ? "Present" : formatDateUTC(e.end_date)}
                  </p>
                  {e.description && <p className="mt-1 line-clamp-3 text-fg-muted">{e.description}</p>}
                </li>
              ))}
            </ul>
          )}
        </Block>

        <Block title="Education" icon={<GraduationCap />}>
          {p.education.length === 0 ? (
            <Empty>No education listed.</Empty>
          ) : (
            <ul className="flex flex-col gap-2">
              {p.education.map((e) => (
                <li key={e.education_id} className="text-sm">
                  <p className="font-semibold text-fg">
                    {e.degree}
                    {e.field_of_study && <span className="font-normal text-fg-muted">, {e.field_of_study}</span>}
                  </p>
                  <p className="text-xs text-fg-subtle">
                    {e.institution}
                    {e.end_date && ` · ${formatDateUTC(e.end_date)}`}
                    {e.grade && ` · ${e.grade}`}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </Block>

        <Block title="Skills">
          {p.skills.length === 0 ? (
            <Empty>No skills listed.</Empty>
          ) : (
            <div className="flex flex-wrap gap-1.5">
              {technical.map((s) => (
                <Badge key={s.skill_id} tone="brand">
                  {s.skill_name}
                </Badge>
              ))}
              {other.map((s) => (
                <Badge key={s.skill_id}>{s.skill_name}</Badge>
              ))}
            </div>
          )}
        </Block>

        <div className="grid gap-6 md:grid-cols-2">
          <Block title="Projects" icon={<FolderGit2 />}>
            {p.projects.length === 0 ? (
              <Empty>No projects listed.</Empty>
            ) : (
              <ul className="flex flex-col gap-2">
                {p.projects.map((pr) => (
                  <li key={pr.project_id} className="text-sm">
                    <p className="font-semibold text-fg">{pr.project_name}</p>
                    {pr.technologies.length > 0 && <p className="text-xs text-fg-subtle">{pr.technologies.join(" · ")}</p>}
                  </li>
                ))}
              </ul>
            )}
          </Block>
          <Block title="Certifications" icon={<Award />}>
            {p.certifications.length === 0 ? (
              <Empty>No certifications listed.</Empty>
            ) : (
              <ul className="flex flex-col gap-2">
                {p.certifications.map((ce) => (
                  <li key={ce.certification_id} className="text-sm">
                    <p className="font-semibold text-fg">{ce.certification_name}</p>
                    <p className="text-xs text-fg-subtle">
                      {ce.issuing_organization}
                      {ce.issue_date && ` · ${formatDateUTC(ce.issue_date)}`}
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </Block>
        </div>
      </CardBody>
    </Card>
  );
}

/* ---------- C. Resume ---------- */

function ResumeSection({ d }: { d: ApplicationDetail }) {
  const r = d.resume;
  const base = `/api/candidates/${d.application.candidate_id}/resumes`;
  return (
    <Card as="section" aria-labelledby="resume-title">
      <CardHeader title={<span id="resume-title">Submitted resume</span>} description="The version the candidate chose when applying." />
      <CardBody>
        {r ? (
          <div className="flex flex-col gap-3">
            <div className="flex items-start gap-3">
              <span className="inline-flex size-9 shrink-0 items-center justify-center rounded-lg bg-brand-soft text-brand-ink">
                <FileText className="size-4" aria-hidden />
              </span>
              <div className="min-w-0">
                <p className="text-sm font-semibold break-all text-fg">{r.original_file_name}</p>
                <p className="text-xs text-fg-subtle">
                  {fileFormatLabel(r.file_type)} · {formatFileSize(r.file_size)} · uploaded <LocalTime iso={r.uploaded_at} />
                </p>
                <p className="mt-1 text-xs text-fg-subtle">
                  {r.is_primary ? "Currently the candidate's primary resume." : "Not the candidate's current primary resume."} {d.profile.resumes.length} version
                  {d.profile.resumes.length === 1 ? "" : "s"} on file.
                </p>
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              <a href={`${base}/${r.resume_id}/file`} target="_blank" rel="noopener" className={buttonStyles({ variant: "secondary", size: "sm" })}>
                <ExternalLink className="size-4" aria-hidden /> Open
              </a>
              <a href={`${base}/${r.resume_id}/file?download=1`} className={buttonStyles({ variant: "ghost", size: "sm" })}>
                <Download className="size-4" aria-hidden /> Download
              </a>
            </div>
          </div>
        ) : d.application.resume_path ? (
          <p className="text-sm text-fg-muted">Submitted through the legacy application form; the file is stored outside the profile resume library.</p>
        ) : (
          <Empty>No resume is attached to this application.</Empty>
        )}
      </CardBody>
    </Card>
  );
}

/* ---------- D. AI screening (advisory) ---------- */

function AiSection({ d }: { d: ApplicationDetail }) {
  const s = d.screening;
  const configured = isAiConfigured();
  const appId = d.application.application_id;
  const canScreen = Boolean(d.application.resume_id);

  return (
    <Card as="section" aria-labelledby="ai-title" className="overflow-hidden">
      <CardHeader
        title={
          <span id="ai-title" className="inline-flex items-center gap-2">
            <Sparkles className="size-4 text-ai" aria-hidden /> AI screening
          </span>
        }
        description="Match against this job's requirements. Advisory only — it never changes the stage."
        action={
          s ? (
            <Link href={`/hr/screening/${s.screening_id}`} className="inline-flex items-center gap-1 text-xs font-semibold whitespace-nowrap text-brand-ink hover:underline">
              <ScanSearch className="size-3.5" aria-hidden /> Full analysis
            </Link>
          ) : undefined
        }
      />
      <CardBody className="flex flex-col gap-5">
        {!configured && <AiConfigAlert />}
        {!s ? (
          <div className="flex flex-col items-start gap-3 rounded-xl border border-dashed border-line-strong p-4">
            <p className="text-sm text-fg-muted">
              {canScreen
                ? "This application hasn't been screened yet. Screening uses the resume submitted with it (it must be parsed first)."
                : "Screening needs a resume from the candidate's profile; this application has none attached."}
            </p>
            {canScreen && <ScreenApplicationButton applicationId={appId} aiConfigured={configured} />}
          </div>
        ) : s.status !== "completed" || !s.analysis || s.overall_match_score === null ? (
          <div className="flex flex-col items-start gap-3">
            <div className="flex items-center gap-2">
              <ScreeningStatusBadge status={s.status} />
              <span className="text-xs text-fg-subtle">
                <LocalTime iso={s.created_at} />
              </span>
            </div>
            {s.status === "failed" && <Alert tone="danger" title="The last screening failed">{s.error_message ?? "The screening could not be completed."}</Alert>}
            {canScreen && <ScreenApplicationButton applicationId={appId} aiConfigured={configured} label="Run again" />}
          </div>
        ) : (
          <>
            <div className="flex flex-col gap-5 sm:flex-row sm:items-center">
              <MatchScoreIndicator score={s.overall_match_score} coverage={s.evidence_coverage} />
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <RecommendationBadge value={s.recommendation} size="md" />
                  <span className="text-xs text-fg-subtle">
                    Screened <LocalTime iso={s.created_at} /> · {s.resume_file_name ?? "resume"}
                  </span>
                </div>
                {s.recommendation_reason && <p className="mt-3 text-sm leading-relaxed text-fg-muted">{s.recommendation_reason}</p>}
                {s.analysis.strengths.length > 0 && (
                  <ul className="mt-3 flex list-disc flex-col gap-1 pl-5 text-sm text-fg-muted">
                    {s.analysis.strengths.slice(0, 3).map((x, i) => (
                      <li key={i}>{x}</li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
            <div className="grid items-start gap-5 2xl:grid-cols-2">
              <ScoreBreakdown criteria={s.analysis.criteria} />
              <SkillMatchList skills={s.analysis.skills} />
            </div>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <AiAdvisoryNote />
              {canScreen && <ScreenApplicationButton applicationId={appId} aiConfigured={configured} label="Re-screen" variant="secondary" />}
            </div>
          </>
        )}
      </CardBody>
    </Card>
  );
}

/* ---------- E. Recruitment timeline ---------- */

function TimelineSection({ d, actor }: { d: ApplicationDetail; actor: HrActor }) {
  const active = d.rejections.find((r) => !r.reversed_at);
  return (
    <section aria-labelledby="timeline-title" className="flex flex-col gap-6">
      <h2 id="timeline-title" className="sr-only">
        Recruitment timeline
      </h2>
      {d.rejections.length > 0 && (
        <Card as="section" aria-labelledby="rejection-title" className={active ? "border-danger/25" : undefined}>
          <CardHeader
            title={
              <span id="rejection-title" className="inline-flex items-center gap-2">
                <UserX className="size-4 text-danger" aria-hidden /> Rejection information
              </span>
            }
            description="Internal only — candidates see “Not selected”."
          />
          <CardBody>
            <ul className="flex flex-col gap-3">
              {d.rejections.map((r) => (
                <li key={r.rejection_id} className="rounded-xl border border-line px-3.5 py-3 text-sm">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge tone={r.reversed_at ? "neutral" : "danger"}>{REJECTION_LABEL[r.rejection_category]}</Badge>
                    {r.reversed_at && <span className="text-xs text-fg-subtle">Reversed <LocalTime iso={r.reversed_at} /></span>}
                  </div>
                  <p className="mt-2 whitespace-pre-line text-fg-muted">{r.rejection_reason}</p>
                  <p className="mt-1.5 text-xs text-fg-subtle">
                    {r.rejected_by_name} · <LocalTime iso={r.created_at} />
                  </p>
                </li>
              ))}
            </ul>
          </CardBody>
        </Card>
      )}

      <Card as="section" aria-labelledby="history-title">
        <CardHeader
          title={
            <span id="history-title" className="inline-flex items-center gap-2">
              <History className="size-4 text-fg-subtle" aria-hidden /> Status history
            </span>
          }
          description="Every stage change, permanently recorded."
        />
        <CardBody>
          <StatusTimeline history={d.history} />
        </CardBody>
      </Card>

      <Card as="section" aria-labelledby="notes-title">
        <CardHeader
          title={
            <span id="notes-title" className="inline-flex items-center gap-2">
              <MessageSquareText className="size-4 text-fg-subtle" aria-hidden /> HR notes
            </span>
          }
          description="Internal notes. You can edit or delete the ones you wrote."
        />
        <CardBody>
          <NotesSection applicationId={d.application.application_id} notes={d.notes} actorId={actor.id} />
        </CardBody>
      </Card>
    </section>
  );
}

function StatusTimeline({ history }: { history: HistoryEntry[] }) {
  if (history.length === 0) return <Empty>No status changes recorded.</Empty>;
  const items = [...history].reverse(); // newest first
  return (
    <ol className="relative ml-1.5 flex flex-col gap-4 border-l border-line pl-5">
      {items.map((h) => (
        <li key={h.history_id} className="relative">
          <span className="absolute top-1 -left-[1.6rem] size-3 rounded-full border-2 border-surface" style={{ background: STATUS_META[h.new_status].color }} aria-hidden />
          <p className="text-sm text-fg">
            {h.old_status ? (
              <>
                <span className="text-fg-muted">{STATUS_META[h.old_status].label}</span> → <strong>{STATUS_META[h.new_status].label}</strong>
              </>
            ) : (
              <strong>{STATUS_META[h.new_status].label}</strong>
            )}
          </p>
          <p className="text-xs text-fg-subtle">
            {h.changed_by === "candidate" ? "Candidate" : h.changed_by} · <LocalTime iso={h.changed_at} />
          </p>
          {h.note && <p className="mt-1 rounded-lg bg-subtle/70 px-2.5 py-1.5 text-sm whitespace-pre-line text-fg-muted">{h.note}</p>}
        </li>
      ))}
    </ol>
  );
}

/* ---------- F. Actions ---------- */

function ActionsSection({ d, actor, hrUsers }: { d: ApplicationDetail; actor: HrActor; hrUsers: { id: string; full_name: string }[] }) {
  const a = d.application;
  return (
    <Card as="section" aria-labelledby="actions-title">
      <CardHeader title={<span id="actions-title">Actions</span>} />
      <CardBody className="flex flex-col gap-5">
        <div className="flex flex-col gap-1.5">
          <span className="text-[0.8125rem] font-semibold text-fg">Stage</span>
          <StatusControl target={{ application_id: a.application_id, candidate_name: d.profile.candidate.full_name, status: a.status }} size="md" askNote />
          <p className="text-xs text-fg-subtle">You can add a note to each change. Rejecting and selecting ask for confirmation.</p>
        </div>
        <AssignmentSelector applicationId={a.application_id} assignedTo={a.assigned_to} hrUsers={hrUsers} actorId={actor.id} />
        <div className="flex flex-col gap-2 border-t border-line pt-4">
          <ButtonLink href={`/hr/candidates/${a.candidate_id}`} variant="secondary" size="sm" className="justify-start">
            <UserRound className="size-4" aria-hidden /> View candidate profile
          </ButtonLink>
          {d.screening ? (
            <ButtonLink href={`/hr/screening/${d.screening.screening_id}`} variant="secondary" size="sm" className="justify-start">
              <ScanSearch className="size-4" aria-hidden /> View AI screening
            </ButtonLink>
          ) : (
            <span className={buttonStyles({ variant: "secondary", size: "sm", className: "pointer-events-none justify-start opacity-50" })} aria-disabled>
              <ScanSearch className="size-4" aria-hidden /> No AI screening yet
            </span>
          )}
          <ButtonLink href={`/hr/jobs/${a.job_id}`} variant="ghost" size="sm" className="justify-start">
            <CalendarDays className="size-4" aria-hidden /> View job
          </ButtonLink>
        </div>
      </CardBody>
    </Card>
  );
}

/* ---------- helpers ---------- */

function Block({ title, icon, children }: { title: string; icon?: ReactNode; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-2">
      <h3 className="flex items-center gap-1.5 text-[0.8125rem] font-semibold text-fg [&_svg]:size-3.5 [&_svg]:text-fg-subtle">
        {icon}
        {title}
      </h3>
      {children}
    </div>
  );
}

function InfoLine({ icon, value }: { icon: ReactNode; value: ReactNode }) {
  return (
    <p className="flex min-w-0 items-center gap-2 text-fg-muted [&>svg]:size-4 [&>svg]:shrink-0 [&>svg]:text-fg-subtle">
      {icon}
      <span className="min-w-0">{value}</span>
    </p>
  );
}

function Empty({ children }: { children: ReactNode }) {
  return <p className="text-sm text-fg-subtle">{children}</p>;
}

function DetailSkeleton() {
  return (
    <div className="flex flex-col gap-6">
      <Skeleton className="h-28 rounded-2xl" />
      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_23rem]">
        <Skeleton className="h-[36rem] rounded-2xl" />
        <Skeleton className="h-96 rounded-2xl" />
      </div>
    </div>
  );
}
