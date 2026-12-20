import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { InterviewForm, type InterviewFormValues } from "@/components/interviews/interview-form";
import { BackLink } from "@/components/jobs/job-page-parts";
import { Alert } from "@/components/ui/alert";
import { ButtonLink } from "@/components/ui/button";
import { PageHeader } from "@/components/ui/page-header";
import { SectionError } from "@/components/ui/section-error";
import { Skeleton } from "@/components/ui/skeleton";
import { requireHrPage } from "@/lib/hr-auth";
import type { InterviewType } from "@/lib/interviews/constants";
import { getApplicationSummary, getAssignedInterviewers, getInterviewRecord, listActiveInterviewers } from "@/lib/interviews/queries";
import { COMMON_TIMEZONES, dateKeyIn, timeIn } from "@/lib/interviews/time";

export const metadata: Metadata = { title: "Edit interview" };

type Props = PageProps<"/hr/interviews/[interviewId]/edit">;

export default function EditInterviewPage({ params, searchParams }: Props) {
  return (
    <Suspense fallback={<Skeleton className="h-[40rem] rounded-2xl" />}>
      <Editor params={params} searchParams={searchParams} />
    </Suspense>
  );
}

async function Editor({ params, searchParams }: Props) {
  await connection();
  await requireHrPage();
  const { interviewId } = await params;
  const reschedule = (await searchParams).reschedule === "1";
  const iv = await getInterviewRecord(interviewId).catch((err: unknown) => err as Error);
  if (iv instanceof Error) {
    console.error(iv);
    return <SectionError title="The interview could not be loaded" error={iv} />;
  }
  if (!iv) notFound();
  // A group participant's time, link and panel belong to the session (0013).
  if (iv.session_id) redirect(`/hr/interviews/sessions/${iv.session_id}/edit${reschedule ? "?reschedule=1" : ""}`);

  const header = (
    <>
      <BackLink href={`/hr/interviews/${iv.interview_id}`} label="Interview details" />
      <PageHeader
        eyebrow={iv.round_name}
        title={reschedule ? "Reschedule interview" : "Edit interview"}
        description={reschedule ? "Change the date, time, format or interviewers. The previous schedule is kept in the history with your reason." : "Update the interview details. Changing the time, format or interviewers counts as a reschedule and needs a reason."}
      />
    </>
  );

  if (iv.status !== "scheduled") {
    return (
      <div className="flex flex-col gap-6">
        {header}
        <Alert tone="info" title={`This interview is ${iv.status}`} action={<ButtonLink href={`/hr/interviews/${iv.interview_id}`} variant="secondary" size="sm">Back to details</ButtonLink>}>
          Only scheduled interviews can be edited or rescheduled. To meet the candidate again, schedule a new round.
        </Alert>
      </div>
    );
  }

  const data = await Promise.all([getApplicationSummary(iv.application_id), listActiveInterviewers(), getAssignedInterviewers(iv.interview_id)]).catch((err: unknown) => err as Error);
  if (data instanceof Error) {
    console.error(data);
    return <SectionError title="The form could not be loaded" error={data} />;
  }
  const [app, active, assigned] = data;
  if (!app) notFound();

  const initial: InterviewFormValues = {
    application_id: iv.application_id,
    round_name: iv.round_name,
    interview_type: (iv.interview_type === "onsite" ? "onsite" : "online") as InterviewType,
    date: dateKeyIn(iv.starts_at, iv.timezone),
    start_time: timeIn(iv.starts_at, iv.timezone),
    end_time: timeIn(iv.ends_at, iv.timezone),
    timezone: iv.timezone,
    meeting_link: iv.meeting_link ?? "",
    location: iv.location ?? "",
    instructions: iv.instructions,
    hr_notes: iv.hr_notes,
    interviewer_ids: assigned.map((a) => a.interviewer_id),
  };
  const timezones = COMMON_TIMEZONES.includes(iv.timezone) ? COMMON_TIMEZONES : [iv.timezone, ...COMMON_TIMEZONES];

  return (
    <div className="flex flex-col gap-6">
      {header}
      {iv.interview_type === "phone" && <Alert tone="info">This interview was booked as a phone interview before interview management existed. Choose online or on-site to save changes.</Alert>}
      <InterviewForm mode="edit" interviewId={iv.interview_id} applications={[app]} interviewers={active} initial={initial} timezones={timezones} cancelHref={`/hr/interviews/${iv.interview_id}`} />
    </div>
  );
}
