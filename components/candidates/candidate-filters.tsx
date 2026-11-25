"use client";

import { ListToolbar, SearchParamInput, SelectParam } from "@/components/filters/list-controls";
import { EDUCATION_LEVEL_LABEL } from "@/lib/candidates/format";
import { EDUCATION_LEVELS } from "@/lib/candidates/types";

const EXPERIENCE = [
  { value: "0-1", label: "Under 1 year" },
  { value: "1-3", label: "1–3 years" },
  { value: "3-5", label: "3–5 years" },
  { value: "5-10", label: "5–10 years" },
  { value: "10+", label: "10+ years" },
];

const SORTS = [
  { value: "newest", label: "Newest first" },
  { value: "oldest", label: "Oldest first" },
  { value: "name", label: "Name A–Z" },
  { value: "experience", label: "Most experience" },
];

export function CandidateFilters() {
  return (
    <ListToolbar clearKeys={["q", "skill", "education", "experience", "resume", "status", "sort"]}>
      <SearchParamInput label="Search candidates" placeholder="Search name or email…" />
      <SearchParamInput name="skill" label="Filter by skill" placeholder="Has skill, e.g. React" />
      <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap">
        <SelectParam
          name="education"
          label="Filter by highest education"
          options={[
            { value: "all", label: "Any education" },
            ...[...EDUCATION_LEVELS].reverse().map((l) => ({ value: l, label: EDUCATION_LEVEL_LABEL[l] })),
            { value: "none", label: "None listed" },
          ]}
        />
        <SelectParam name="experience" label="Filter by total experience" options={[{ value: "all", label: "Any experience" }, ...EXPERIENCE]} />
        <SelectParam
          name="resume"
          label="Filter by resume"
          options={[
            { value: "all", label: "Resume: any" },
            { value: "yes", label: "Has resume" },
            { value: "no", label: "No resume" },
          ]}
        />
        <SelectParam
          name="status"
          label="Filter by status"
          options={[
            { value: "all", label: "All statuses" },
            { value: "active", label: "Active" },
            { value: "inactive", label: "Inactive" },
          ]}
        />
        <SelectParam name="sort" label="Sort candidates" defaultValue="newest" options={SORTS} className="col-span-2 sm:col-span-1" />
      </div>
    </ListToolbar>
  );
}
