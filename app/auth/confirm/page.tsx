import type { Metadata } from "next";
import { Suspense } from "react";
import { PortalShell } from "@/components/layout/portal-shell";
import { AuthConfirm } from "@/components/portal/auth-confirm";
import { AuthCard } from "@/components/portal/auth-card";
import { Skeleton } from "@/components/ui/skeleton";

export const metadata: Metadata = {
  title: "Confirm your account · HireWise Careers",
  robots: { index: false },
};

/** Outcome of an e-mail confirmation link or Google sign-in (see app/auth/callback/route.ts). */
export default function AuthConfirmPage() {
  return (
    <PortalShell>
      <AuthCard
        title="Account confirmation"
        description="Finishing your sign-in to HireWise."
      >
        <Suspense fallback={<Skeleton className="h-40" />}>
          <AuthConfirm />
        </Suspense>
      </AuthCard>
    </PortalShell>
  );
}
