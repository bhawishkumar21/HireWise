import {
  ArrowRight,
  Award,
  Briefcase,
  CalendarClock,
  ClipboardList,
  FileText,
  FileSearch,
  FileUser,
  FolderGit2,
  GraduationCap,
  History,
  Search,
  Sparkles,
  UploadCloud,
  UserRound,
  type LucideIcon,
} from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { ProfileCompletionCard } from "@/components/candidates/profile/profile-completion-card";
import { Alert } from "@/components/ui/alert";
import { Avatar } from "@/components/ui/avatar";
import { ButtonLink } from "@/components/ui/button";
import { Card, CardHeader } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { LocalTime } from "@/components/ui/local-time";
import { SectionError } from "@/components/ui/section-error";
import { Skeleton } from "@/components/ui/skeleton";
import { listMyAnalyses } from "@/lib/ai/resume-analysis";
import type { ResumeAnalysisRow } from "@/lib/ai/resume-analysis-schemas";
import { listMyApplications, type MyApplication } from "@/lib/applications/portal";
import { getCandidateProfile, getProfileActivity } from "@/lib/candidates/queries";
import { fileFormatLabel, formatFileSize } from "@/lib/candidates/storage";
import type { CandidateProfile, ProfileActivity } from "@/lib/candidates/types";
import { formatDateUTC, STATUS_META } from "@/lib/format";
import { requireCandidate } from "@/lib/portal";

export const metadata: Metadata = { title: "Dashboard" };

export default function CandidateDashboardPage() {
  return (
    <Suspense fallback={<DashboardSkeleton />}>
      <Dashboard />
    </Suspense>
  );
}

async function Dashboard() {
  await connection();
  const auth = await requireCandidate("/portal/dashboard");
  if ("error" in auth) return <Alert tone="warning" title="We couldn't open your profile">{auth.error}</Alert>;
  const { client, candidateId } = auth.session;

  const data = await Promise.all([getCandidateProfile(client, candidateId), getProfileActivity(client, candidateId), listMyApplications(client)]).catch((err: unknown) => err as Error);
  // Optional: never blocks the dashboard (e.g. before migration 0012 is applied).
  const analyses = await listMyAnalyses(client, candidateId).catch(() => null);
  const latestAnalysis = analyses?.ok ? (analyses.rows.find((r) => r.status === "completed") ?? null) : null;
  if (data instanceof Error) {
    console.error(data);
    return <SectionError title="Your dashboard could not be loaded" error={data} />;
  }
  const [profile, activity, applications] = data;
  if (!profile) return <Alert tone="warning" title="Profile not found">Please sign out and sign in again.</Alert>;
  const firstName = profile.candidate.full_name.split(" ")[0];

  return (
    <div className="flex flex-col gap-8">
      <header className="flex flex-col gap-5 sm:flex-row sm:items-end">
        <Avatar name={profile.candidate.full_name} src={profile.avatarUrl} size="lg" />
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold text-fg-muted">Candidate dashboard</p>
          <h1 className="mt-1 font-display text-[clamp(2rem,1.4rem+2.4vw,3rem)] leading-[0.95] font-bold tracking-[-0.045em] text-fg">Good to see you, {firstName}.</h1>
        </div>
        <ButtonLink href="/portal/profile" variant="secondary">
          <UserRound className="size-4" aria-hidden /> Edit profile
        </ButtonLink>
      </header>

      <NextStep hasResume={profile.resumes.length > 0} applications={applications.length} />

      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="flex min-w-0 flex-col gap-6">
          <ProfileCompletionCard profile={profile} profileHref="/portal/profile" resumeHref="/portal/resume" />
          <Applications apps={applications} />
          <ProfileSummary profile={profile} />
        </div>
        <div className="flex min-w-0 flex-col gap-6">
          <ResumeStatus profile={profile} />
          {analyses?.ok && profile.resumes.length > 0 && <ResumeAnalysisCard latest={latestAnalysis} />}
          <QuickActions />
          <RecentUpdates activity={activity} />
        </div>
      </div>
    </div>
  );
}

