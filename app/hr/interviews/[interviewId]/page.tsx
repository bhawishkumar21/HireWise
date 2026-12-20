import {
  Briefcase,
  Building2,
  CalendarPlus,
  Download,
  ExternalLink,
  FileText,
  GraduationCap,
  History,
  Layers,
  Lock,
  Mail,
  MapPin,
  MessageSquareText,
  Phone,
  Scale,
  SquareKanban,
  UserRound,
  UsersRound,
  Video,
} from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense, type ReactNode } from "react";
import { DecisionPanel } from "@/components/interviews/decision-panel";
import { FeedbackSummary } from "@/components/interviews/feedback-summary";
import { InterviewActions } from "@/components/interviews/interview-actions";
import { DecisionBadge, InterviewStatusBadge, InterviewTypeBadge } from "@/components/interviews/interview-badges";
import { InterviewHistory } from "@/components/interviews/interview-history";
import { InterviewWhen } from "@/components/interviews/interview-when";
import { BackLink } from "@/components/jobs/job-page-parts";
import { Alert } from "@/components/ui/alert";
import { Avatar } from "@/components/ui/avatar";
import { Badge, StatusBadge } from "@/components/ui/badge";
import { ButtonLink, buttonStyles } from "@/components/ui/button";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { LocalTime } from "@/components/ui/local-time";
import { SectionError } from "@/components/ui/section-error";
import { Skeleton } from "@/components/ui/skeleton";
import { fileFormatLabel, formatFileSize } from "@/lib/candidates/storage";
import { formatDateUTC } from "@/lib/format";
import { requireHrPage } from "@/lib/hr-auth";
import { INTERVIEW_TYPE_LABEL } from "@/lib/interviews/constants";
import { getInterviewDetail, type InterviewDetail } from "@/lib/interviews/queries";
import { durationMinutes, formatDuration, formatTimeRange, isPast, ORG_TIMEZONE, zoneAbbr } from "@/lib/interviews/time";
import { formatExperience } from "@/lib/labels";

export const metadata: Metadata = { title: "Interview" };

export default function InterviewPage({ params }: PageProps<"/hr/interviews/[interviewId]">) {
  return (
    <div className="flex flex-col gap-6">
      <BackLink href="/hr/interviews" label="Interviews" />
      <Suspense fallback={<DetailSkeleton />}>
        <Detail params={params} />
      </Suspense>
    </div>
  );
}

