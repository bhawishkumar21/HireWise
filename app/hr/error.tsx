"use client";

import { RotateCcw, TriangleAlert } from "lucide-react";
import { Button, ButtonLink } from "@/components/ui/button";
import { Card } from "@/components/ui/card";

/** Last-resort error boundary for the HR workspace (inside the shell). */
export default function HrError({ error, retry }: { error: Error & { digest?: string }; retry: () => void }) {
  return (
    <Card role="alert" className="mx-auto flex max-w-lg flex-col items-center gap-4 px-6 py-12 text-center">
      <span className="inline-flex size-12 items-center justify-center rounded-2xl bg-danger-soft text-danger-ink">
        <TriangleAlert className="size-5" aria-hidden />
      </span>
      <div>
        <h1 className="text-lg font-bold text-fg">Something went wrong</h1>
        <p className="mt-1 text-sm text-fg-muted">This page hit an unexpected error. Try again, or go back to the dashboard.</p>
        {error.digest && <p className="mt-2 font-mono text-xs text-fg-subtle">Reference: {error.digest}</p>}
      </div>
      <div className="flex gap-2">
        <Button onClick={() => retry()}>
          <RotateCcw className="size-4" aria-hidden /> Try again
        </Button>
        <ButtonLink href="/hr/dashboard" variant="secondary">
          Dashboard
        </ButtonLink>
      </div>
    </Card>
  );
}
