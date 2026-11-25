import {
  Award,
  Briefcase,
  CalendarClock,
  ClipboardList,
  FileText,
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
import { SoonBadge } from "@/components/ui/badge";
import { ButtonLink } from "@/components/ui/button";
import { Card, CardHeader } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { LocalTime } from "@/components/ui/local-time";
import { SectionError } from "@/components/ui/section-error";
import { Skeleton } from "@/components/ui/skeleton";
import { getCandidateProfile, getProfileActivity } from "@/lib/candidates/queries";
import { fileFormatLabel, formatFileSize } from "@/lib/candidates/storage";
import type { CandidateProfile, ProfileActivity } from "@/lib/candidates/types";
import { formatDateUTC } from "@/lib/format";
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

  const data = await Promise.all([getCandidateProfile(client, candidateId), getProfileActivity(client, candidateId)]).catch((err: unknown) => err as Error);
  if (data instanceof Error) {
    console.error(data);
    return <SectionError title="Your dashboard could not be loaded" error={data} />;
  }
  const [profile, activity] = data;
  if (!profile) return <Alert tone="warning" title="Profile not found">Please sign out and sign in again.</Alert>;
  const firstName = profile.candidate.full_name.split(" ")[0];

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
        <Avatar name={profile.candidate.full_name} src={profile.avatarUrl} size="lg" />
        <div className="min-w-0 flex-1">
          <p className="eyebrow">Candidate dashboard</p>
          <h1 className="mt-1 text-2xl font-extrabold tracking-tight text-fg sm:text-3xl">Welcome, {firstName}</h1>
          <p className="text-sm text-fg-muted">Keep your profile and resume up to date so recruiters see your best side.</p>
        </div>
        <ButtonLink href="/portal/profile" variant="secondary">
          <UserRound className="size-4" aria-hidden /> Edit profile
        </ButtonLink>
      </div>

      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_24rem]">
        <div className="flex min-w-0 flex-col gap-6">
          <ProfileCompletionCard profile={profile} profileHref="/portal/profile" resumeHref="/portal/resume" />
          <ProfileSummary profile={profile} />
          <RecentUpdates activity={activity} />
        </div>
        <div className="flex min-w-0 flex-col gap-6">
          <ResumeStatus profile={profile} />
          <QuickActions />
        </div>
      </div>
    </div>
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

function QuickActions() {
  const live = [
    { label: "Edit my profile", href: "/portal/profile", icon: UserRound },
    { label: "Manage my resume", href: "/portal/resume", icon: FileUser },
  ];
  const soon = [
    { label: "Browse jobs", icon: Search },
    { label: "Track my applications", icon: ClipboardList },
    { label: "View interviews", icon: CalendarClock },
  ];
  return (
    <Card as="section" aria-labelledby="qa-title">
      <CardHeader title={<span id="qa-title">Quick actions</span>} />
      <ul className="grid gap-1 p-3">
        {live.map(({ label, href, icon: Icon }) => (
          <li key={label}>
            <Link href={href} className="flex items-center gap-3 rounded-xl px-2.5 py-2 text-sm font-semibold text-fg transition-colors hover:bg-subtle">
              <span className="inline-flex size-8 items-center justify-center rounded-lg border border-brand/20 bg-brand-soft text-brand-ink">
                <Icon className="size-4" aria-hidden />
              </span>
              {label}
            </Link>
          </li>
        ))}
        {soon.map(({ label, icon: Icon }) => (
          <li key={label}>
            <span aria-disabled="true" title="Coming in a later phase" className="flex cursor-not-allowed items-center gap-3 rounded-xl px-2.5 py-2 text-sm font-semibold text-fg-subtle">
              <span className="inline-flex size-8 items-center justify-center rounded-lg border border-line bg-subtle">
                <Icon className="size-4" aria-hidden />
              </span>
              {label}
              <SoonBadge className="ml-auto" />
            </span>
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