async function Detail({ params }: { params: PageProps<"/hr/interviews/[interviewId]">["params"] }) {
  await connection();
  await requireHrPage();
  const { interviewId } = await params;
  const d = await getInterviewDetail(interviewId).catch((err: unknown) => err as Error);
  if (d instanceof Error) {
    console.error(d);
    return <SectionError title="This interview could not be loaded" error={d} />;
  }
  if (!d) notFound();

  const iv = d.interview;
  const started = isPast(iv.starts_at);
  const otherScheduled = d.rounds.filter((r) => r.status === "scheduled" && r.interview_id !== iv.interview_id).length;

  return (
    <>
      <Overview d={d} />
      {iv.session_id && (
        <Alert
          tone="info"
          title="Part of a group interview"
          action={
            <ButtonLink href={`/hr/interviews/sessions/${iv.session_id}`} variant="secondary" size="sm">
              <UsersRound className="size-4" aria-hidden /> Open group session
            </ButtonLink>
          }
        >
          This candidate shares the session time and meeting link with other candidates for {d.job.title}. Feedback, the decision and the pipeline stage on this page are for {d.profile.candidate.full_name} only.
        </Alert>
      )}
      <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_23rem]">
        <div className="flex min-w-0 flex-col gap-6">
          <InfoSection d={d} />
          <Card as="section" id="feedback" aria-labelledby="feedback-title" className="scroll-mt-24">
            <CardHeader
              title={
                <span id="feedback-title" className="inline-flex items-center gap-2">
                  <MessageSquareText className="size-4 text-fg-subtle" aria-hidden /> Interviewer feedback
                </span>
              }
              description={`${d.feedback.length} of ${d.interviewers.length} submitted · HR only`}
            />
            <CardBody>
              <FeedbackSummary feedback={d.feedback} interviewers={d.interviewers} />
            </CardBody>
          </Card>
          <DecisionSection d={d} otherScheduled={otherScheduled} />
          <RoundsSection d={d} />
          <Card as="section" id="history" aria-labelledby="history-title" className="scroll-mt-24">
            <CardHeader
              title={
                <span id="history-title" className="inline-flex items-center gap-2">
                  <History className="size-4 text-fg-subtle" aria-hidden /> Interview history
                </span>
              }
              description="Every change to this interview, permanently recorded with previous values."
            />
            <CardBody>
              <InterviewHistory history={d.history} />
            </CardBody>
          </Card>
        </div>
        <aside className="flex min-w-0 flex-col gap-6 xl:sticky xl:top-20">
          <Card as="section" aria-labelledby="actions-title">
            <CardHeader title={<span id="actions-title">Actions</span>} />
            <CardBody className="flex flex-col gap-4">
              <InterviewActions
                interviewId={iv.interview_id}
                status={iv.status}
                started={started}
                candidateName={d.profile.candidate.full_name}
                roundName={iv.round_name}
                otherScheduled={otherScheduled}
                sessionId={iv.session_id}
              />
              <div className="flex flex-col gap-2 border-t border-line pt-4">
                <a href="#feedback" className={buttonStyles({ variant: "ghost", size: "sm", className: "justify-start" })}>
                  <MessageSquareText className="size-4" aria-hidden /> View feedback ({d.feedback.length})
                </a>
                <a href="#history" className={buttonStyles({ variant: "ghost", size: "sm", className: "justify-start" })}>
                  <History className="size-4" aria-hidden /> View interview history
                </a>
                <ButtonLink href={`/hr/applications/${d.application.application_id}`} variant="ghost" size="sm" className="justify-start">
                  <SquareKanban className="size-4" aria-hidden /> Open application
                </ButtonLink>
                {iv.session_id && (
                  <ButtonLink href={`/hr/interviews/sessions/${iv.session_id}`} variant="ghost" size="sm" className="justify-start">
                    <UsersRound className="size-4" aria-hidden /> Open group session
                  </ButtonLink>
                )}
              </div>
            </CardBody>
          </Card>
          <PanelSection d={d} />
          <CandidateSection d={d} />
        </aside>
      </div>
    </>
  );
}

/* ---------- Overview ---------- */

function Overview({ d }: { d: InterviewDetail }) {
  const iv = d.interview;
  const c = d.profile.candidate;
  return (
    <Card as="section" aria-label="Overview" className="p-5 sm:p-6">
      <div className="flex flex-col gap-5 md:flex-row md:items-center">
        <div className="flex min-w-0 flex-1 items-center gap-4">
          <Avatar name={c.full_name} src={d.profile.avatarUrl} size="lg" />
          <div className="min-w-0">
            <p className="eyebrow">
              Round {iv.round_number} · {iv.round_name}
            </p>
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
          <Fact label="Interview" value={<InterviewStatusBadge status={iv.status} size="md" />} />
          <Fact label="Application" value={<StatusBadge status={d.application.status} />} />
          <Fact label="When" value={<InterviewWhen startsAt={iv.starts_at} endsAt={iv.ends_at} timezone={iv.timezone} layout="stacked" />} />
          <Fact label="Type" value={<InterviewTypeBadge type={iv.interview_type} />} />
        </dl>
      </div>
    </Card>
  );
}

function Fact({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className="text-xs text-fg-subtle">{label}</dt>
      <dd className="mt-0.5 font-medium text-fg">{value}</dd>
    </div>
  );
}

/* ---------- Interview information ---------- */

