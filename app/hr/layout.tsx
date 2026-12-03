import type { Metadata } from "next";
import { Suspense } from "react";
import { HrShell } from "@/components/layout/hr-shell";
import { AccountMenu } from "@/components/portal/account-menu";
import { ToastProvider } from "@/components/ui/toast";
import { getHrActor } from "@/lib/hr-auth";

export const metadata: Metadata = {
  title: { default: "HR workspace", template: "%s · HireWise HR" },
};

export default function HrLayout({ children }: LayoutProps<"/hr">) {
  return (
    <ToastProvider>
      <HrShell
        account={
          <Suspense fallback={<span className="size-9" aria-hidden />}>
            <HrAccount />
          </Suspense>
        }
      >
        {children}
      </HrShell>
    </ToastProvider>
  );
}

/** Signed-in HR user (proxy.ts already gates /hr; this reads the session). */
async function HrAccount() {
  const actor = await getHrActor().catch(() => null);
  if (!actor) return null;
  return <AccountMenu user={{ name: actor.fullName, email: actor.email }} subtitle={actor.role === "admin" ? "Admin" : "HR"} signOutTo="/hr-sign-in" />;
}
