"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Select } from "@/components/ui/input";
import { PIPELINE_STAGES } from "@/lib/applications/status";
import { cn } from "@/lib/cn";
import { STATUS_META } from "@/lib/format";
import type { ApplicationStatus } from "@/lib/types";
import { useStatusChange, type StatusTarget } from "./use-status-change";

/** Presentational stage picker (the keyboard / touch alternative to dragging). */
export function StageSelect({
  value,
  onSelect,
  label,
  disabled,
  size = "sm",
  className,
}: {
  value: ApplicationStatus;
  onSelect: (to: ApplicationStatus) => void;
  label: string;
  disabled?: boolean;
  size?: "sm" | "md";
  className?: string;
}) {
  return (
    <Select
      aria-label={label}
      controlSize={size}
      wrapperClassName={cn("w-full", className)}
      value={value}
      disabled={disabled}
      onChange={(e) => onSelect(e.target.value as ApplicationStatus)}
    >
      {PIPELINE_STAGES.map((s) => (
        <option key={s} value={s}>
          {s === value ? `${STATUS_META[s].label} (current)` : `Move to ${STATUS_META[s].label}`}
        </option>
      ))}
    </Select>
  );
}

/** Stage picker wired to the API; refreshes the page after a saved change. */
export function StatusControl({ target, size = "sm", askNote = false, className }: { target: StatusTarget; size?: "sm" | "md"; askNote?: boolean; className?: string }) {
  const router = useRouter();
  const { change, dialog } = useStatusChange();
  const [busy, setBusy] = useState(false);

  return (
    <>
      <StageSelect
        value={target.status}
        size={size}
        className={className}
        disabled={busy}
        label={`Change stage for ${target.candidate_name}`}
        onSelect={async (to) => {
          setBusy(true);
          const ok = await change(target, to, { askNote });
          setBusy(false);
          if (ok) router.refresh();
        }}
      />
      {dialog}
    </>
  );
}
