import type { Metadata } from "next";
import { Suspense } from "react";
import { PortalShell } from "@/components/layout/portal-shell";
import { AccountMenu } from "@/components/portal/account-menu";
import { ToastProvider } from "@/components/ui/toast";
import { getSessionUser } from "@/lib/auth";

export const metadata: Metadata = {
  title: { default: "Careers", template: "%s · HireWise Careers" },
};

export default function PortalLayout({ children }: LayoutProps<"/portal">) {
  return (
    <ToastProvider>
      <PortalShell
        account={
          <Suspense fallback={<span className="size-9" aria-hidden />}>
            <Account />
          </Suspense>
        }
      >
        {children}
      </PortalShell>
    </ToastProvider>
  );
}

/** Reads the session cookie, so it streams in behind Suspense. */
async function Account() {
  const user = await getSessionUser().catch(() => null);
  return <AccountMenu user={user ? { name: user.fullName, email: user.email } : null} />;
}
