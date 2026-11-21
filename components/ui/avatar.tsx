import { EyeOff } from "lucide-react";
import { cn } from "@/lib/cn";

const SIZES = { sm: "size-8 text-xs", md: "size-10 text-sm", lg: "size-12 text-base" } as const;

/** Initials avatar. With no name it renders an anonymised placeholder. */
export function Avatar({ name, size = "md", className }: { name?: string | null; size?: keyof typeof SIZES; className?: string }) {
  const initials = name
    ?.split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase())
    .join("");

  return (
    <span
      className={cn(
        "inline-flex shrink-0 items-center justify-center rounded-full font-bold",
        initials ? "bg-brand-soft text-brand-ink" : "border border-dashed border-line-strong bg-subtle text-fg-subtle",
        SIZES[size],
        className,
      )}
      aria-hidden
    >
      {initials || <EyeOff className="size-[45%]" />}
    </span>
  );
}
