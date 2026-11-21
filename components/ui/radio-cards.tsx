"use client";

import type { ReactNode } from "react";
import { cn } from "@/lib/cn";

export interface RadioCardOption<T extends string> {
  value: T;
  label: string;
  description?: string;
  icon?: ReactNode;
}

interface RadioCardsProps<T extends string> {
  name: string;
  legend: string;
  value: T;
  options: RadioCardOption<T>[];
  onChange: (value: T) => void;
  columns?: 2 | 3;
  error?: string | null;
}

/** Native radio inputs styled as selectable cards (keyboard: arrow keys). */
export function RadioCards<T extends string>({
  name,
  legend,
  value,
  options,
  onChange,
  columns = 3,
  error,
}: RadioCardsProps<T>) {
  return (
    <fieldset className="flex flex-col gap-1.5">
      <legend className="mb-1.5 text-[0.8125rem] font-semibold text-fg">{legend}</legend>
      <div className={cn("grid gap-2", columns === 3 ? "sm:grid-cols-3" : "sm:grid-cols-2")}>
        {options.map((o) => {
          const checked = o.value === value;
          return (
            <label
              key={o.value}
              className={cn(
                "flex cursor-pointer items-start gap-3 rounded-xl border px-3.5 py-3 transition-[border-color,background-color,box-shadow]",
                checked
                  ? "border-brand bg-brand-soft shadow-[0_0_0_3px_var(--ring)]"
                  : "border-line-strong bg-surface hover:border-brand/50",
              )}
            >
              <input
                type="radio"
                name={name}
                value={o.value}
                checked={checked}
                onChange={() => onChange(o.value)}
                className="mt-0.5 size-4 shrink-0 accent-[var(--brand)]"
              />
              <span className="min-w-0">
                <span className="flex items-center gap-1.5 text-sm font-semibold text-fg">
                  {o.icon}
                  {o.label}
                </span>
                {o.description && <span className="mt-0.5 block text-xs text-fg-muted">{o.description}</span>}
              </span>
            </label>
          );
        })}
      </div>
      {error && (
        <p className="text-xs font-medium text-danger-ink" role="alert">
          {error}
        </p>
      )}
    </fieldset>
  );
}
