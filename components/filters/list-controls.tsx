"use client";

import { Search, X } from "lucide-react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Select } from "@/components/ui/input";
import { cn } from "@/lib/cn";
import { useUrlParams } from "./use-url-params";

/** Debounced search box bound to a URL param (default `q`). */
export function SearchParamInput({ placeholder, label, name = "q" }: { placeholder: string; label: string; name?: string }) {
  const { get, set } = useUrlParams();
  const urlValue = get(name);
  const [value, setValue] = useState(urlValue);
  const timer = useRef<number | undefined>(undefined);

  // Keep the box in sync when the URL changes elsewhere (e.g. "Clear filters").
  const [lastUrlValue, setLastUrlValue] = useState(urlValue);
  if (urlValue !== lastUrlValue) {
    setLastUrlValue(urlValue);
    setValue(urlValue);
  }

  useEffect(() => () => window.clearTimeout(timer.current), []);

  return (
    <div className="relative min-w-0 flex-1 sm:max-w-xs">
      <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-fg-subtle" aria-hidden />
      <input
        type="search"
        aria-label={label}
        value={value}
        placeholder={placeholder}
        maxLength={80}
        onChange={(e) => {
          const next = e.target.value;
          setValue(next);
          window.clearTimeout(timer.current);
          timer.current = window.setTimeout(() => set({ [name]: next.trim() || null }), 350);
        }}
        className="control h-9 pr-8 pl-9 [&::-webkit-search-cancel-button]:hidden"
      />
      {value && (
        <button
          type="button"
          onClick={() => {
            setValue("");
            window.clearTimeout(timer.current);
            set({ [name]: null });
          }}
          aria-label="Clear search"
          className="absolute top-1/2 right-2 -translate-y-1/2 rounded p-1 text-fg-subtle hover:bg-subtle hover:text-fg"
        >
          <X className="size-3.5" aria-hidden />
        </button>
      )}
    </div>
  );
}

/** <Select> bound to a URL param; "all" (or "") removes the param. */
export function SelectParam({
  name,
  label,
  options,
  defaultValue = "all",
  className,
}: {
  name: string;
  label: string;
  options: { value: string; label: string }[];
  defaultValue?: string;
  className?: string;
}) {
  const { get, set } = useUrlParams();
  return (
    <Select
      aria-label={label}
      controlSize="sm"
      wrapperClassName={cn("w-full sm:w-auto", className)}
      className="h-9 sm:min-w-36"
      value={get(name) || defaultValue}
      onChange={(e) => set({ [name]: e.target.value === defaultValue ? null : e.target.value })}
    >
      {options.map((o) => (
        <option key={o.value} value={o.value}>
          {o.label}
        </option>
      ))}
    </Select>
  );
}

/** Toolbar row that dims while a URL update is in flight. */
export function ListToolbar({ children, clearKeys }: { children: ReactNode; clearKeys: string[] }) {
  const { get, clear, pending } = useUrlParams();
  const active = clearKeys.some((k) => get(k));
  return (
    <div
      className={cn("flex flex-col gap-2 px-5 pb-4 transition-opacity sm:flex-row sm:flex-wrap sm:items-center sm:px-6", pending && "opacity-60")}
      aria-busy={pending}
    >
      {children}
      {active && (
        <button
          type="button"
          onClick={() => clear(clearKeys)}
          className="inline-flex h-9 items-center gap-1 rounded-lg px-2.5 text-[0.8125rem] font-semibold text-fg-muted transition-colors hover:bg-subtle hover:text-fg sm:ml-auto"
        >
          <X className="size-3.5" aria-hidden /> Clear filters
        </button>
      )}
    </div>
  );
}
