import { Compass } from "lucide-react";
import { Logo } from "@/components/brand/logo";
import { ButtonLink } from "@/components/ui/button";

export default function NotFound() {
  return (
    <div className="flex min-h-dvh flex-col items-center justify-center gap-8 px-4 text-center">
      <Logo />
      <div className="flex flex-col items-center gap-3">
        <span className="inline-flex size-12 items-center justify-center rounded-2xl border border-line bg-surface text-fg-subtle shadow-sm">
          <Compass className="size-5" aria-hidden />
        </span>
        <p className="eyebrow">404</p>
        <h1 className="text-3xl font-extrabold tracking-tight text-fg">This page doesn&rsquo;t exist</h1>
        <p className="max-w-sm text-sm text-fg-muted">The link may be broken, or the page may belong to a module that hasn&rsquo;t launched yet.</p>
      </div>
      <div className="flex flex-wrap justify-center gap-3">
        <ButtonLink href="/">Back to home</ButtonLink>
        <ButtonLink href="/hr/dashboard" variant="secondary">
          HR workspace
        </ButtonLink>
      </div>
    </div>
  );
}