/** One clear next action, from real data: resume first, then applying. */
function NextStep({ hasResume, applications }: { hasResume: boolean; applications: number }) {
  if (hasResume && applications > 0) return null;
  const step = !hasResume
    ? { title: "Upload your resume", text: "Recruiters read it, and you need one to apply. PDF or DOCX, private to HireWise recruiters.", href: "/portal/resume", cta: "Upload resume", icon: UploadCloud }
    : { title: "Apply for your first role", text: "Your resume is in. Find an open role that fits and apply with it in a few clicks.", href: "/portal/jobs", cta: "Browse open roles", icon: Search };
  return (
    <section aria-label="Next step" className="flex flex-col gap-4 neon-panel relative overflow-hidden rounded-3xl p-6 sm:flex-row sm:items-center sm:gap-6 sm:p-7">
      <span className="inline-flex size-12 shrink-0 items-center justify-center rounded-2xl bg-white/15 ring-1 ring-white/20">
        <step.icon className="size-6" aria-hidden />
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-sm font-semibold text-white/65">Your next step</p>
        <p className="font-display text-2xl font-bold tracking-[-0.03em]">{step.title}</p>
        <p className="mt-1 max-w-xl text-sm text-white/75">{step.text}</p>
      </div>
      <Link href={step.href} className="group inline-flex h-11 shrink-0 items-center gap-2 self-start rounded-full bg-white px-5 text-sm font-semibold text-[#3a138f] shadow-[0_10px_28px_-12px_rgba(0,0,0,0.55)] transition-transform duration-150 active:scale-[0.97] sm:self-auto">
        {step.cta} <ArrowRight className="size-4 transition-transform duration-200 group-hover:translate-x-0.5" aria-hidden />
      </Link>
    </section>
  );
}

/** The candidate's own applications (RLS-scoped view), newest first. */
function Applications({ apps }: { apps: MyApplication[] }) {
  return (
    <Card as="section" aria-labelledby="apps-title">
      <CardHeader
        title={<span id="apps-title">Your applications</span>}
        description={apps.length ? `${apps.length} application${apps.length === 1 ? "" : "s"}` : "You haven't applied yet"}
        action={
          apps.length > 0 ? (
            <Link href="/portal/applications" className="text-xs font-semibold whitespace-nowrap text-brand-ink hover:underline">
              Track all
            </Link>
          ) : undefined
        }
      />
      {apps.length === 0 ? (
        <EmptyState icon={<ClipboardList />} title="No applications yet" description="When you apply for a role, its progress appears here." action={<ButtonLink href="/portal/jobs" size="sm" variant="secondary">Browse open roles</ButtonLink>} className="py-8" />
      ) : (
        <ol className="mt-3 divide-y divide-line border-t border-line">
          {apps.slice(0, 4).map((a) => {
            const meta = STATUS_META[a.status];
            return (
              <li key={a.application_id}>
                <Link href="/portal/applications" className="flex items-center gap-4 px-5 py-3.5 transition-colors hover:bg-subtle sm:px-6">
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-semibold text-fg">{a.job_title}</span>
                    <span className="block truncate text-xs text-fg-subtle">
                      {a.department} · applied {formatDateUTC(a.applied_at)}
                    </span>
                  </span>
                  <span className="inline-flex shrink-0 items-center gap-2 rounded-full border border-line px-2.5 py-1 text-xs font-semibold text-fg">
                    <span className="size-2 rounded-full" style={{ background: meta.color }} aria-hidden />
                    {meta.candidateLabel}
                  </span>
                </Link>
              </li>
            );
          })}
        </ol>
      )}
    </Card>
  );
}