function InfoSection({ d }: { d: InterviewDetail }) {
  const iv = d.interview;
  const orgDiffers = zoneAbbr(iv.starts_at, iv.timezone) !== zoneAbbr(iv.starts_at, ORG_TIMEZONE);
  return (
    <Card as="section" aria-labelledby="info-title">
      <CardHeader title={<span id="info-title">Interview information</span>} />
      <CardBody className="flex flex-col gap-5">
        {iv.status === "cancelled" && (
          <Alert tone="warning" title="This interview was cancelled">
            {iv.cancellation_reason}
            {iv.cancelled_at && (
              <span className="mt-1 block text-xs text-fg-subtle">
                <LocalTime iso={iv.cancelled_at} />
              </span>
            )}
          </Alert>
        )}
        {iv.status === "completed" && iv.completed_at && (
          <Alert tone="success" title="Completed">
            Marked as completed <LocalTime iso={iv.completed_at} />.
          </Alert>
        )}
        <dl className="grid gap-x-6 gap-y-4 text-sm sm:grid-cols-2">
          <Info label="Date & time">
            <InterviewWhen startsAt={iv.starts_at} endsAt={iv.ends_at} timezone={iv.timezone} layout="stacked" />
            {orgDiffers && <span className="block text-xs text-fg-subtle">{formatTimeRange(iv.starts_at, iv.ends_at, ORG_TIMEZONE)} (calendar zone)</span>}
          </Info>
          <Info label="Duration & time zone">
            {formatDuration(durationMinutes(iv.starts_at, iv.ends_at))} · {iv.timezone.replace(/_/g, " ")}
          </Info>
          <Info label="Interview type">
            <span className="inline-flex items-center gap-1.5">
              {iv.interview_type === "onsite" ? <Building2 className="size-4 text-fg-subtle" aria-hidden /> : iv.interview_type === "phone" ? <Phone className="size-4 text-fg-subtle" aria-hidden /> : <Video className="size-4 text-fg-subtle" aria-hidden />}
              {INTERVIEW_TYPE_LABEL[iv.interview_type]}
            </span>
          </Info>
          <Info label={iv.interview_type === "onsite" ? "Location" : "Meeting link"}>
            {iv.interview_type === "onsite" ? (
              (iv.location ?? <span className="text-fg-subtle">Not set</span>)
            ) : iv.meeting_link ? (
              <a href={iv.meeting_link} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 break-all text-brand-ink hover:underline">
                {iv.meeting_link} <ExternalLink className="size-3.5 shrink-0" aria-hidden />
              </a>
            ) : (
              <span className="text-fg-subtle">Not set</span>
            )}
          </Info>
        </dl>
        <Block title="Instructions" hint="Shared with the candidate and interviewers">
          {iv.instructions ? <p className="text-sm whitespace-pre-line text-fg-muted">{iv.instructions}</p> : <Muted>No instructions.</Muted>}
        </Block>
        <Block
          title={
            <span className="inline-flex items-center gap-1.5">
              <Lock className="size-3.5 text-fg-subtle" aria-hidden /> HR notes
            </span>
          }
          hint="HR only"
        >
          {iv.hr_notes ? <p className="rounded-lg bg-subtle/70 px-3 py-2 text-sm whitespace-pre-line text-fg-muted">{iv.hr_notes}</p> : <Muted>No internal notes.</Muted>}
        </Block>
      </CardBody>
    </Card>
  );
}

function Info({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className="text-xs font-semibold text-fg-subtle">{label}</dt>
      <dd className="mt-1 text-fg">{children}</dd>
    </div>
  );
}

/* ---------- Decision ---------- */

function DecisionSection({ d, otherScheduled }: { d: InterviewDetail; otherScheduled: number }) {
  const iv = d.interview;
  return (
    <Card as="section" id="decision" aria-labelledby="decision-title" className="scroll-mt-24">
      <CardHeader
        title={
          <span id="decision-title" className="inline-flex items-center gap-2">
            <Scale className="size-4 text-fg-subtle" aria-hidden /> Result &amp; decision
          </span>
        }
        description="Review the feedback, then decide. Decisions are made by HR only — never automatically from ratings or AI scores."
      />
      <CardBody className="flex flex-col gap-5">
        {iv.status === "completed" ? (
          <DecisionPanel
            interviewId={iv.interview_id}
            applicationId={d.application.application_id}
            candidateName={d.profile.candidate.full_name}
            applicationStatus={d.application.status}
            feedbackCount={d.feedback.length}
            assignedCount={d.interviewers.length}
            otherScheduled={otherScheduled}
          />
        ) : (
          <Muted>{iv.status === "cancelled" ? "Cancelled interviews don't take decisions." : "Available once the interview is marked as completed."}</Muted>
        )}
        {d.decisions.length > 0 && (
          <div className="flex flex-col gap-2 border-t border-line pt-4">
            <h3 className="text-[0.8125rem] font-semibold text-fg">Decision history (this application)</h3>
            <ul className="flex flex-col gap-2">
              {d.decisions.map((x) => (
                <li key={x.decision_id} className="rounded-xl border border-line px-3.5 py-2.5 text-sm">
                  <div className="flex flex-wrap items-center gap-2">
                    <DecisionBadge value={x.decision} />
                    <span className="text-xs text-fg-subtle">
                      {x.decided_by_name} · <LocalTime iso={x.decided_at} />
                    </span>
                  </div>
                  {x.decision_reason && <p className="mt-1.5 whitespace-pre-line text-fg-muted">{x.decision_reason}</p>}
                </li>
              ))}
            </ul>
          </div>
        )}
      </CardBody>
    </Card>
  );
}

