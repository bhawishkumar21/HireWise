"use client";

import { useUrlParams } from "@/components/filters/use-url-params";

/** Date input bound to a URL param (YYYY-MM-DD). */
export function DateParam({ name, label }: { name: string; label: string }) {
  const { get, set } = useUrlParams();
  return (
    <label className="flex items-center gap-2 text-xs font-semibold text-fg-subtle">
      {label}
      <input type="date" value={get(name)} onChange={(e) => set({ [name]: e.target.value || null })} className="control h-9 w-auto px-2.5 text-[0.8125rem]" aria-label={`${label} date`} />
    </label>
  );
}

/** From/To pair inside its own toolbar row. */
export function DateRangeParams() {
  return (
    <div className="flex flex-wrap items-center gap-3">
      <DateParam name="from" label="From" />
      <DateParam name="to" label="To" />
    </div>
  );
}
