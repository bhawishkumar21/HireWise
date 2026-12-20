import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { GroupInterviewForm, type GroupInterviewFormValues } from "@/components/interviews/group-interview-form";
import { InterviewForm, type InterviewFormValues } from "@/components/interviews/interview-form";
import { ScheduleTypeTabs } from "@/components/interviews/schedule-type-tabs";
import { BackLink } from "@/components/jobs/job-page-parts";
import { Alert } from "@/components/ui/alert";
import { PageHeader } from "@/components/ui/page-header";
import { SectionError } from "@/components/ui/section-error";
import { Skeleton } from "@/components/ui/skeleton";
import { requireHrPage } from "@/lib/hr-auth";
import { ROUND_PRESETS } from "@/lib/interviews/constants";
import { getApplicationInterviews, groupInterviewsAvailable, listActiveInterviewers, listSchedulableApplications } from "@/lib/interviews/queries";
import { addDays, COMMON_TIMEZONES, ORG_TIMEZONE, todayKey } from "@/lib/interviews/time";
import { isUuid } from "@/lib/list-params";

export const metadata: Metadata = { title: "Schedule interview" };

export default function NewInterviewPage({ searchParams }: PageProps<"/hr/interviews/new">) {
  return (
    <div className="flex flex-col gap-6">
      <BackLink href="/hr/interviews" label="Interviews" />
      <Suspense fallback={<Skeleton className="h-[40rem] rounded-2xl" />}>
        <Form searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function Form({ searchParams }: Pick<PageProps<"/hr/interviews/new">, "searchParams">) {
  await connection();
  await requireHrPage();
  const sp = await searchParams;
  if (sp.type === "group") return <GroupForm />;
  return (
    <>
      <PageHeader
        eyebrow="Interviews"
        title="Schedule an interview"
        description="Pick a shortlisted application, set the round and time, and assign the interviewers. Conflicts are checked as you go."
      />
      <ScheduleTypeTabs group={false} />
      <IndividualForm sp={sp} />
    </>
  );
}

async function IndividualForm({ sp }: { sp: Awaited<PageProps<"/hr/interviews/new">["searchParams"]> }) {
  const wanted = typeof sp.application === "string" && isUuid(sp.application) ? sp.application : "";
  const data = await Promise.all([listSchedulableApplications(), listActiveInterviewers()]).catch((err: unknown) => err as Error);
  if (data instanceof Error) {
    console.error(data);
    return <SectionError title="The scheduling form could not be loaded" error={data} />;
  }
  const [applications, interviewers] = data;
  const preselected = applications.some((a) => a.application_id === wanted) ? wanted : "";

  // Suggest the next standard round that this application hasn't had yet.
  let round: string = ROUND_PRESETS[0];
  if (preselected) {
    const { interviews } = await getApplicationInterviews(preselected).catch(() => ({ interviews: [] }));
    const used = new Set(interviews.filter((i) => i.status !== "cancelled").map((i) => i.round_name.toLowerCase()));
    round = ROUND_PRESETS.find((r) => !used.has(r.toLowerCase())) ?? ROUND_PRESETS[ROUND_PRESETS.length - 1];
  }

  const initial: InterviewFormValues = {
    application_id: preselected,
    round_name: round,
    interview_type: "online",
    date: addDays(todayKey(), 1),
    start_time: "10:00",
    end_time: "11:00",
    timezone: ORG_TIMEZONE,
    meeting_link: "",
    location: "",
    instructions: "",
    hr_notes: "",
    interviewer_ids: [],
  };
  return <InterviewForm mode="create" applications={applications} interviewers={interviewers} initial={initial} timezones={COMMON_TIMEZONES} cancelHref={preselected ? `/hr/applications/${preselected}` : "/hr/interviews"} />;
}

/** One session, one shared meeting link, several candidates of the same job (0013). */
async function GroupForm() {
  const header = (
    <>
      <PageHeader
        eyebrow="Interviews"
        title="Schedule a group interview"
        description="Invite several shortlisted candidates for the same job to one session with one shared meeting link. Each candidate keeps their own application, invitation, feedback and decision."
      />
      <ScheduleTypeTabs group />
    </>
  );
  const data = await Promise.all([groupInterviewsAvailable(), listSchedulableApplications(), listActiveInterviewers()]).catch((err: unknown) => err as Error);
  if (data instanceof Error) {
    console.error(data);
    return (
      <>
        {header}
        <SectionError title="The scheduling form could not be loaded" error={data} />
      </>
    );
  }
  const [available, applications, interviewers] = data;
  if (!available) {
    return (
      <>
        {header}
        <Alert tone="warning" title="Group interviews are not set up yet">
          Apply the database migration <code>0013_group_interviews.sql</code> in the Supabase SQL Editor, then reload this page. Individual interviews keep working in the meantime.
        </Alert>
      </>
    );
  }
  const initial: GroupInterviewFormValues = {
    job_id: "",
    application_ids: [],
    round_name: ROUND_PRESETS[0],
    interview_type: "online",
    date: addDays(todayKey(), 1),
    start_time: "10:00",
    end_time: "11:00",
    timezone: ORG_TIMEZONE,
    meeting_link: "",
    location: "",
    instructions: "",
    hr_notes: "",
    interviewer_ids: [],
  };
  return (
    <>
      {header}
      <GroupInterviewForm mode="create" applications={applications} interviewers={interviewers} initial={initial} timezones={COMMON_TIMEZONES} cancelHref="/hr/interviews" />
    </>
  );
}