function ProfileSummary({ profile }: { profile: CandidateProfile }) {
  const c = profile.candidate;
  const counts: { label: string; value: number; icon: LucideIcon; href: string }[] = [
    { label: "Roles", value: profile.experience.length, icon: Briefcase, href: "/portal/profile#experience" },
    { label: "Education", value: profile.education.length, icon: GraduationCap, href: "/portal/profile#education" },
    { label: "Skills", value: profile.skills.length, icon: Sparkles, href: "/portal/profile#skills" },
    { label: "Projects", value: profile.projects.length, icon: FolderGit2, href: "/portal/profile#projects" },
    { label: "Certifications", value: profile.certifications.length, icon: Award, href: "/portal/profile#certifications" },
  ];
  return (
    <Card as="section" aria-labelledby="summary-title">
      <CardHeader title={<span id="summary-title">Your profile</span>} description={c.professional_headline || "Add a headline so recruiters know what you do."} />
      <div className="grid grid-cols-2 gap-3 px-5 pt-4 pb-5 sm:grid-cols-5 sm:px-6">
        {counts.map(({ label, value, icon: Icon, href }) => (
          <Link key={label} href={href} className="flex flex-col items-start gap-1 rounded-xl border border-line p-3 transition-colors hover:border-brand/40 hover:bg-subtle/60">
            <Icon className="size-4 text-brand-ink" aria-hidden />
            <span className="text-xl font-bold text-fg tabular-nums">{value}</span>
            <span className="text-xs text-fg-subtle">{label}</span>
          </Link>
        ))}
      </div>
      <p className="border-t border-line px-5 py-3 text-xs text-fg-subtle sm:px-6">
        {c.email}
        {c.phone && ` · ${c.phone}`}
        {c.location && ` · ${c.location}`} · Last updated {formatDateUTC(c.updated_at)}
      </p>
    </Card>
  );
}

function ResumeStatus({ profile }: { profile: CandidateProfile }) {
  const primary = profile.resumes.find((r) => r.is_primary);
  return (
    <Card as="section" aria-labelledby="resume-status-title">
      <CardHeader title={<span id="resume-status-title">Resume</span>} description={primary ? `${profile.resumes.length} version${profile.resumes.length > 1 ? "s" : ""} uploaded` : "Not uploaded yet"} />
      <div className="px-5 pt-4 pb-5 sm:px-6">
        {primary ? (
          <div className="flex items-center gap-3 rounded-xl border border-brand/30 bg-brand-soft/40 p-3">
            <FileText className="size-5 shrink-0 text-brand-ink" aria-hidden />
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold text-fg">{primary.original_file_name}</p>
              <p className="text-xs text-fg-subtle">
                Primary · {fileFormatLabel(primary.file_type)} · {formatFileSize(primary.file_size)} · {formatDateUTC(primary.uploaded_at)}
              </p>
            </div>
          </div>
        ) : (
          <p className="text-sm text-fg-muted">Upload a PDF or DOCX resume — it&rsquo;s private and only shared with HireWise recruiters.</p>
        )}
        <ButtonLink href="/portal/resume" size="sm" variant={primary ? "secondary" : "primary"} className="mt-4">
          <UploadCloud className="size-4" aria-hidden /> {primary ? "Manage resumes" : "Upload resume"}
        </ButtonLink>
      </div>
    </Card>
  );
}

const SECTION_LABEL: Record<ProfileActivity["section"], string> = {
  education: "Education",
  experience: "Experience",
  skill: "Skill",
  project: "Project",
  certification: "Certification",
  resume: "Resume",
};

function RecentUpdates({ activity }: { activity: ProfileActivity[] }) {
  return (
    <Card as="section" aria-labelledby="activity-title">
      <CardHeader title={<span id="activity-title">Recent profile updates</span>} description="Your latest changes" />
      {activity.length === 0 ? (
        <EmptyState icon={<History />} title="No updates yet" description="Changes to your profile and resumes will appear here." className="py-8" />
      ) : (
        <ol className="divide-y divide-line px-5 py-2 sm:px-6">
          {activity.map((a, i) => (
            <li key={`${a.section}-${a.changed_at}-${i}`} className="flex items-center gap-3 py-3 text-sm">
              <span className="w-24 shrink-0 text-xs font-semibold text-fg-subtle">{SECTION_LABEL[a.section]}</span>
              <span className="min-w-0 flex-1 truncate text-fg">{a.label}</span>
              <LocalTime iso={a.changed_at} className="hidden shrink-0 text-xs text-fg-subtle sm:block" />
            </li>
          ))}
        </ol>
      )}
    </Card>
  );
}

