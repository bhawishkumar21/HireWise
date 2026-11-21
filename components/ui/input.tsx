import type { InputHTMLAttributes, SelectHTMLAttributes, TextareaHTMLAttributes } from "react";
import { cn } from "@/lib/cn";

/* Form controls share the `control` utility defined in globals.css. */

type ControlSize = "sm" | "md";
const SIZE: Record<ControlSize, string> = {
  sm: "h-8 px-2.5 text-[0.8125rem]",
  md: "h-10 px-3",
};

export function Input({
  className,
  controlSize = "md",
  ...props
}: InputHTMLAttributes<HTMLInputElement> & { controlSize?: ControlSize }) {
  return <input className={cn("control", SIZE[controlSize], className)} {...props} />;
}

export function Textarea({ className, ...props }: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <textarea className={cn("control min-h-20 px-3 py-2.5", className)} {...props} />;
}

export function Select({
  className,
  wrapperClassName = "w-full",
  controlSize = "md",
  children,
  ...props
}: SelectHTMLAttributes<HTMLSelectElement> & { controlSize?: ControlSize; wrapperClassName?: string }) {
  return (
    <div className={cn("relative", wrapperClassName)}>
      <select className={cn("control appearance-none pr-9", SIZE[controlSize], className)} {...props}>
        {children}
      </select>
      <svg
        viewBox="0 0 16 16"
        className="pointer-events-none absolute top-1/2 right-3 size-4 -translate-y-1/2 text-fg-subtle"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        aria-hidden
      >
        <path d="M4 6l4 4 4-4" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    </div>
  );
}

export function Checkbox({
  label,
  className,
  ...props
}: Omit<InputHTMLAttributes<HTMLInputElement>, "type"> & { label: string }) {
  return (
    <label className={cn("inline-flex cursor-pointer items-center gap-2 text-sm text-fg-muted select-none", className)}>
      <input type="checkbox" className="size-4 rounded accent-[var(--brand)]" {...props} />
      {label}
    </label>
  );
}
