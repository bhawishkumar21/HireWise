import { Inbox, Plus } from "lucide-react";
import type { Metadata } from "next";
import type { ReactNode } from "react";
import { LogoMark, Wordmark } from "@/components/brand/logo";
import { ModalDemo, ProgressRingDemo, SegmentedDemo, SwitchDemo, TabsDemo } from "@/components/design-system/interactive-demos";
import { DemoCalendar } from "@/components/marketing/landing/demo-calendar";
import { Alert } from "@/components/ui/alert";
import { Avatar } from "@/components/ui/avatar";
import { AiBadge, Badge, ScoreBadge, SoonBadge, StatusBadge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardBody, CardFooter, CardHeader } from "@/components/ui/card";
import { Disclosure, DisclosureGroup } from "@/components/ui/disclosure";
import { DonutChart } from "@/components/ui/donut-chart";
import { EmptyState } from "@/components/ui/empty-state";
import { Field } from "@/components/ui/field";
import { Checkbox, Input, Select, Textarea } from "@/components/ui/input";
import { Meter } from "@/components/ui/meter";
import { ScoreRing } from "@/components/ui/score-ring";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TBody, TD, TH, THead, TR } from "@/components/ui/table";
import { APPLICATION_STATUSES } from "@/lib/types";

export const metadata: Metadata = {
  title: "Design system",
  description: "HireWise tokens and reusable UI components.",
};

const SWATCHES: { group: string; tokens: { name: string; varName: string; text?: string }[] }[] = [
  {
    group: "Surfaces",
    tokens: [
      { name: "canvas", varName: "--canvas" },
      { name: "surface", varName: "--surface" },
      { name: "subtle", varName: "--subtle" },
      { name: "line", varName: "--line" },
      { name: "line-strong", varName: "--line-strong" },
    ],
  },
  {
    group: "Text",
    tokens: [
      { name: "fg", varName: "--fg", text: "--canvas" },
      { name: "fg-muted", varName: "--fg-muted", text: "--canvas" },
      { name: "fg-subtle", varName: "--fg-subtle", text: "--canvas" },
    ],
  },
  {
    group: "Brand, AI & neon accent",
    tokens: [
      { name: "brand", varName: "--brand", text: "--brand-fg" },
      { name: "brand-soft", varName: "--brand-soft", text: "--brand-ink" },
      { name: "ai", varName: "--ai", text: "--ai-fg" },
      { name: "ai-soft", varName: "--ai-soft", text: "--ai-ink" },
      { name: "pink", varName: "--pink", text: "--brand-fg" },
      { name: "pink-soft", varName: "--pink-soft", text: "--pink-ink" },
    ],
  },
  {
    group: "Feedback",
    tokens: [
      { name: "success", varName: "--success-soft", text: "--success-ink" },
      { name: "warning", varName: "--warning-soft", text: "--warning-ink" },
      { name: "danger", varName: "--danger-soft", text: "--danger-ink" },
      { name: "info", varName: "--info-soft", text: "--info-ink" },
    ],
  },
];

const TYPE_SCALE = [
  { label: "Giant (Archivo, width 125)", className: "hw-giant text-6xl text-fg", sample: "Talent" },
  { label: "Display (Archivo)", className: "font-display text-5xl font-bold tracking-[-0.045em]", sample: "Where talent meets intelligent hiring." },
  { label: "Heading 1 (Archivo)", className: "font-display text-[2rem] font-semibold tracking-[-0.03em]", sample: "Recruitment dashboard" },
  { label: "Heading 2", className: "text-xl font-bold tracking-tight", sample: "Create a job posting" },
  { label: "Title", className: "text-[0.9375rem] font-semibold", sample: "Pipeline status" },
  { label: "Body", className: "text-sm text-fg-muted", sample: "Review AI-screened applicants, make decisions and book interviews." },
  { label: "Caption", className: "text-xs text-fg-subtle", sample: "Applied 21 Nov 2026" },
  { label: "Eyebrow", className: "eyebrow", sample: "Capabilities" },
  { label: "Mono", className: "font-mono text-sm tracking-wide", sample: "CAND-7F3A21C4" },
];

