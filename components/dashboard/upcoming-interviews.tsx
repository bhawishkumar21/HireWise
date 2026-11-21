import { CalendarClock, Video } from "lucide-react";
import { Avatar } from "@/components/ui/avatar";
import { Card, CardHeader } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { LocalTime } from "@/components/ui/local-time";
import type { UpcomingInterview } from "@/lib/types";

export function UpcomingInterviews({ interviews }: { interviews: UpcomingInterview[] }) {
  return (
    <Card as="section" aria-labelledby="interviews-title" className="flex flex-col">
      <CardHeader title={<span id="interviews-title">Upcoming interviews</span>} description="Next scheduled interviews" />
      {interviews.length === 0 ? (
        <EmptyState
          icon={<CalendarClock />}
          title="No upcoming interviews"
          description="Booked interviews will appear here. Scheduling arrives in a later phase."
          className="py-10"
        />
      ) : (
        <ul className="flex flex-col divide-y divide-line px-5 py-2 sm:px-6">
          {interviews.map((iv) => (
            <li key={iv.application_id} className="flex items-start gap-3 py-3">
              <Avatar name={iv.full_name} size="sm" />
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-semibold text-fg">{iv.full_name}</p>
                <p className="truncate text-xs text-fg-muted">{iv.job_title}</p>
                <p className="mt-1 flex flex-wrap items-center gap-x-2 text-xs text-fg-subtle">
                  <LocalTime iso={iv.interview_start} />
                  {iv.interview_mode && (
                    <span className="inline-flex items-center gap-1 capitalize">
                      <Video className="size-3" aria-hidden /> {iv.interview_mode}
                    </span>
                  )}
                  {iv.interviewer_name && <span>with {iv.interviewer_name}</span>}
                </p>
              </div>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}
