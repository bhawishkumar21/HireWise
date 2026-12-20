import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { GroupInterviewForm, type GroupInterviewFormValues } from "@/components/interviews/group-interview-form";
import { BackLink } from "@/components/jobs/job-page-parts";
import { Alert } from "@/components/ui/alert";
import { ButtonLink } from "@/components/ui/button";
import { PageHeader } from "@/components/ui/page-header";
import { SectionError } from "@/components/ui/section-error";
import { Skeleton } from "@/components/ui/skeleton";
import { requireHrPage } from "@/lib/hr-auth";
import type { InterviewType } from "@/lib/interviews/constants";
import { getInterviewSessionDetail, listActiveInterviewers, type SchedulableApplication } from "@/lib/interviews/queries";
import { COMMON_TIMEZONES, dateKeyIn, timeIn } from "@/lib/interviews/time";

export const metadata: Metadata = { title: "Edit group interview" };

type Props = PageProps<"/hr/interviews/sessions/[sessionId]/edit">;

export default function EditGroupInterviewPage({ params, searchParams }: Props) {
  return (
    <Suspense fallback={<Skeleton className="h-[40rem] rounded-2xl" />}>
      <Editor params={params} searchParams={searchParams} />
    </Suspense>
  );
}

async function Editor({ params, searchParams }: Props) {
  await connection();
  await requireHrPage();
  const { sessionId } = await params;
  const reschedule = (await searchParams).reschedule === "1";
  const data = await Promise.all([getInterviewSessionDetail(sessionId), listActiveInterviewers()]).catch((err: unknown) => err as Error);
  if (data instanceof Error) {
    console.error(data);
    return <SectionError title="The group interview could not be loaded" error={data} />;
  }
  const [d, active] = data;
  if (!d) notFound();
  const s = d.session;

  const header = (
    <>
      <BackLink href={`/hr/interviews/sessions/${s.session_id}`} label="Group interview" />
      <PageHeader
        eyebrow={`Group interview · ${s.job_title}`}
        title={reschedule ? "Reschedule group interview" : "Edit group interview"}
        description={
          reschedule
            ? "Change the date, time, meeting link or panel for everyone still scheduled. Each candidate's previous schedule is kept in their history with your reason, and each candidate and interviewer is e-mailed the new details."
            : "Update the session details for everyone still scheduled. Changing the time, format, link or panel counts as a reschedule and needs a reason."
        }
      />
    </>
  );

  const scheduled = d.participants.filter((p) => p.status === "scheduled");
  if (scheduled.length === 0) {
    return (
      <div className="flex flex-col gap-6">
        {header}
        <Alert tone="info" title={`This group interview is ${s.status}`} action={<ButtonLink href={`/hr/interviews/sessions/${s.session_id}`} variant="secondary" size="sm">Back to details</ButtonLink>}>
          Only sessions with a candidate still scheduled can be edited or rescheduled. To meet the candidates again, schedule a new round.
        </Alert>
      </div>
    );
  }

  const applications: SchedulableApplication[] = scheduled.map((p) => ({
    application_id: p.application_id,
    candidate_id: p.candidate_id,
    candidate_name: p.candidate_name,
    candidate_email: p.candidate_email,
    job_id: p.job_id,
    job_title: p.job_title,
    department: p.department,
    status: p.application_status,
  }));
  const initial: GroupInterviewFormValues = {
    job_id: s.job_id,
    application_ids: applications.map((a) => a.application_id),
    round_name: s.round_name,
    interview_type: (s.interview_type === "onsite" ? "onsite" : "online") as InterviewType,
    date: dateKeyIn(s.starts_at, s.timezone),
    start_time: timeIn(s.starts_at, s.timezone),
    end_time: timeIn(s.ends_at, s.timezone),
    timezone: s.timezone,
    meeting_link: s.meeting_link ?? "",
    location: s.location ?? "",
    instructions: s.instructions,
    hr_notes: s.hr_notes,
    interviewer_ids: d.interviewers.map((i) => i.interviewer_id),
  };
  const timezones = COMMON_TIMEZONES.includes(s.timezone) ? COMMON_TIMEZONES : [s.timezone, ...COMMON_TIMEZONES];

  return (
    <div className="flex flex-col gap-6">
      {header}
      <GroupInterviewForm mode="edit" sessionId={s.session_id} applications={applications} interviewers={active} initial={initial} timezones={timezones} cancelHref={`/hr/interviews/sessions/${s.session_id}`} />
    </div>
  );
}
