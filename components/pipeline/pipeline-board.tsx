"use client";

import { Inbox } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type DragEvent } from "react";
import type { BoardColumn, PipelineCard } from "@/lib/applications/queries";
import { transitionKind } from "@/lib/applications/status";
import { cn } from "@/lib/cn";
import { STATUS_META } from "@/lib/format";
import type { ApplicationStatus } from "@/lib/types";
import { ApplicationCard } from "./application-card";
import { StageSelect } from "./stage-select";
import { useStatusChange } from "./use-status-change";

const DRAG_TYPE = "application/x-hirewise-application";

/** Moves a card between columns (pure — used for optimistic updates and rollback). */
function moveCard(cols: BoardColumn[], id: string, to: ApplicationStatus): BoardColumn[] {
  let card: PipelineCard | undefined;
  const without = cols.map((c) => {
    const idx = c.cards.findIndex((x) => x.application_id === id);
    if (idx === -1) return c;
    card = c.cards[idx];
    return { ...c, count: Math.max(0, c.count - 1), cards: c.cards.filter((_, i) => i !== idx) };
  });
  if (!card) return cols;
  const moved = { ...card, status: to, updated_at: new Date().toISOString() };
  return without.map((c) => (c.status === to ? { ...c, count: c.count + 1, cards: [moved, ...c.cards] } : c));
}

/**
 * Kanban board. Drag a card to another column (desktop) or use the stage
 * selector on the card (touch / keyboard). Plain moves are optimistic and
 * roll back on error; reject / select / reopen ask for confirmation first.
 */
export function PipelineBoard({ columns: initial, cardLimit, tableHref }: { columns: BoardColumn[]; cardLimit: number; tableHref: string }) {
  const router = useRouter();
  const { change, dialog } = useStatusChange();
  const [columns, setColumns] = useState(initial);
  const [source, setSource] = useState(initial);
  if (initial !== source) {
    // Fresh server data (after a refresh or a filter change) replaces local state.
    setSource(initial);
    setColumns(initial);
  }
  const [dragId, setDragId] = useState<string | null>(null);
  const [overCol, setOverCol] = useState<ApplicationStatus | null>(null);
  const [busyIds, setBusyIds] = useState<Set<string>>(new Set());

  const setBusy = (id: string, on: boolean) =>
    setBusyIds((prev) => {
      const next = new Set(prev);
      if (on) next.add(id);
      else next.delete(id);
      return next;
    });

  async function move(card: PipelineCard, to: ApplicationStatus) {
    const from = card.status;
    if (from === to || busyIds.has(card.application_id)) return;
    const target = { application_id: card.application_id, candidate_name: card.candidate_name, status: from };
    setBusy(card.application_id, true);
    if (transitionKind(from, to) === "move") {
      setColumns((cols) => moveCard(cols, card.application_id, to)); // optimistic
      const ok = await change(target, to);
      if (!ok) setColumns((cols) => moveCard(cols, card.application_id, from)); // roll back
      else router.refresh();
    } else {
      const ok = await change(target, to); // confirmation dialog first
      if (ok) {
        setColumns((cols) => moveCard(cols, card.application_id, to));
        router.refresh();
      }
    }
    setBusy(card.application_id, false);
  }

  function findCard(id: string) {
    for (const c of columns) {
      const card = c.cards.find((x) => x.application_id === id);
      if (card) return card;
    }
    return null;
  }

  function onDrop(e: DragEvent, to: ApplicationStatus) {
    e.preventDefault();
    setOverCol(null);
    const id = e.dataTransfer.getData(DRAG_TYPE) || dragId;
    setDragId(null);
    const card = id ? findCard(id) : null;
    if (card) void move(card, to);
  }

  const truncated = columns.some((c) => c.count > c.cards.length);
  const dragFrom = dragId ? (findCard(dragId)?.status ?? null) : null;

  return (
    <div className="flex flex-col gap-3">
      {truncated && (
        <p className="px-1 text-xs text-fg-subtle">
          Columns show the {cardLimit} most recently updated applications.{" "}
          <Link href={tableHref} className="font-semibold text-brand-ink hover:underline">
            Use the table view
          </Link>{" "}
          to page through all of them.
        </p>
      )}
      <div
        className="-mx-4 flex snap-x snap-mandatory gap-3 overflow-x-auto px-4 pb-3 sm:-mx-6 sm:px-6 lg:mx-0 lg:snap-none lg:px-0"
        role="list"
        aria-label="Pipeline stages"
      >
        {columns.map((col) => {
          const meta = STATUS_META[col.status];
          const isOver = overCol === col.status && dragFrom !== col.status;
          return (
            <section
              key={col.status}
              role="listitem"
              aria-labelledby={`col-${col.status}`}
              onDragOver={(e) => {
                if (!dragId) return;
                e.preventDefault();
                e.dataTransfer.dropEffect = "move";
                if (overCol !== col.status) setOverCol(col.status);
              }}
              onDragLeave={(e) => {
                if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setOverCol((c) => (c === col.status ? null : c));
              }}
              onDrop={(e) => onDrop(e, col.status)}
              className={cn(
                "flex w-[82vw] max-w-[20rem] shrink-0 snap-start flex-col rounded-2xl border bg-subtle/50 transition-[border-color,background-color] sm:w-72",
                isOver ? "border-brand bg-brand-soft/50" : "border-line",
              )}
            >
              <header className="flex items-center gap-2 border-b border-line px-3 py-2.5">
                <span className="size-2.5 shrink-0 rounded-full" style={{ background: meta.color }} aria-hidden />
                <h2 id={`col-${col.status}`} className="min-w-0 flex-1 truncate text-[0.8125rem] font-semibold text-fg">
                  {meta.label}
                </h2>
                <span className="rounded-full bg-surface px-2 py-0.5 text-xs font-bold text-fg-muted tabular-nums" aria-label={`${col.count} applications`}>
                  {col.count}
                </span>
              </header>
              <ul className="flex min-h-32 flex-1 flex-col gap-2 p-2" aria-label={`${meta.label} applications`}>
                {col.cards.length === 0 ? (
                  <li className="flex flex-1 flex-col items-center justify-center gap-1 rounded-xl border border-dashed border-line-strong px-3 py-6 text-center text-xs text-fg-subtle">
                    <Inbox className="size-4" aria-hidden />
                    {isOver ? "Drop to move here" : "No applications"}
                  </li>
                ) : (
                  col.cards.map((card) => (
                    <li
                      key={card.application_id}
                      draggable={!busyIds.has(card.application_id)}
                      onDragStart={(e) => {
                        e.dataTransfer.setData(DRAG_TYPE, card.application_id);
                        e.dataTransfer.effectAllowed = "move";
                        setDragId(card.application_id);
                      }}
                      onDragEnd={() => {
                        setDragId(null);
                        setOverCol(null);
                      }}
                    >
                      <ApplicationCard
                        card={card}
                        draggable
                        dragging={dragId === card.application_id}
                        footer={
                          <StageSelect
                            value={card.status}
                            disabled={busyIds.has(card.application_id)}
                            label={`Change stage for ${card.candidate_name}`}
                            onSelect={(to) => void move(card, to)}
                          />
                        }
                      />
                    </li>
                  ))
                )}
                {col.count > col.cards.length && (
                  <li className="px-1 pt-1 text-center text-[0.6875rem] text-fg-subtle">+{col.count - col.cards.length} more in table view</li>
                )}
              </ul>
            </section>
          );
        })}
      </div>
      {dialog}
    </div>
  );
}
