"use client";

import { ListToolbar, SearchParamInput, SelectParam } from "@/components/filters/list-controls";
import { useUrlParams } from "@/components/filters/use-url-params";
import { INTERVIEW_STATUS_META, INTERVIEW_STATUSES, INTERVIEW_TYPE_LABEL, INTERVIEW_TYPES } from "@/lib/interviews/constants";

interface Options {
  jobs: { job_id: string; title: string }[];
  interviewers: { interviewer_id: string; full_name: string }[];
}

function SelectFilters({ jobs, interviewers }: Options) {
  return (
    <>
      <SelectParam
        name="status"
        label="Filter by status"
        options={[{ value: "all", label: "All statuses" }, ...INTERVIEW_STATUSES.map((s) => ({ value: s, label: INTERVIEW_STATUS_META[s].label }))]}
      />
      <SelectParam
        name="interviewer"
        label="Filter by interviewer"
        options={[{ value: "all", label: "All interviewers" }, ...interviewers.map((i) => ({ value: i.interviewer_id, label: i.full_name }))]}
      />
      <SelectParam name="job" label="Filter by job" options={[{ value: "all", label: "All jobs" }, ...jobs.map((j) => ({ value: j.job_id, label: j.title }))]} />
      <SelectParam name="type" label="Filter by interview type" options={[{ value: "all", label: "All types" }, ...INTERVIEW_TYPES.map((t) => ({ value: t, label: INTERVIEW_TYPE_LABEL[t] }))]} />
    </>
  );
}

function DateParam({ name, label }: { name: string; label: string }) {
  const { get, set } = useUrlParams();
  return (
    <label className="flex items-center gap-2 text-xs font-semibold text-fg-subtle">
      {label}
      <input type="date" value={get(name)} onChange={(e) => set({ [name]: e.target.value || null })} className="control h-9 w-auto px-2.5 text-[0.8125rem]" aria-label={`${label} date`} />
    </label>
  );
}

/** Toolbar for the interview list: search, status, interviewer, job, type and date range. */
export function InterviewListFilters(props: Options) {
  return (
    <ListToolbar clearKeys={["q", "status", "interviewer", "job", "type", "from", "to"]}>
      <SearchParamInput placeholder="Search candidate or job…" label="Search interviews" />
      <SelectFilters {...props} />
      <DateParam name="from" label="From" />
      <DateParam name="to" label="To" />
    </ListToolbar>
  );
}

/** Calendar filters (the visible period is the date range). */
export function CalendarFilters(props: Options) {
  return (
    <ListToolbar clearKeys={["status", "interviewer", "job", "type"]}>
      <SelectFilters {...props} />
    </ListToolbar>
  );
}
