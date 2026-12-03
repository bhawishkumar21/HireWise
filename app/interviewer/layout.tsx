import type { Metadata } from "next";
import { Suspense } from "react";
import { HrShell } from "@/components/layout/hr-shell";
import { AccountMenu } from "@/components/portal/account-menu";
import { ToastProvider } from "@/components/ui/toast";
import { getSessionUser } from "@/lib/auth";

export const metadata: Metadata = {
  title: { default: "Interviewer workspace", template: "%s · HireWise Interviews" },
};

export default function InterviewerLayout({ children }: LayoutProps<"/interviewer">) {
  return (
    <ToastProvider>
      <HrShell
        workspace="interviewer"
        account={
          <Suspense fallback={<span className="size-9" aria-hidden />}>
            <Account />
          </Suspense>
        }
      >
        {children}
      </HrShell>
    </ToastProvider>
  );
}

/** proxy.ts requires a session for /interviewer; pages check interviewer access. */
async function Account() {
  const user = await getSessionUser().catch(() => null);
  if (!user) return null;
  return <AccountMenu user={{ name: user.fullName || user.email, email: user.email }} subtitle="Interviewer" signOutTo="/interviewer-sign-in" />;
}
