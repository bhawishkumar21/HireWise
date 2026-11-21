"use client";

import { X } from "lucide-react";
import { useState, type KeyboardEvent } from "react";
import { cn } from "@/lib/cn";

interface TagInputProps {
  id: string;
  value: string[];
  onChange: (next: string[]) => void;
  placeholder?: string;
  max?: number;
  /** Values (lower-cased) that may not be added because another list has them. */
  blocked?: string[];
  invalid?: boolean;
  describedBy?: string;
  tone?: "brand" | "neutral";
}

/**
 * Chip list editor: type and press Enter or comma to add, Backspace on an
 * empty field removes the last chip. Blank and duplicate values are ignored.
 */
export function TagInput({
  id,
  value,
  onChange,
  placeholder = "Type and press Enter",
  max = 30,
  blocked = [],
  invalid,
  describedBy,
  tone = "neutral",
}: TagInputProps) {
  const [draft, setDraft] = useState("");
  const [note, setNote] = useState<string | null>(null);

  function add(raw: string) {
    const parts = raw
      .split(",")
      .map((s) => s.trim().replace(/\s+/g, " "))
      .filter(Boolean);
    if (parts.length === 0) return;

    const next = [...value];
    for (const p of parts) {
      const key = p.toLowerCase();
      if (next.length >= max) {
        setNote(`Up to ${max} skills`);
        break;
      }
      if (p.length > 60) {
        setNote("Each skill must be 60 characters or fewer");
        continue;
      }
      if (next.some((v) => v.toLowerCase() === key)) {
        setNote(`“${p}” is already listed`);
        continue;
      }
      if (blocked.includes(key)) {
        setNote(`“${p}” is already in the other skills list`);
        continue;
      }
      next.push(p);
    }
    onChange(next);
    setDraft("");
  }

  function onKeyDown(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === "Enter" || e.key === ",") {
      e.preventDefault();
      add(draft);
    } else if (e.key === "Backspace" && draft === "" && value.length > 0) {
      onChange(value.slice(0, -1));
    }
  }

  return (
    <div>
      <div
        className={cn(
          "control flex min-h-10 flex-wrap items-center gap-1.5 px-2 py-1.5",
          "focus-within:border-brand focus-within:shadow-[0_0_0_3px_var(--ring)]",
        )}
        aria-invalid={invalid || undefined}
        onClick={() => document.getElementById(id)?.focus()}
      >
        {value.map((tag) => (
          <span
            key={tag}
            className={cn(
              "inline-flex items-center gap-1 rounded-md border py-0.5 pr-1 pl-2 text-xs font-semibold",
              tone === "brand" ? "border-brand/25 bg-brand-soft text-brand-ink" : "border-line bg-subtle text-fg-muted",
            )}
          >
            {tag}
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onChange(value.filter((v) => v !== tag));
              }}
              aria-label={`Remove ${tag}`}
              className="rounded p-0.5 opacity-70 transition hover:bg-fg/10 hover:opacity-100"
            >
              <X className="size-3" aria-hidden />
            </button>
          </span>
        ))}
        <input
          id={id}
          value={draft}
          onChange={(e) => {
            setNote(null);
            if (e.target.value.endsWith(",")) add(e.target.value);
            else setDraft(e.target.value);
          }}
          onKeyDown={onKeyDown}
          onBlur={() => add(draft)}
          placeholder={value.length === 0 ? placeholder : "Add another…"}
          aria-describedby={describedBy}
          className="h-7 min-w-[8rem] flex-1 bg-transparent px-1 text-sm text-fg outline-none placeholder:text-fg-subtle"
        />
      </div>
      {note && (
        <p className="mt-1 text-xs text-warning-ink" role="status">
          {note}
        </p>
      )}
    </div>
  );
}
