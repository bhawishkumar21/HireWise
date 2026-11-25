import type { ReactNode } from "react";
import { LogoMark } from "@/components/brand/logo";
import { Card } from "@/components/ui/card";

export function AuthCard({ title, description, children }: { title: string; description: string; children: ReactNode }) {
  return (
    <div className="mx-auto flex w-full max-w-md flex-col items-center gap-6 py-4 sm:py-8">
      <LogoMark className="size-12" />
      <div className="text-center">
        <h1 className="text-2xl font-extrabold tracking-tight text-fg">{title}</h1>
        <p className="mt-1 text-sm text-fg-muted">{description}</p>
      </div>
      <Card className="w-full p-6 sm:p-8">{children}</Card>
    </div>
  );
}
