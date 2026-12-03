"use client";

import { Eye, Inbox, Mail, Phone, SearchX } from "lucide-react";
import { useState, type ReactNode } from "react";
import { ListToolbar, SearchParamInput, SelectParam } from "@/components/filters/list-controls";
import { Avatar } from "@/components/ui/avatar";
import { ScoreBadge, StatusBadge } from "@/components/ui/badge";
import { ButtonLink } from "@/components/ui/button";
import { Card, CardHeader } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { Modal } from "@/components/ui/modal";
import { Pagination } from "@/components/ui/pagination";
import { Table, TBody, TD, TH, THead, TR } from "@/components/ui/table";
import { formatDateUTC, STATUS_META } from "@/lib/format";
import { APPLICATION_SORT_OPTIONS, APPLICATION_STATUS_ORDER } from "@/lib/labels";
import type { Paginated, RecentApplication } from "@/lib/types";

interface RecentApplicationsProps {
  data: Paginated<RecentApplication>;
  /** Active URL params (filters/sort), preserved by pagination links. */
  query: Record<string, string>;
  /** True when any filter or search is active. */
  filtered: boolean;
}

export function RecentApplications({ data, query, filtered }: RecentApplicationsProps) {
  const [viewing, setViewing] = useState<RecentApplication | null>(null);

  return (
    <Card as="section" aria-labelledby="applications-title" className="overflow-hidden">
      <CardHeader
        title={<span id="applications-title">Recent applications</span>}
        description="Search, filter and sort every application"
        className="pb-4"
      />
      <ListToolbar clearKeys={["q", "status", "sort"]}>
        <SearchParamInput label="Search applications" placeholder="Search candidate, email or job…" />
        <div className="grid grid-cols-2 gap-2 sm:flex">
          <SelectParam
            name="status"
            label="Filter by status"
            options={[{ value: "all", label: "All statuses" }, ...APPLICATION_STATUS_ORDER.map((s) => ({ value: s, label: STATUS_META[s].label }))]}
          />
          <SelectParam
            name="sort"
            label="Sort applications"
            defaultValue="newest"
            options={APPLICATION_SORT_OPTIONS.map((o) => ({ value: o.value, label: o.label }))}
          />
        </div>
      </ListToolbar>

      {data.rows.length === 0 ? (
        <div className="border-t border-line">
          {filtered ? (
            <EmptyState icon={<SearchX />} title="No matching applications" description="Try a different search term or status." />
          ) : (
            <EmptyState
              icon={<Inbox />}
              title="No applications yet"
              description="Applications submitted through the candidate portal appear here."
              action={
                <ButtonLink href="/portal/jobs" variant="secondary" size="sm">
                  Open candidate portal
                </ButtonLink>
              }
            />
          )}
        </div>
      ) : (
        <Table caption="Recent applications">
          <THead>
            <tr>
              <TH>Candidate</TH>
              <TH>Applied job</TH>
              <TH>Applied</TH>
              <TH>Status</TH>
              <TH className="text-right">AI match</TH>
              <TH className="text-right">
                <span className="sr-only">Actions</span>
              </TH>
            </tr>
          </THead>
          <TBody>
            {data.rows.map((a) => (
              <TR key={a.application_id}>
                <TD className="min-w-[13rem]">
                  <div className="flex items-center gap-3">
                    <Avatar name={a.full_name} size="sm" />
                    <div className="min-w-0">
                      <p className="truncate font-semibold text-fg">{a.full_name}</p>
                      <p className="truncate text-xs text-fg-subtle">{a.email}</p>
                    </div>
                  </div>
                </TD>
                <TD className="min-w-[11rem]">
                  <p className="text-fg">{a.job_title}</p>
                  <p className="text-xs text-fg-subtle">{a.department}</p>
                </TD>
                <TD className="whitespace-nowrap">{formatDateUTC(a.applied_at)}</TD>
                <TD>
                  <StatusBadge status={a.status} />
                </TD>
                <TD className="text-right">
                  {a.ai_overall_score === null ? (
                    <span className="text-xs text-fg-subtle">Not scored</span>
                  ) : (
                    <span className="font-semibold text-fg tabular-nums">{Math.round(a.ai_overall_score)}%</span>
                  )}
                </TD>
                <TD className="text-right">
                  <button
                    type="button"
                    onClick={() => setViewing(a)}
                    className="inline-flex h-8 items-center gap-1.5 rounded-md px-2.5 text-[0.8125rem] font-semibold text-fg-muted transition-colors hover:bg-subtle hover:text-fg"
                  >
                    <Eye className="size-4" aria-hidden /> View
                  </button>
                </TD>
              </TR>
            ))}
          </TBody>
        </Table>
      )}

      <Pagination page={data.page} pageSize={data.pageSize} total={data.total} pathname="/hr/dashboard" params={query} noun="applications" />

      {viewing && <CandidateQuickView application={viewing} onClose={() => setViewing(null)} />}
    </Card>
  );
}

/** Read-only summary with links to the full application and profile. */
function CandidateQuickView({ application: a, onClose }: { application: RecentApplication; onClose: () => void }) {
  return (
    <Modal open onClose={onClose} title="Candidate" description="Read-only summary of this application.">
      <div className="flex flex-col gap-5">
        <div className="flex items-center gap-4">
          <Avatar name={a.full_name} size="lg" />
          <div className="min-w-0 flex-1">
            <p className="truncate text-lg font-bold text-fg">{a.full_name}</p>
            <p className="font-mono text-xs tracking-wide text-fg-subtle">{a.candidate_code}</p>
          </div>
          <ScoreBadge score={a.ai_overall_score} threshold={a.min_passing_score} />
        </div>

        <dl className="grid gap-3 rounded-xl border border-line p-4 text-sm sm:grid-cols-2">
          <Item label="Email">
            <a href={`mailto:${a.email}`} className="inline-flex items-center gap-1.5 text-brand-ink hover:underline">
              <Mail className="size-3.5" aria-hidden /> {a.email}
            </a>
          </Item>
          <Item label="Phone">
            <span className="inline-flex items-center gap-1.5">
              <Phone className="size-3.5 text-fg-subtle" aria-hidden /> {a.phone}
            </span>
          </Item>
          <Item label="Applied for">
            {a.job_title}
            <span className="block text-xs text-fg-subtle">{a.department}</span>
          </Item>
          <Item label="Applied on">{formatDateUTC(a.applied_at)}</Item>
          <Item label="Status">
            <StatusBadge status={a.status} />
          </Item>
          <Item label="AI match score">
            {a.ai_overall_score === null ? <span className="text-fg-subtle">Not scored yet</span> : `${Math.round(a.ai_overall_score)}% (pass ≥ ${a.min_passing_score}%)`}
          </Item>
        </dl>
        <div className="flex flex-wrap justify-end gap-2">
          <ButtonLink href={`/hr/candidates/${a.candidate_id}`} variant="secondary" size="sm">
            Candidate profile
          </ButtonLink>
          <ButtonLink href={`/hr/applications/${a.application_id}`} size="sm">
            Open application
          </ButtonLink>
        </div>
      </div>
    </Modal>
  );
}

function Item({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div>
      <dt className="mb-0.5 text-xs font-semibold text-fg-subtle">{label}</dt>
      <dd className="text-fg">{children}</dd>
    </div>
  );
}