export default function DesignSystemPage() {
  return (
    <div className="mx-auto max-w-6xl px-4 py-14 sm:px-6 lg:px-8">
      <p className="eyebrow">Foundation</p>
      <h1 className="font-display mt-2 text-4xl font-bold tracking-[-0.035em] text-fg">HireWise design system</h1>
      <p className="mt-3 max-w-2xl text-fg-muted">
        &ldquo;Night Shift&rdquo;: tokens and components shared by the public site and the HR, interviewer and candidate
        workspaces. White is the default theme; toggle it in the header to review every element in dark mode. Electric
        purple is for people and primary actions, electric blue is reserved for AI, and pink is the neon accent. The
        neon gradient (purple → blue → pink) is kept for focal moments: hero type, the profile gauge, the calendar&apos;s
        selected day and the closing wordmark. Motion tokens: micro 160ms, state 240ms, entrances 520ms on an expo-out
        curve; everything respects reduced motion.
      </p>

      <Section title="Motion components">
        <div className="grid gap-6 lg:grid-cols-2">
          <Card className="flex flex-col gap-6 p-6">
            <p className="text-sm font-semibold text-fg">HUD gauge (profile completion)</p>
            <ProgressRingDemo />
          </Card>
          <Card className="flex flex-col gap-6 p-6">
            <p className="text-sm font-semibold text-fg">Sliding tabs and segmented control</p>
            <TabsDemo />
            <SegmentedDemo />
          </Card>
        </div>
        <Card className="mt-6 overflow-hidden">
          <p className="border-b border-line px-6 py-3.5 text-sm font-semibold text-fg">Focus calendar (sample interviews)</p>
          <DemoCalendar />
        </Card>
      </Section>

      <Section title="Brand">
        <Card className="flex flex-wrap items-center gap-8 p-6">
          <div className="flex items-end gap-4">
            <LogoMark className="size-16" />
            <LogoMark className="size-10" />
            <LogoMark className="size-6" />
          </div>
          <div className="flex items-center gap-3">
            <LogoMark className="size-10" />
            <Wordmark className="text-2xl" />
          </div>
          <p className="max-w-sm text-sm text-fg-muted">
            The mark is an <strong className="text-fg">H</strong> whose crossbar rises into a check: a hire, approved.
            The tile runs from electric purple (people) to electric blue (AI). The wordmark is set in Archivo; “Wise” carries the same gradient. Interface text is Geist.
          </p>
        </Card>
      </Section>

      <Section title="Color tokens">
        <div className="grid gap-6 md:grid-cols-2">
          {SWATCHES.map((g) => (
            <Card key={g.group} className="p-5">
              <p className="mb-3 text-sm font-semibold text-fg">{g.group}</p>
              <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                {g.tokens.map((t) => (
                  <li
                    key={t.name}
                    className="flex h-16 flex-col justify-end rounded-lg border border-line p-2 text-[0.6875rem] font-semibold"
                    style={{ background: `var(${t.varName})`, color: `var(${t.text ?? "--fg"})` }}
                  >
                    {t.name}
                  </li>
                ))}
              </ul>
            </Card>
          ))}
          <Card className="p-5 md:col-span-2">
            <p className="mb-3 text-sm font-semibold text-fg">Data-viz categorical slots (fixed order)</p>
            <ul className="flex flex-wrap gap-2">
              {[1, 2, 3, 4, 5, 6, 7, 8].map((n) => (
                <li key={n} className="flex items-center gap-2 rounded-lg border border-line px-2.5 py-1.5 text-xs text-fg-muted">
                  <span className="size-3 rounded-[3px]" style={{ background: `var(--series-${n})` }} aria-hidden />
                  series-{n}
                </li>
              ))}
            </ul>
          </Card>
        </div>
      </Section>

      <Section title="Typography">
        <Card className="divide-y divide-line">
          {TYPE_SCALE.map((t) => (
            <div key={t.label} className="flex flex-col gap-1 px-6 py-4 sm:flex-row sm:items-baseline sm:gap-8">
              <span className="w-24 shrink-0 text-xs font-semibold text-fg-subtle">{t.label}</span>
              <span className={`min-w-0 truncate text-fg ${t.className}`}>{t.sample}</span>
            </div>
          ))}
        </Card>
      </Section>

      <Section title="Buttons">
        <Card className="flex flex-col gap-5 p-6">
          <Row>
            <Button>Primary</Button>
            <Button variant="secondary">Secondary</Button>
            <Button variant="ghost">Ghost</Button>
            <Button variant="danger-soft">Danger soft</Button>
            <Button variant="danger">Danger</Button>
          </Row>
          <Row>
            <Button size="sm">Small</Button>
            <Button size="md">Medium</Button>
            <Button size="lg">Large</Button>
            <Button size="icon" variant="secondary" aria-label="Add">
              <Plus className="size-4" aria-hidden />
            </Button>
            <Button loading>Saving</Button>
            <Button disabled>Disabled</Button>
          </Row>
        </Card>
      </Section>

      <Section title="Form controls">
        <Card className="grid gap-6 p-6 md:grid-cols-2">
          <Field id="ds-name" label="Full name" hint="As it appears on your resume.">
            <Input id="ds-name" placeholder="Jane Doe" aria-describedby="ds-name-msg" />
          </Field>
          <Field id="ds-email" label="Email" error="Enter a valid email address">
            <Input id="ds-email" defaultValue="jane@" aria-invalid aria-describedby="ds-email-msg" />
          </Field>
          <Field id="ds-dept" label="Department">
            <Select id="ds-dept" defaultValue="eng">
              <option value="eng">Engineering</option>
              <option value="design">Design</option>
            </Select>
          </Field>
          <Field id="ds-disabled" label="Disabled">
            <Input id="ds-disabled" disabled defaultValue="Read only" />
          </Field>
          <Field id="ds-notes" label="Notes" aside="Optional" className="md:col-span-2">
            <Textarea id="ds-notes" rows={3} placeholder="Add context for the audit log…" />
          </Field>
          <div className="flex flex-wrap items-center gap-6 md:col-span-2">
            <Checkbox label="Must-have skill" defaultChecked />
            <SwitchDemo />
          </div>
        </Card>
      </Section>

      <Section title="Badges">
        <Card className="flex flex-col gap-5 p-6">
          <Row>
            {(["neutral", "brand", "success", "warning", "danger", "info", "ai"] as const).map((t) => (
              <Badge key={t} tone={t}>
                {t}
              </Badge>
            ))}
            <AiBadge>AI screened</AiBadge>
            <SoonBadge />
          </Row>
          <Row>
            {APPLICATION_STATUSES.map((s) => (
              <StatusBadge key={s} status={s} />
            ))}
          </Row>
          <Row>
            <ScoreBadge score={86} threshold={70} />
            <ScoreBadge score={54} threshold={70} />
            <ScoreBadge score={null} threshold={70} />
            <ScoreRing value={86} />
            <ScoreRing value={62} tone="ai" label="skills" />
            <Avatar name="Ayesha Khan" />
            <Avatar />
          </Row>
        </Card>
      </Section>

      <Section title="Cards & feedback">
        <div className="grid gap-6 md:grid-cols-2">
          <Card>
            <CardHeader title="Card title" description="Supporting description text." action={<Badge tone="brand">Label</Badge>} />
            <CardBody className="flex flex-col gap-4">
              <Meter label="TypeScript" value={92} tag="must-have · 30% weight" />
              <Meter label="Experience" value={74} tone="ai" />
            </CardBody>
            <CardFooter>
              <Button variant="ghost" size="sm">
                Cancel
              </Button>
              <Button size="sm">Save</Button>
            </CardFooter>
          </Card>
          <div className="flex flex-col gap-3">
            <Alert tone="info" title="Information">Neutral guidance for the current screen.</Alert>
            <Alert tone="success" title="Saved">The job posting is live.</Alert>
            <Alert tone="warning" title="Heads up">The notification webhook is not configured.</Alert>
            <Alert tone="danger" title="Something went wrong">The request could not be completed.</Alert>
          </div>
          <Card>
            <EmptyState icon={<Inbox />} title="No applications yet" description="Empty states explain what will appear and how to get there." action={<Button size="sm" variant="secondary">Primary action</Button>} />
          </Card>
          <Card className="flex flex-col gap-4 p-6">
            <DisclosureGroup>
              <Disclosure title="Accordion section" meta="3 items">
                <p className="text-sm text-fg-muted">Dense detail stays hidden until it is needed.</p>
              </Disclosure>
              <Disclosure title="Another section">
                <p className="text-sm text-fg-muted">Built on native details/summary.</p>
              </Disclosure>
            </DisclosureGroup>
            <div className="flex flex-col gap-2">
              <Skeleton className="h-4 w-1/2" />
              <Skeleton className="h-10" />
            </div>
            <ModalDemo />
          </Card>
        </div>
      </Section>

      <Section title="Table">
        <Card className="overflow-hidden">
          <Table caption="Example table">
            <THead>
              <tr>
                <TH>Role</TH>
                <TH>Department</TH>
                <TH className="text-right">Pass ≥</TH>
                <TH>Status</TH>
              </tr>
            </THead>
            <TBody>
              {[
                ["Full-Stack Developer", "Engineering", 70, true],
                ["Data Analyst", "Data & Analytics", 65, true],
                ["Product Designer", "Design", 75, false],
              ].map(([role, dept, pass, open]) => (
                <TR key={String(role)}>
                  <TD className="font-semibold text-fg">{role}</TD>
                  <TD>{dept}</TD>
                  <TD className="text-right tabular-nums">{pass}%</TD>
                  <TD>{open ? <Badge tone="success" dot="var(--success)">Open</Badge> : <Badge>Closed</Badge>}</TD>
                </TR>
              ))}
            </TBody>
          </Table>
        </Card>
      </Section>

      <Section title="Data visualization">
        <div className="grid gap-6 md:grid-cols-2">
          <DonutChart
            title="Pipeline status"
            subtitle="Round donut with legend; hover a slice or row"
            unit="applicants"
            data={[
              { key: "a", label: "Pending HR", value: 12, color: "var(--series-1)" },
              { key: "b", label: "Approved", value: 5, color: "var(--series-3)" },
              { key: "c", label: "Scheduled", value: 4, color: "var(--series-7)" },
              { key: "d", label: "Rejected", value: 9, color: "var(--series-2)" },
            ]}
          />
          <DonutChart title="Empty state" unit="applicants" data={[]} />
        </div>
      </Section>
    </div>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="mt-14">
      <h2 className="mb-4 text-lg font-bold tracking-tight text-fg">{title}</h2>
      {children}
    </section>
  );
}

function Row({ children }: { children: ReactNode }) {
  return <div className="flex flex-wrap items-center gap-3">{children}</div>;
}
