import { Briefcase, Building2, Download, ExternalLink, FileText, GraduationCap, MapPin, MessageSquareText, Users, UsersRound, Video } from "lucide-react";
import Link from "next/link";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense, type ReactNode } from "react";
import { FeedbackForm } from "@/components/interviews/feedback-form";
import { InterviewStatusBadge, InterviewTypeBadge } from "@/components/interviews/interview-badges";
import { InterviewWhen } from "@/components/interviews/interview-when";
import { BackLink } from "@/components/jobs/job-page-parts";
import { Alert } from "@/components/ui/alert";
import { Avatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { ButtonLink, buttonStyles } from "@/components/ui/button";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { LocalTime } from "@/components/ui/local-time";
import { SectionError } from "@/components/ui/section-error";
import { Skeleton } from "@/components/ui/skeleton";
import { fileFormatLabel, formatFileSize } from "@/lib/candidates/storage";
import { formatDateUTC } from "@/lib/format";
import { getInterviewerBrief, requireInterviewerPage, type InterviewerBrief } from "@/lib/interviews/interviewer";
import { durationMinutes, formatDuration, isPast } from "@/lib/interviews/time";
import { formatExperience, WORKPLACE_LABEL } from "@/lib/labels";

export const metadata: Metadata = { title: "Interview" };

export default function AssignedInterviewPage({ params }: PageProps<"/interviewer/interviews/[interviewId]">) {
  return (
    <div className="flex flex-col gap-6">
      <BackLink href="/interviewer/interviews" label="My interviews" />
      <Suspense fallback={<Skeleton className="h-[40rem] rounded-2xl" />}>
        <Detail params={params} />
      </Suspense>
    </div>
  );
}

async function Detail({ params }: { params: PageProps<"/interviewer/interviews/[interviewId]">["params"] }) {
  await connection();
  const { interviewId } = await params;
  const auth = await requireInterviewerPage(`/interviewer/interviews/${interviewId}`);
  if ("error" in auth) return <Alert tone="warning" title="No interviewer access">{auth.error}</Alert>;
  const b = await getInterviewerBrief(auth.session, interviewId).catch((err: unknown) => err as Error);
  if (b instanceof Error) {
    console.error(b);
    return <SectionError title="This interview could not be loaded" error={b} />;
  }
  // Not assigned to you, or doesn't exist: the same 404.
  if (!b) notFound();
  const iv = b.interview;

  return (
    <>
      <Card as="section" aria-label="Overview" className="p-5 sm:p-6">
        <div className="flex flex-col gap-4 md:flex-row md:items-center">
          <div className="flex min-w-0 flex-1 items-center gap-4">
            <Avatar name={b.candidate.full_name} src={b.avatarUrl} size="lg" />
            <div className="min-w-0">
              <p className="eyebrow">{iv.round_name}</p>
              <h1 className="truncate text-2xl font-bold tracking-tight text-fg">{b.candidate.full_name}</h1>
              <p className="truncate text-sm text-fg-muted">
                {b.job.title} · {b.job.department_name}
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <InterviewStatusBadge status={iv.status} size="md" />
            <InterviewTypeBadge type={iv.interview_type} />
          </div>
        </div>
      </Card>

      {iv.session_id && (
        <Alert
          tone="info"
          title="Part of a group interview"
          action={
            <ButtonLink href={`/interviewer/sessions/${iv.session_id}`} variant="secondary" size="sm">
              <UsersRound className="size-4" aria-hidden /> All candidates
            </ButtonLink>
          }
        >
          {b.candidate.full_name} joins a shared session with other candidates. The feedback below is for {b.candidate.full_name} only — submit it separately for each candidate from the{" "}
          <Link href={`/interviewer/sessions/${iv.session_id}`} className="font-semibold underline">
            group session
          </Link>
          .
        </Alert>
      )}

      <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="flex min-w-0 flex-col gap-6">
          <FeedbackSection b={b} />
          <CandidateSection b={b} />
          <JobSection b={b} />
        </div>
        <aside className="flex min-w-0 flex-col gap-6 xl:sticky xl:top-20">
          <Card as="section" aria-labelledby="when-title">
            <CardHeader title={<span id="when-title">Interview details</span>} />
            <CardBody className="flex flex-col gap-4 text-sm">
              <Item label="Date & time">
                <InterviewWhen startsAt={iv.starts_at} endsAt={iv.ends_at} timezone={iv.timezone} layout="stacked" />
                <span className="text-xs text-fg-subtle">
                  {formatDuration(durationMinutes(iv.starts_at, iv.ends_at))} · {iv.timezone.replace(/_/g, " ")}
                </span>
              </Item>
              {iv.status !== "cancelled" && (
                <Item label={iv.interview_type === "onsite" ? "Location" : "Meeting link"}>
                  {iv.interview_type === "onsite" ? (
                    <span className="inline-flex items-start gap-1.5">
                      <Building2 className="mt-0.5 size-4 shrink-0 text-fg-subtle" aria-hidden /> {iv.location ?? "To be confirmed"}
                    </span>
                  ) : iv.meeting_link ? (
                    <a href={iv.meeting_link} target="_blank" rel="noopener noreferrer" className={buttonStyles({ size: "sm", className: "w-full" })}>
                      <Video className="size-4" aria-hidden /> Join meeting
                    </a>
                  ) : (
                    <span className="text-fg-subtle">To be confirmed</span>
                  )}
                </Item>
              )}
              <Item label="Instructions">{iv.instructions ? <p className="whitespace-pre-line text-fg-muted">{iv.instructions}</p> : <span className="text-fg-subtle">None</span>}</Item>
              <Item label="Panel">
                <span className="inline-flex items-start gap-1.5 text-fg-muted">
                  <Users className="mt-0.5 size-4 shrink-0 text-fg-subtle" aria-hidden /> {iv.panel.join(", ")}
                </span>
              </Item>
            </CardBody>
          </Card>
          <Card as="section" aria-labelledby="resume-title">
            <CardHeader title={<span id="resume-title">Resume</span>} description="Submitted with this application." />
            <CardBody>
              {b.resume ? (
                <div className="flex flex-col gap-3">
                  <div className="flex items-start gap-3">
                    <span className="inline-flex size-9 shrink-0 items-center justify-center rounded-lg bg-brand-soft text-brand-ink">
                      <FileText className="size-4" aria-hidden />
                    </span>
                    <div className="min-w-0">
                      <p className="text-sm font-semibold break-all text-fg">{b.resume.original_file_name}</p>
                      <p className="text-xs text-fg-subtle">
                        {fileFormatLabel(b.resume.file_type)} · {formatFileSize(b.resume.file_size)}
                      </p>
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <a href={`/api/interviewer/interviews/${iv.interview_id}/resume`} target="_blank" rel="noopener" className={buttonStyles({ variant: "secondary", size: "sm" })}>
                      <ExternalLink className="size-4" aria-hidden /> Open
                    </a>
                    <a href={`/api/interviewer/interviews/${iv.interview_id}/resume?download=1`} className={buttonStyles({ variant: "ghost", size: "sm" })}>
                      <Download className="size-4" aria-hidden /> Download
                    </a>
                  </div>
                </div>
              ) : (
                <p className="text-sm text-fg-subtle">No resume is attached to this application.</p>
              )}
            </CardBody>
          </Card>
        </aside>
      </div>
    </>
  );
}

function FeedbackSection({ b }: { b: InterviewerBrief }) {
  const iv = b.interview;
  const started = isPast(iv.starts_at);
  let body: ReactNode;
  if (iv.status === "cancelled") body = <Alert tone="info">This interview was cancelled, so no feedback is needed.</Alert>;
  else if (b.interview.feedback_locked) body = <Alert tone="info">HR has recorded a final decision for this application, so feedback is closed.{b.myFeedback && " Your submitted feedback is kept."}</Alert>;
  else if (!started) body = <Alert tone="info">The feedback form opens once the interview starts.</Alert>;
  else body = <FeedbackForm key={b.myFeedback?.updated_at ?? "new"} interviewId={iv.interview_id} existing={b.myFeedback} />;

  return (
    <Card as="section" aria-labelledby="fb-title">
      <CardHeader
        title={
          <span id="fb-title" className="inline-flex items-center gap-2">
            <MessageSquareText className="size-4 text-fg-subtle" aria-hidden /> Your feedback
          </span>
        }
        description={b.myFeedback ? <>Submitted <LocalTime iso={b.myFeedback.submitted_at} />. You can update it until HR makes a final decision.</> : "Rate each area from 1 (poor) to 5 (excellent), describe strengths and weaknesses, add your notes and a recommendation."}
        action={b.myFeedback ? <Badge tone="success">Submitted</Badge> : undefined}
      />
      <CardBody>{body}</CardBody>
    </Card>
  );
}

function CandidateSection({ b }: { b: InterviewerBrief }) {
  const c = b.candidate;
  return (
    <Card as="section" aria-labelledby="cand-title">
      <CardHeader title={<span id="cand-title">Candidate</span>} description="Background relevant to this interview." />
      <CardBody className="flex flex-col gap-5">
        <div className="flex flex-col gap-1 text-sm text-fg-muted">
          {c.professional_headline && <p className="font-medium text-fg">{c.professional_headline}</p>}
          {c.location && (
            <p className="inline-flex items-center gap-1.5">
              <MapPin className="size-4 text-fg-subtle" aria-hidden /> {c.location}
            </p>
          )}
        </div>
        {c.professional_summary && <p className="text-sm leading-relaxed whitespace-pre-line text-fg-muted">{c.professional_summary}</p>}
        <Section title="Experience" icon={<Briefcase />}>
          {b.experience.length === 0 ? (
            <Muted>No experience listed.</Muted>
          ) : (
            <ul className="flex flex-col gap-3">
              {b.experience.map((e) => (
                <li key={e.experience_id} className="text-sm">
                  <p className="font-semibold text-fg">
                    {e.job_title} <span className="font-normal text-fg-muted">· {e.company_name}</span>
                  </p>
                  <p className="text-xs text-fg-subtle">
                    {formatDateUTC(e.start_date)} – {e.currently_working || !e.end_date ? "Present" : formatDateUTC(e.end_date)}
                  </p>
                  {e.description && <p className="mt-1 line-clamp-4 text-fg-muted">{e.description}</p>}
                </li>
              ))}
            </ul>
          )}
        </Section>
        <Section title="Education" icon={<GraduationCap />}>
          {b.education.length === 0 ? (
            <Muted>No education listed.</Muted>
          ) : (
            <ul className="flex flex-col gap-2">
              {b.education.map((e) => (
                <li key={e.education_id} className="text-sm">
                  <p className="font-semibold text-fg">
                    {e.degree}
                    {e.field_of_study && <span className="font-normal text-fg-muted">, {e.field_of_study}</span>}
                  </p>
                  <p className="text-xs text-fg-subtle">
                    {e.institution}
                    {e.end_date && ` · ${formatDateUTC(e.end_date)}`}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </Section>
        <Section title="Skills">
          {b.skills.length === 0 ? (
            <Muted>No skills listed.</Muted>
          ) : (
            <div className="flex flex-wrap gap-1.5">
              {b.skills.map((s) => (
                <Badge key={s.skill_id} tone={s.category === "technical" ? "brand" : "neutral"}>
                  {s.skill_name}
                </Badge>
              ))}
            </div>
          )}
        </Section>
        {b.projects.length > 0 && (
          <Section title="Projects">
            <ul className="flex flex-col gap-2">
              {b.projects.map((p) => (
                <li key={p.project_id} className="text-sm">
                  <p className="font-semibold text-fg">{p.project_name}</p>
                  {p.technologies.length > 0 && <p className="text-xs text-fg-subtle">{p.technologies.join(" · ")}</p>}
                </li>
              ))}
            </ul>
          </Section>
        )}
      </CardBody>
    </Card>
  );
}

function JobSection({ b }: { b: InterviewerBrief }) {
  const j = b.job;
  return (
    <Card as="section" aria-labelledby="job-title">
      <CardHeader title={<span id="job-title">Job requirements</span>} description={`${j.title} · ${j.employment_type} · ${WORKPLACE_LABEL[j.workplace_type]} · ${j.location}`} />
      <CardBody className="flex flex-col gap-5">
        {j.summary && <p className="text-sm text-fg-muted">{j.summary}</p>}
        <div className="grid gap-5 md:grid-cols-2">
          <Section title="Required skills">
            <div className="flex flex-wrap gap-1.5">
              {j.required_skills.length ? j.required_skills.map((s) => <Badge key={s} tone="brand">{s}</Badge>) : <Muted>None listed.</Muted>}
            </div>
          </Section>
          <Section title="Nice to have">
            <div className="flex flex-wrap gap-1.5">{j.optional_skills.length ? j.optional_skills.map((s) => <Badge key={s}>{s}</Badge>) : <Muted>None listed.</Muted>}</div>
          </Section>
          <Section title="Experience">
            <p className="text-sm text-fg-muted">{formatExperience(j.minimum_experience, j.maximum_experience)}</p>
          </Section>
          {j.education_requirements && (
            <Section title="Education">
              <p className="text-sm whitespace-pre-line text-fg-muted">{j.education_requirements}</p>
            </Section>
          )}
        </div>
        {j.responsibilities && (
          <Section title="Responsibilities">
            <p className="text-sm whitespace-pre-line text-fg-muted">{j.responsibilities}</p>
          </Section>
        )}
        {j.required_qualifications && (
          <Section title="Required qualifications">
            <p className="text-sm whitespace-pre-line text-fg-muted">{j.required_qualifications}</p>
          </Section>
        )}
      </CardBody>
    </Card>
  );
}

function Item({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-1">
      <span className="text-xs font-semibold text-fg-subtle">{label}</span>
      {children}
    </div>
  );
}

function Section({ title, icon, children }: { title: string; icon?: ReactNode; children: ReactNode }) {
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

function Muted({ children }: { children: ReactNode }) {
  return <p className="text-sm text-fg-subtle">{children}</p>;
}