/* ---------- All rounds of the application ---------- */

function RoundsSection({ d }: { d: InterviewDetail }) {
  const app = d.application;
  const canSchedule = ["shortlisted", "interview_scheduled", "interview_completed"].includes(app.status);
  return (
    <Card as="section" aria-labelledby="rounds-title">
      <CardHeader
        title={
          <span id="rounds-title" className="inline-flex items-center gap-2">
            <Layers className="size-4 text-fg-subtle" aria-hidden /> Interview rounds
          </span>
        }
        description="Every interview for this application."
        action={
          canSchedule ? (
            <ButtonLink href={`/hr/interviews/new?application=${app.application_id}`} variant="secondary" size="sm">
              <CalendarPlus className="size-4" aria-hidden /> Next round
            </ButtonLink>
          ) : undefined
        }
      />
      <CardBody>
        <ol className="flex flex-col gap-2">
          {d.rounds.map((r) => {
            const current = r.interview_id === d.interview.interview_id;
            return (
              <li key={r.interview_id}>
                <Link
                  href={`/hr/interviews/${r.interview_id}`}
                  aria-current={current ? "page" : undefined}
                  className={`flex flex-wrap items-center gap-x-3 gap-y-1 rounded-xl border px-3.5 py-2.5 text-sm transition-colors ${current ? "border-brand/40 bg-brand-soft/50" : "border-line hover:bg-subtle"}`}
                >
                  <span className="font-semibold text-fg">
                    {r.round_number}. {r.round_name}
                  </span>
                  <InterviewStatusBadge status={r.status} />
                  <span className="text-xs text-fg-muted sm:ml-auto">
                    <InterviewWhen startsAt={r.starts_at} endsAt={r.ends_at} timezone={r.timezone} />
                  </span>
                  <span className="basis-full text-xs text-fg-subtle">
                    {r.feedback_count}/{r.assigned_count} feedback · {r.interviewer_names.join(", ") || "No interviewers"}
                  </span>
                </Link>
              </li>
            );
          })}
        </ol>
      </CardBody>
    </Card>
  );
}

/* ---------- Sidebar ---------- */

function PanelSection({ d }: { d: InterviewDetail }) {
  return (
    <Card as="section" aria-labelledby="panel-title">
      <CardHeader title={<span id="panel-title">Assigned interviewers</span>} description={`${d.interviewers.length} on the panel`} />
      <CardBody>
        {d.interviewers.length === 0 ? (
          <Muted>No interviewers assigned.</Muted>
        ) : (
          <ul className="flex flex-col gap-3">
            {d.interviewers.map((i) => {
              const fb = d.feedback.find((f) => f.interviewer_id === i.interviewer_id);
              return (
                <li key={i.interviewer_id} className="flex items-start gap-3">
                  <Avatar name={i.full_name} size="sm" />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold text-fg">{i.full_name}</p>
                    <p className="truncate text-xs text-fg-subtle">{[i.designation, i.department].filter(Boolean).join(" · ") || i.email}</p>
                  </div>
                  {fb ? <Badge tone="success">Feedback in</Badge> : <Badge>Pending</Badge>}
                </li>
              );
            })}
          </ul>
        )}
      </CardBody>
    </Card>
  );
}

