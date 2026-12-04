import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { CandidateProfileView } from "@/components/candidates/profile/candidate-profile-view";
import { ProfileCompletionCard } from "@/components/candidates/profile/profile-completion-card";
import type { ProfileSnapshot } from "@/components/portal/autofill-review";
import { ResumeAutofill } from "@/components/portal/resume-autofill";
import { Alert } from "@/components/ui/alert";
import { PageHeader } from "@/components/ui/page-header";
import { SectionError } from "@/components/ui/section-error";
import { Skeleton } from "@/components/ui/skeleton";
import { isAiConfigured } from "@/lib/ai/gemini";
import { profileCompletion } from "@/lib/candidates/completion";
import { getCandidateProfile } from "@/lib/candidates/queries";
import { requireCandidate } from "@/lib/portal";

export const metadata: Metadata = { title: "My profile" };

export default function MyProfilePage() {
  return (
    <div className="flex flex-col gap-6">
      <PageHeader eyebrow="My profile" title="Your professional profile" description="Everything here is visible to HireWise recruiters reviewing your applications." />
      <Suspense fallback={<Skeleton className="h-[40rem] rounded-2xl" />}>
        <Profile />
      </Suspense>
    </div>
  );
}

async function Profile() {
  await connection();
  const auth = await requireCandidate("/portal/profile");
  if ("error" in auth) return <Alert tone="warning" title="We couldn't open your profile">{auth.error}</Alert>;
  const { client, candidateId } = auth.session;

  const profile = await getCandidateProfile(client, candidateId).catch((err: unknown) => err as Error);
  if (profile instanceof Error) {
    console.error(profile);
    return <SectionError title="Your profile could not be loaded" error={profile} />;
  }
  if (!profile) return <Alert tone="warning" title="Profile not found">Please sign out and sign in again.</Alert>;

  const c = profile.candidate;
  const snapshot: ProfileSnapshot = {
    full_name: c.full_name,
    email: c.email,
    phone: c.phone ?? "",
    location: c.location,
    professional_headline: c.professional_headline,
    linkedin_url: c.linkedin_url ?? "",
    github_url: c.github_url ?? "",
    portfolio_url: c.portfolio_url ?? "",
    professional_summary: c.professional_summary,
    career_objective: c.career_objective,
    skills: profile.skills.map((s) => s.skill_name),
    education: profile.education.map((e) => ({ degree: e.degree, institution: e.institution, start_date: e.start_date, end_date: e.end_date })),
    experience: profile.experience.map((e) => ({ company_name: e.company_name, job_title: e.job_title, start_date: e.start_date })),
    projects: profile.projects.map((p) => p.project_name),
    certifications: profile.certifications.map((x) => x.certification_name),
  };
  const primary = profile.resumes.find((r) => r.is_primary) ?? profile.resumes[0] ?? null;

  return (
    <div className="flex flex-col gap-6">
      <ResumeAutofill
        current={snapshot}
        primary={primary ? { resume_id: primary.resume_id, original_file_name: primary.original_file_name } : null}
        prominent={profileCompletion(profile).percent < 50}
        aiAvailable={isAiConfigured()}
      />
      <CandidateProfileView
        profile={profile}
        apiBase="/api/me"
        mode="candidate"
        headingAs="h2"
        showResume
        aside={<ProfileCompletionCard profile={profile} profileHref="/portal/profile" resumeHref="#resume" compact />}
      />
    </div>
  );
}
