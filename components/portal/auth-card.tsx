import type { ReactNode } from "react";
import { LogoMark } from "@/components/brand/logo";

export function AuthCard({ title, description, children }: { title: string; description: string; children: ReactNode }) {
  return (
    <div className="relative isolate mx-auto flex w-full max-w-md flex-col items-center gap-6 py-4 sm:py-8">
      {/* soft neon halo behind the card (static) */}
      <div
        className="pointer-events-none absolute inset-x-[-20%] top-16 -z-10 h-[26rem] bg-[radial-gradient(closest-side_at_35%_45%,color-mix(in_srgb,var(--brand)_16%,transparent),transparent),radial-gradient(closest-side_at_70%_60%,color-mix(in_srgb,var(--pink)_12%,transparent),transparent),radial-gradient(closest-side_at_55%_30%,color-mix(in_srgb,var(--ai)_12%,transparent),transparent)]"
        aria-hidden
      />
      <LogoMark className="size-12" />
      <div className="text-center">
        <h1 className="font-display text-[2rem] leading-tight font-bold tracking-[-0.04em] text-fg">{title}</h1>
        <p className="mt-1.5 text-sm text-fg-muted">{description}</p>
      </div>
      <div className="surface-card relative w-full overflow-hidden rounded-3xl p-6 sm:p-8">
        <span className="absolute inset-x-0 top-0 h-[3px] bg-[linear-gradient(90deg,var(--brand),var(--ai),var(--pink))]" aria-hidden />
        {children}
      </div>
    </div>
  );
}
