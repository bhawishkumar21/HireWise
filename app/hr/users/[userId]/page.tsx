import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense, type ReactNode } from "react";
import { BackLink } from "@/components/jobs/job-page-parts";
import { AccountStatusBadge, RoleBadge } from "@/components/users/user-badges";
import { UserActions } from "@/components/users/user-actions";
import { Avatar } from "@/components/ui/avatar";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { LocalTime } from "@/components/ui/local-time";
import { SectionError } from "@/components/ui/section-error";
import { Skeleton } from "@/components/ui/skeleton";
import { formatDateUTC } from "@/lib/format";
import { requireHrPage } from "@/lib/hr-auth";
import { isUuid } from "@/lib/list-params";
import { getUser, isHrRole } from "@/lib/users";

export const metadata: Metadata = { title: "User details" };

export default function UserPage({ params }: PageProps<"/hr/users/[userId]">) {
  return (
    <div className="flex flex-col gap-6">
      <BackLink href="/hr/users" label="User Management" />
      <Suspense fallback={<Skeleton className="h-96 rounded-2xl" />}>
        <Detail params={params} />
      </Suspense>
    </div>
  );
}

async function Detail({ params }: Pick<PageProps<"/hr/users/[userId]">, "params">) {
  await connection();
  const actor = await requireHrPage();
  const { userId } = await params;
  if (!isUuid(userId)) notFound();
  const user = await getUser(userId).catch((err: unknown) => err as Error);
  if (user instanceof Error) {
    console.error(user);
    return <SectionError title="This account could not be loaded" error={user} />;
  }
  if (!user) notFound();
  const providers = user.providers.map((p) => (p === "email" ? "Email and password" : p === "google" ? "Google" : p)).join(", ") || "—";

  return (
    <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_22rem]">
      <Card as="section" aria-labelledby="user-title">
        <div className="flex items-center gap-4 p-5 sm:p-6">
          <Avatar name={user.full_name || user.email} size="lg" />
          <div className="min-w-0">
            <h1 id="user-title" className="truncate text-xl font-bold tracking-tight text-fg">
              {user.full_name || "No name"}
              {user.id === actor.id && <span className="ml-2 text-sm font-medium text-fg-subtle">(you)</span>}
            </h1>
            <p className="truncate text-sm text-fg-muted">{user.email}</p>
            <div className="mt-2 flex flex-wrap gap-2">
              <RoleBadge role={user.role} />
              <AccountStatusBadge status={user.status} />
            </div>
          </div>
        </div>
        <CardBody className="border-t border-line">
          <UserActions
            userId={user.id}
            name={user.full_name}
            email={user.email}
            isSelf={user.id === actor.id}
            isHr={isHrRole(user.role)}
            isInterviewer={user.role === "interviewer"}
            status={user.status}
          />
        </CardBody>
      </Card>

      <Card as="section" aria-label="Account details">
        <CardHeader title="Account details" />
        <dl className="divide-y divide-line px-5 pb-2 text-sm sm:px-6">
          <Row label="Access">{isHrRole(user.role) ? "HR" : user.role === "interviewer" ? "Interviewer (interviews only)" : "Candidate"}</Row>
          <Row label="Created">{formatDateUTC(user.created_at)}</Row>
          <Row label="Last sign-in">{user.last_sign_in_at ? <LocalTime iso={user.last_sign_in_at} /> : "Never"}</Row>
          <Row label="Signs in with">{providers}</Row>
          {user.role === "candidate" && (
            <Row label="Candidate record">
              {user.candidate_id ? (
                <Link href={`/hr/candidates/${user.candidate_id}`} className="font-semibold text-brand-ink hover:underline">
                  Open profile
                </Link>
              ) : (
                <span className="text-fg-subtle">Not created yet</span>
              )}
            </Row>
          )}
        </dl>
        <p className="border-t border-line px-5 py-3 text-xs text-fg-subtle sm:px-6">Passwords and sign-in tokens are never shown here.</p>
      </Card>
    </div>
  );
}

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-3 py-2.5">
      <dt className="text-fg-muted">{label}</dt>
      <dd className="text-right font-medium text-fg">{children}</dd>
    </div>
  );
}
