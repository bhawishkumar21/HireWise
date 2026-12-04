import { SearchX, Users } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { AccountStatusBadge, RoleBadge } from "@/components/users/user-badges";
import { UserFilters } from "@/components/users/user-filters";
import { Avatar } from "@/components/ui/avatar";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { LocalTime } from "@/components/ui/local-time";
import { PageHeader } from "@/components/ui/page-header";
import { Pagination } from "@/components/ui/pagination";
import { SectionError } from "@/components/ui/section-error";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TBody, TD, TH, THead, TR } from "@/components/ui/table";
import { formatDateUTC } from "@/lib/format";
import { requireHrPage } from "@/lib/hr-auth";
import { getUserCounts, listUsers, parseUserParams } from "@/lib/users";

export const metadata: Metadata = { title: "User Management" };

export default function UsersPage({ searchParams }: PageProps<"/hr/users">) {
  return (
    <div className="flex flex-col gap-6">
      <PageHeader title="User Management" description="Everyone with a HireWise account. HR accounts manage hiring; candidate accounts use the candidate portal." />
      <Suspense fallback={<Skeleton className="h-[32rem] rounded-2xl" />}>
        <List searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function List({ searchParams }: { searchParams: PageProps<"/hr/users">["searchParams"] }) {
  await connection();
  const actor = await requireHrPage();
  const p = parseUserParams(await searchParams);
  const result = await Promise.all([listUsers(p), getUserCounts()]).catch((err: unknown) => err as Error);
  if (result instanceof Error) {
    console.error(result);
    return <SectionError title="Users could not be loaded" error={result} />;
  }
  const [page, counts] = result;
  const query: Record<string, string> = {};
  if (p.q) query.q = p.q;
  if (p.role !== "all") query.role = p.role;
  if (p.status !== "all") query.status = p.status;

  return (
    <Card as="section" aria-label="Users" className="overflow-hidden">
      <p className="px-5 pt-4 pb-3 text-sm text-fg-muted sm:px-6">
        <strong className="font-semibold text-fg">{counts.hr}</strong> HR · <strong className="font-semibold text-fg">{counts.candidate}</strong> candidates
        {counts.interviewer > 0 && (
          <>
            {" "}
            · <strong className="font-semibold text-fg">{counts.interviewer}</strong> interviewer logins
          </>
        )}
        {counts.deactivated > 0 && (
          <>
            {" "}
            · <strong className="font-semibold text-fg">{counts.deactivated}</strong> deactivated
          </>
        )}
      </p>
      <UserFilters />
      {page.rows.length === 0 ? (
        <div className="border-t border-line">
          {Object.keys(query).length ? (
            <EmptyState icon={<SearchX />} title="No users match these filters" description="Try another name, access level or status." />
          ) : (
            <EmptyState icon={<Users />} title="No accounts yet" description="Accounts appear here when people sign up." />
          )}
        </div>
      ) : (
        <Table caption="Users">
          <THead>
            <tr>
              <TH>User</TH>
              <TH>Access</TH>
              <TH>Status</TH>
              <TH>Created</TH>
              <TH>Last sign-in</TH>
              <TH className="text-right">
                <span className="sr-only">Actions</span>
              </TH>
            </tr>
          </THead>
          <TBody>
            {page.rows.map((u) => (
              <TR key={u.id}>
                <TD className="min-w-[14rem]">
                  <div className="flex items-center gap-3">
                    <Avatar name={u.full_name || u.email} size="sm" />
                    <div className="min-w-0">
                      <Link href={`/hr/users/${u.id}`} className="block truncate font-semibold text-fg hover:text-brand-ink hover:underline">
                        {u.full_name || "No name"}
                        {u.id === actor.id && <span className="ml-1.5 text-xs font-medium text-fg-subtle">(you)</span>}
                      </Link>
                      <p className="truncate text-xs text-fg-subtle">{u.email}</p>
                    </div>
                  </div>
                </TD>
                <TD>
                  <RoleBadge role={u.role} />
                </TD>
                <TD>
                  <AccountStatusBadge status={u.status} />
                </TD>
                <TD className="whitespace-nowrap">{formatDateUTC(u.created_at)}</TD>
                <TD className="text-xs whitespace-nowrap text-fg-muted">{u.last_sign_in_at ? <LocalTime iso={u.last_sign_in_at} /> : "Never"}</TD>
                <TD className="text-right">
                  <Link href={`/hr/users/${u.id}`} className="text-[0.8125rem] font-semibold whitespace-nowrap text-brand-ink hover:underline">
                    View details
                  </Link>
                </TD>
              </TR>
            ))}
          </TBody>
        </Table>
      )}
      <Pagination page={page.page} pageSize={page.pageSize} total={page.total} pathname="/hr/users" params={query} noun="users" />
    </Card>
  );
}