function CandidateSection({ d }: { d: InterviewDetail }) {
  const p = d.profile;
  const c = p.candidate;
  const r = d.resume;
  const base = `/api/candidates/${c.candidate_id}/resumes`;
  return (
    <Card as="section" aria-labelledby="cand-title">
      <CardHeader
        title={<span id="cand-title">Candidate</span>}
        action={
          <Link href={`/hr/candidates/${c.candidate_id}`} className="inline-flex items-center gap-1 text-xs font-semibold whitespace-nowrap text-brand-ink hover:underline">
            <UserRound className="size-3.5" aria-hidden /> Profile
          </Link>
        }
      />
      <CardBody className="flex flex-col gap-5">
        <div className="flex flex-col gap-1.5 text-sm text-fg-muted">
          <Line icon={<Mail />}>
            <a href={`mailto:${c.email}`} className="break-all hover:text-brand-ink hover:underline">
              {c.email}
            </a>
          </Line>
          <Line icon={<Phone />}>{c.phone || <span className="text-fg-subtle">No phone</span>}</Line>
          {c.location && <Line icon={<MapPin />}>{c.location}</Line>}
          {c.professional_headline && <Line icon={<Briefcase />}>{c.professional_headline}</Line>}
        </div>

        <Block title="Applied job">
          <p className="text-sm text-fg">
            {d.job.title} <span className="text-fg-muted">· {formatExperience(d.job.minimum_experience, d.job.maximum_experience)}</span>
          </p>
          {d.job.required_skills.length > 0 && (
            <div className="mt-1.5 flex flex-wrap gap-1">
              {d.job.required_skills.map((s) => (
                <Badge key={s}>{s}</Badge>
              ))}
            </div>
          )}
        </Block>

        <Block title="Experience" icon={<Briefcase />}>
          {p.experience.length === 0 ? (
            <Muted>No experience listed.</Muted>
          ) : (
            <ul className="flex flex-col gap-2">
              {p.experience.slice(0, 4).map((e) => (
                <li key={e.experience_id} className="text-sm">
                  <p className="font-semibold text-fg">
                    {e.job_title} <span className="font-normal text-fg-muted">· {e.company_name}</span>
                  </p>
                  <p className="text-xs text-fg-subtle">
                    {formatDateUTC(e.start_date)} – {e.currently_working || !e.end_date ? "Present" : formatDateUTC(e.end_date)}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </Block>

        <Block title="Education" icon={<GraduationCap />}>
          {p.education.length === 0 ? (
            <Muted>No education listed.</Muted>
          ) : (
            <ul className="flex flex-col gap-2">
              {p.education.slice(0, 3).map((e) => (
                <li key={e.education_id} className="text-sm">
                  <p className="font-semibold text-fg">
                    {e.degree}
                    {e.field_of_study && <span className="font-normal text-fg-muted">, {e.field_of_study}</span>}
                  </p>
                  <p className="text-xs text-fg-subtle">{e.institution}</p>
                </li>
              ))}
            </ul>
          )}
        </Block>

        <Block title="Skills">
          {p.skills.length === 0 ? (
            <Muted>No skills listed.</Muted>
          ) : (
            <div className="flex flex-wrap gap-1.5">
              {p.skills.slice(0, 16).map((s) => (
                <Badge key={s.skill_id} tone={s.category === "technical" ? "brand" : "neutral"}>
                  {s.skill_name}
                </Badge>
              ))}
            </div>
          )}
        </Block>

        <Block title="Resume" icon={<FileText />}>
          {r ? (
            <div className="flex flex-col gap-2">
              <p className="text-sm break-all text-fg">{r.original_file_name}</p>
              <p className="text-xs text-fg-subtle">
                {fileFormatLabel(r.file_type)} · {formatFileSize(r.file_size)}
              </p>
              <div className="flex flex-wrap gap-2">
                <a href={`${base}/${r.resume_id}/file`} target="_blank" rel="noopener" className={buttonStyles({ variant: "secondary", size: "sm" })}>
                  <ExternalLink className="size-4" aria-hidden /> Open
                </a>
                <a href={`${base}/${r.resume_id}/file?download=1`} className={buttonStyles({ variant: "ghost", size: "sm" })}>
                  <Download className="size-4" aria-hidden /> Download
                </a>
              </div>
            </div>
          ) : (
            <Muted>No resume attached to this application.</Muted>
          )}
        </Block>
      </CardBody>
    </Card>
  );
}

/* ---------- helpers ---------- */

function Block({ title, hint, icon, children }: { title: ReactNode; hint?: string; icon?: ReactNode; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-1.5">
      <h3 className="flex items-center gap-1.5 text-[0.8125rem] font-semibold text-fg [&>svg]:size-3.5 [&>svg]:text-fg-subtle">
        {icon}
        {title}
        {hint && <span className="ml-auto text-xs font-normal text-fg-subtle">{hint}</span>}
      </h3>
      {children}
    </div>
  );
}

function Line({ icon, children }: { icon: ReactNode; children: ReactNode }) {
  return (
    <p className="flex min-w-0 items-center gap-2 [&>svg]:size-4 [&>svg]:shrink-0 [&>svg]:text-fg-subtle">
      {icon}
      <span className="min-w-0">{children}</span>
    </p>
  );
}

function Muted({ children }: { children: ReactNode }) {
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
