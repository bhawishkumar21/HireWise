import type { ReactNode } from "react";
import { cn } from "@/lib/cn";

interface FieldProps {
  id: string;
  label: ReactNode;
  error?: string | null;
  hint?: ReactNode;
  /** Shown at the end of the label row, e.g. "Optional" or a counter. */
  aside?: ReactNode;
  children: ReactNode;
  className?: string;
}

/**
 * Label + control + hint/error. Give the control `id`, `aria-invalid` and
 * `aria-describedby={`${id}-msg`}` so the message is announced.
 */
export function Field({ id, label, error, hint, aside, children, className }: FieldProps) {
  return (
    <div className={cn("flex flex-col gap-1.5", className)}>
      <div className="flex items-baseline justify-between gap-2">
        <label htmlFor={id} className="text-[0.8125rem] font-semibold text-fg">
          {label}
        </label>
        {aside && <span className="text-xs text-fg-subtle">{aside}</span>}
      </div>
      {children}
      {(error || hint) && (
        <p
          id={`${id}-msg`}
          className={cn("text-xs", error ? "font-medium text-danger-ink" : "text-fg-subtle")}
          role={error ? "alert" : undefined}
        >
          {error ?? hint}
        </p>
      )}
    </div>
  );
}
