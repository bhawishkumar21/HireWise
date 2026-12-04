"use client";

import { ListToolbar, SearchParamInput, SelectParam } from "@/components/filters/list-controls";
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

/** Toolbar for the interview list: search, job and interviewer (the view tabs pick the status). */
export function InterviewListFilters({ jobs, interviewers }: Options) {
  return (
    <ListToolbar clearKeys={["q", "interviewer", "job"]}>
      <SearchParamInput placeholder="Search candidate or job…" label="Search interviews" />
      <div className="grid grid-cols-2 gap-2 sm:flex">
        <SelectParam name="job" label="Filter by job" options={[{ value: "all", label: "All jobs" }, ...jobs.map((j) => ({ value: j.job_id, label: j.title }))]} />
        <SelectParam
          name="interviewer"
          label="Filter by interviewer"
          options={[{ value: "all", label: "All interviewers" }, ...interviewers.map((i) => ({ value: i.interviewer_id, label: i.full_name }))]}
        />
      </div>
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
