"use client";

import { LayoutGrid, Rows3, SlidersHorizontal } from "lucide-react";
import { useState } from "react";
import { ListToolbar, SearchParamInput, SelectParam } from "@/components/filters/list-controls";
import { useUrlParams } from "@/components/filters/use-url-params";
import { PIPELINE_STAGES } from "@/lib/applications/status";
import { cn } from "@/lib/cn";
import { STATUS_META } from "@/lib/format";

interface Props {
  jobs: { job_id: string; title: string }[];
  departments: { department_id: number; name: string }[];
  hrUsers: { id: string; full_name: string }[];
}

const FILTER_KEYS = ["q", "job", "department", "status", "assigned", "score", "from", "to"];

export function PipelineFilters({ jobs, departments, hrUsers }: Props) {
  const { get, set } = useUrlParams();
  // Below xl (phones, tablets, small laptops) the filter fields fold behind a button so the board gets more height.
  const [open, setOpen] = useState(false);
  const activeCount = FILTER_KEYS.filter((k) => k !== "q" && get(k)).length;
  return (
    <ListToolbar clearKeys={FILTER_KEYS}>
      <div className="flex min-w-0 gap-2 sm:max-w-md sm:flex-1 xl:max-w-xs xl:min-w-52">
        <SearchParamInput label="Search by candidate" placeholder="Search name or email…" />
        <button
          type="button"
          onClick={() => setOpen((o) => !o)}
          aria-expanded={open}
          aria-controls="pipeline-filter-fields"
          className={cn(
            "inline-flex h-9 shrink-0 items-center gap-1.5 rounded-lg border px-3 text-[0.8125rem] font-semibold transition-colors xl:hidden",
            open || activeCount ? "border-brand bg-brand-soft text-fg" : "border-line bg-surface text-fg-muted",
          )}
        >
          <SlidersHorizontal className="size-4" aria-hidden />
          Filters{activeCount > 0 && <span className="tabular-nums">({activeCount})</span>}
        </button>
      </div>
      {/* xl+: always shown, joining the search box in one wrapping row. */}
      <div
        id="pipeline-filter-fields"
        className={cn("gap-2 xl:contents", open ? "grid grid-cols-2 sm:flex sm:basis-full sm:flex-wrap sm:items-center" : "hidden")}
      >
        <SelectParam name="job" label="Filter by job" className="sm:max-w-48 xl:max-w-44" options={[{ value: "all", label: "All jobs" }, ...jobs.map((j) => ({ value: j.job_id, label: j.title }))]} />
        <SelectParam
          name="department"
          label="Filter by department"
          className="sm:max-w-44"
          options={[{ value: "all", label: "All departments" }, ...departments.map((d) => ({ value: String(d.department_id), label: d.name }))]}
        />
        <SelectParam name="status" label="Filter by stage" className="sm:max-w-44" options={[{ value: "all", label: "All stages" }, ...PIPELINE_STAGES.map((s) => ({ value: s, label: STATUS_META[s].label }))]} />
        <SelectParam
          name="assigned"
          label="Filter by assignee"
          options={[
            { value: "all", label: "Anyone" },
            { value: "me", label: "Assigned to me" },
            { value: "unassigned", label: "Unassigned" },
            ...hrUsers.map((u) => ({ value: u.id, label: u.full_name })),
          ]}
        />
        <SelectParam
          name="score"
          label="Minimum AI score"
          options={[
            { value: "all", label: "Any AI score" },
            { value: "50", label: "Score 50+" },
            { value: "60", label: "Score 60+" },
            { value: "75", label: "Score 75+" },
            { value: "90", label: "Score 90+" },
          ]}
        />
        <label className="flex items-center gap-1.5 text-xs text-fg-subtle">
          From
          <input type="date" aria-label="Applied from" value={get("from")} onChange={(e) => set({ from: e.target.value || null })} className="control h-9 w-auto min-w-0 flex-1 px-2 sm:w-36 sm:flex-none" />
        </label>
        <label className="flex items-center gap-1.5 text-xs text-fg-subtle">
          To
          <input type="date" aria-label="Applied to" value={get("to")} onChange={(e) => set({ to: e.target.value || null })} className="control h-9 w-auto min-w-0 flex-1 px-2 sm:w-36 sm:flex-none" />
        </label>
      </div>
    </ListToolbar>
  );
}

/** Board / table switch, stored in the URL (`view=table`). */
export function ViewToggle() {
  const { get, set } = useUrlParams();
  const view = get("view") === "table" ? "table" : "board";
  const options = [
    { value: "board", label: "Board", icon: LayoutGrid },
    { value: "table", label: "Table", icon: Rows3 },
  ] as const;
  return (
    <div role="radiogroup" aria-label="View" className="inline-flex rounded-xl border border-line bg-surface p-1 shadow-sm">
      {options.map((o) => {
        const active = view === o.value;
        return (
          <button
            key={o.value}
            type="button"
            role="radio"
            aria-checked={active}
            onClick={() => set({ view: o.value === "board" ? null : "table" })}
            className={cn(
              "inline-flex h-8 items-center gap-1.5 rounded-lg px-3 text-[0.8125rem] font-semibold transition-colors",
              active ? "bg-brand text-brand-fg shadow-sm" : "text-fg-muted hover:bg-subtle hover:text-fg",
            )}
          >
            <o.icon className="size-4" aria-hidden /> {o.label}
          </button>
        );
      })}
    </div>
  );
}
