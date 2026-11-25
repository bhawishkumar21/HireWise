import type { Metadata } from "next";
import { CreateCandidateForm } from "@/components/candidates/create-candidate-form";
import { BackLink } from "@/components/jobs/job-page-parts";
import { PageHeader } from "@/components/ui/page-header";

export const metadata: Metadata = { title: "Add candidate" };

export default function NewCandidatePage() {
  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-6">
      <BackLink href="/hr/candidates" label="All candidates" />
      <PageHeader
        title="Add a candidate"
        description="Create the core profile first. You'll add education, experience, skills, projects, certifications and resumes on the next page."
      />
      <CreateCandidateForm />
    </div>
  );
}