/** Latest finished resume analysis (or an invitation to run one). */
function ResumeAnalysisCard({ latest }: { latest: ResumeAnalysisRow | null }) {
  const strong = latest?.matches?.filter((m) => m.recommendation !== "low_match").length ?? 0;
  return (
    <Card as="section" aria-labelledby="analysis-card-title">
      <CardHeader title={<span id="analysis-card-title">Resume Analysis</span>} description={latest ? `Last analysed ${formatDateUTC(latest.completed_at ?? latest.created_at)}` : "Not analysed yet"} />
      <div className="px-5 pt-4 pb-5 sm:px-6">
        {latest && latest.overall_score !== null ? (
          <div className="flex items-center gap-4">
            <span className="inline-flex size-14 shrink-0 flex-col items-center justify-center rounded-2xl bg-[linear-gradient(135deg,var(--brand),var(--ai))] text-white shadow-[var(--glow-brand)]">
              <span className="font-display text-xl leading-none font-bold tabular-nums">{Math.round(latest.overall_score)}</span>
              <span className="text-[0.6rem] font-semibold text-white/75">/100</span>
            </span>
            <p className="min-w-0 text-sm text-fg-muted">
              Resume quality score
              {latest.match_status === "completed" && (
                <span className="block text-xs text-fg-subtle">
                  {strong} role{strong === 1 ? "" : "s"} worth considering · {latest.quality?.suggestions.filter((x) => x.priority === "high").length ?? 0} high-priority suggestion
                  {latest.quality?.suggestions.filter((x) => x.priority === "high").length === 1 ? "" : "s"}
                </span>
              )}
            </p>
          </div>
        ) : (
          <p className="text-sm text-fg-muted">Get a quality score, specific suggestions and matches with open roles — from your own resume.</p>
        )}
        <ButtonLink href="/portal/resume-analysis" size="sm" variant="secondary" className="mt-4 w-full">
          <FileSearch className="size-4" aria-hidden /> {latest ? "Open my report" : "Analyse my resume"}
        </ButtonLink>
      </div>
    </Card>
  );
}

function QuickActions() {
  const actions = [
    { label: "Browse open roles", href: "/portal/jobs", icon: Search },
    { label: "Track my applications", href: "/portal/applications", icon: ClipboardList },
    { label: "View my interviews", href: "/portal/interviews", icon: CalendarClock },
    { label: "Edit my profile", href: "/portal/profile", icon: UserRound },
    { label: "Manage my resume", href: "/portal/resume", icon: FileUser },
    { label: "Analyse my resume", href: "/portal/resume-analysis", icon: FileSearch },
  ];
  return (
    <Card as="section" aria-labelledby="qa-title">
      <CardHeader title={<span id="qa-title">Quick actions</span>} />
      <ul className="grid gap-0.5 p-2.5">
        {actions.map(({ label, href, icon: Icon }) => (
          <li key={label}>
            <Link href={href} className="group flex items-center gap-3 rounded-xl px-2.5 py-2 text-sm font-semibold text-fg transition-colors hover:bg-subtle">
              <span className="inline-flex size-8 items-center justify-center rounded-lg bg-brand-soft text-brand-ink">
                <Icon className="size-4" aria-hidden />
              </span>
              {label}
              <ArrowRight className="ml-auto size-4 text-fg-subtle opacity-0 transition-[opacity,transform] duration-200 group-hover:translate-x-0.5 group-hover:opacity-100" aria-hidden />
            </Link>
          </li>
        ))}
      </ul>
    </Card>
  );
}

function DashboardSkeleton() {
  return (
    <div className="flex flex-col gap-6" aria-hidden>
      <Skeleton className="h-16 w-2/3" />
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_24rem]">
        <div className="flex flex-col gap-6">
          <Skeleton className="h-56 rounded-2xl" />
          <Skeleton className="h-40 rounded-2xl" />
        </div>
        <Skeleton className="h-72 rounded-2xl" />
      </div>
    </div>
  );
}
