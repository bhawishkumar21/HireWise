import { EyeOff } from "lucide-react";
import { cn } from "@/lib/cn";

const SIZES = { sm: "size-8 text-xs", md: "size-10 text-sm", lg: "size-12 text-base" } as const;

const XL = "size-20 text-2xl";

/**
 * Profile avatar: the photo when `src` is given, otherwise initials, otherwise
 * an anonymised placeholder.
 */
export function Avatar({
  name,
  src,
  size = "md",
  className,
}: {
  name?: string | null;
  src?: string | null;
  size?: keyof typeof SIZES | "xl";
  className?: string;
}) {
  const sizeClass = size === "xl" ? XL : SIZES[size];
  if (src) {
    return (
      // Short-lived signed URL from private storage; next/image would need the host allow-listed and cached.
      // eslint-disable-next-line @next/next/no-img-element
      <img src={src} alt="" className={cn("shrink-0 rounded-full border border-line object-cover", sizeClass, className)} />
    );
  }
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
        sizeClass,
        className,
      )}
      aria-hidden
    >
      {initials || <EyeOff className="size-[45%]" />}
    </span>
  );
}
