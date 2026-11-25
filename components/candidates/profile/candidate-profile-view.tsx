import type { ComponentProps, ReactNode } from "react";
import type { CandidateProfile } from "@/lib/candidates/types";
import { ResumeManager } from "@/components/candidates/resume/resume-manager";
import { ProfileHeader } from "./profile-header";
import { CertificationsSection, EducationSection, ExperienceSection, ProjectsSection } from "./sections";
import { SkillsSection } from "./skills-section";
import { SummarySection } from "./summary-section";

interface CandidateProfileViewProps {
  profile: CandidateProfile;
  apiBase: string;
  mode: "hr" | "candidate";
  /** Resume manager inside the profile (HR). The portal has its own page. */
  showResume?: boolean;
  startEditing?: boolean;
  /** Extra cards for the side column (completion, HR metadata…). */
  aside?: ReactNode;
  headingAs?: "h1" | "h2";
  /** HR only: AI parsing controls on each resume version. */
  resumeAi?: ComponentProps<typeof ResumeManager>["ai"];
}

/** Full editable candidate profile, shared by HR and the candidate portal. */
export function CandidateProfileView({ profile, apiBase, mode, showResume = false, startEditing, aside, headingAs, resumeAi }: CandidateProfileViewProps) {
  const c = profile.candidate;
  return (
    <div className="flex flex-col gap-6">
      <ProfileHeader candidate={c} avatarUrl={profile.avatarUrl} apiBase={apiBase} mode={mode} startEditing={startEditing} headingAs={headingAs} />
      <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="flex min-w-0 flex-col gap-6">
          <SummarySection summary={c.professional_summary} objective={c.career_objective} apiBase={apiBase} />
          {showResume && <ResumeManager resumes={profile.resumes} apiBase={apiBase} ai={resumeAi} description="PDF or DOCX, up to 5 MB. Files are private; links expire after 60 seconds." />}
          <ExperienceSection items={profile.experience} apiBase={apiBase} />
          <EducationSection items={profile.education} apiBase={apiBase} />
          <ProjectsSection items={profile.projects} apiBase={apiBase} />
          <CertificationsSection items={profile.certifications} apiBase={apiBase} />
        </div>
        <div className="flex min-w-0 flex-col gap-6 xl:sticky xl:top-24">
          {aside}
          <SkillsSection skills={profile.skills} apiBase={apiBase} />
        </div>
      </div>
    </div>
  );
}
