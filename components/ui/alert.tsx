import { CircleCheck, Info, TriangleAlert, CircleX } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "@/lib/cn";

type Tone = "info" | "success" | "warning" | "danger";

const STYLES: Record<Tone, { box: string; icon: ReactNode }> = {
  info: { box: "border-info/25 bg-info-soft text-info-ink", icon: <Info className="size-4" aria-hidden /> },
  success: { box: "border-success/25 bg-success-soft text-success-ink", icon: <CircleCheck className="size-4" aria-hidden /> },
  warning: { box: "border-warning/30 bg-warning-soft text-warning-ink", icon: <TriangleAlert className="size-4" aria-hidden /> },
  danger: { box: "border-danger/25 bg-danger-soft text-danger-ink", icon: <CircleX className="size-4" aria-hidden /> },
};

interface AlertProps {
  tone?: Tone;
  title?: ReactNode;
  children?: ReactNode;
  action?: ReactNode;
  className?: string;
}

export function Alert({ tone = "info", title, children, action, className }: AlertProps) {
  const s = STYLES[tone];
  return (
    <div
      role={tone === "danger" ? "alert" : "status"}
      className={cn("flex items-start gap-3 rounded-xl border px-4 py-3 text-sm", s.box, className)}
    >
      <span className="mt-0.5 shrink-0">{s.icon}</span>
      <div className="min-w-0 flex-1">
        {title && <p className="font-semibold">{title}</p>}
        {children && <div className={cn(title ? "mt-0.5" : null, "text-fg-muted")}>{children}</div>}
      </div>
      {action}
    </div>
  );
}
