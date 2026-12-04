import { Check, Minus } from "lucide-react";
import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense, type ReactNode } from "react";
import { SettingsForm } from "@/components/settings/settings-form";
import { Badge } from "@/components/ui/badge";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/page-header";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TBody, TD, TH, THead, TR } from "@/components/ui/table";
import { isAiConfigured } from "@/lib/ai/gemini";
import { requireHrPage } from "@/lib/hr-auth";
import { notificationConfig, notificationConfigProblems } from "@/lib/notifications/config";
import { getAppSettings } from "@/lib/settings";

export const metadata: Metadata = { title: "System Settings" };

/** What each application role can do (enforced by the server and database, not by this table). */
const ACCESS: [string, boolean, boolean][] = [
  ["Create, edit, publish and close jobs", true, false],
  ["View applicants, CVs and AI screening results", true, false],
  ["Move candidates through the Recruitment Pipeline", true, false],
  ["Schedule and reschedule interviews", true, false],
  ["Make hiring decisions", true, false],
  ["View analytics and download reports", true, false],
  ["Manage user accounts", true, false],
  ["View email and activity logs", true, false],
  ["Change system settings", true, false],
  ["Browse published jobs and apply", false, true],
  ["Manage own candidate profile and resume", false, true],
  ["See own application status and interviews", false, true],
];

export default function SettingsPage() {
  return (
    <div className="flex flex-col gap-6">
      <PageHeader title="System Settings" description="Organization details and who can do what in HireWise." />
      <Suspense fallback={<Skeleton className="h-[36rem] rounded-2xl" />}>
        <Settings />
      </Suspense>
    </div>
  );
}

async function Settings() {
  await connection();
  await requireHrPage();
  const s = await getAppSettings();
  const mode = notificationConfig.deliveryMode();
  const emailOk = notificationConfigProblems().length === 0;

  return (
    <div className="flex flex-col gap-6">
      <Card as="section" aria-labelledby="org-title">
        <CardHeader title={<span id="org-title">Organization</span>} />
        <CardBody>
          <SettingsForm
            stored={s.stored}
            initial={{ organization_name: s.organization_name, contact_email: s.contact_email ?? "", default_min_passing_score: String(s.default_min_passing_score) }}
          />
        </CardBody>
      </Card>

      <Card as="section" aria-labelledby="access-title" className="overflow-hidden">
        <CardHeader
          title={<span id="access-title">Roles and access</span>}
          description="HireWise has two roles. HR runs hiring; candidates use the candidate portal. Give or remove HR access from User Management."
        />
        <Table caption="What each role can do">
          <THead>
            <tr>
              <TH>Action</TH>
              <TH className="text-center">HR</TH>
              <TH className="text-center">Candidate</TH>
            </tr>
          </THead>
          <TBody>
            {ACCESS.map(([label, hr, cand]) => (
              <TR key={label}>
                <TD>{label}</TD>
                <TD className="text-center">
                  <Mark on={hr} />
                </TD>
                <TD className="text-center">
                  <Mark on={cand} />
                </TD>
              </TR>
            ))}
          </TBody>
        </Table>
        <p className="border-t border-line px-5 py-3 text-xs text-fg-subtle sm:px-6">
          Nobody can change their own access. Interviewers you add under Interviews can sign in only to see and give feedback on interviews assigned to them.
        </p>
      </Card>

      <Card as="section" aria-labelledby="int-title">
        <CardHeader title={<span id="int-title">Connected services</span>} description="Read-only. These are set up by your technical administrator." />
        <dl className="divide-y divide-line px-5 pb-2 text-sm sm:px-6">
          <Row label="Candidate emails">
            {emailOk ? (
              <Badge tone={mode === "live" ? "success" : "warning"}>{mode === "live" ? "Sending to real recipients" : "Test mode — sent to a test inbox"}</Badge>
            ) : (
              <Badge tone="danger">Not fully set up</Badge>
            )}
          </Row>
          <Row label="AI resume screening">{isAiConfigured() ? <Badge tone="success">Connected</Badge> : <Badge tone="danger">Not set up</Badge>}</Row>
          <Row label="Google Sheets records">{emailOk ? <Badge tone="success">Connected (through the email workflow)</Badge> : <Badge tone="danger">Not set up</Badge>}</Row>
        </dl>
      </Card>
    </div>
  );
}

function Mark({ on }: { on: boolean }) {
  return on ? (
    <span className="inline-flex text-success" aria-label="Yes">
      <Check className="size-4" aria-hidden />
    </span>
  ) : (
    <span className="inline-flex text-fg-subtle" aria-label="No">
      <Minus className="size-4" aria-hidden />
    </span>
  );
}

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 py-3">
      <dt className="text-fg-muted">{label}</dt>
      <dd>{children}</dd>
    </div>
  );
}
