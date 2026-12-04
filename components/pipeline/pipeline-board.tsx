"use client";

import { ChevronLeft, ChevronRight, Inbox } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState, type DragEvent } from "react";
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
 *
 * Layout: stages sit side by side in a fixed-height, horizontally scrolling
 * board; each column scrolls its own cards under a fixed heading. The stage
 * strip above jumps to (or accepts drops for) any column, and dragging a card
 * near the board's left/right edge scrolls it, so distant stages are reachable.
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
  const [chipOver, setChipOver] = useState<ApplicationStatus | null>(null);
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
  const { ref: boardRef, ...nav } = useBoardScroll(dragId !== null, columns.map((c) => c.status).join());

  return (
    <div data-pipeline-board className="flex flex-col gap-2 lg:min-h-0 lg:flex-1">
      <div className="flex items-center gap-2">
        <nav aria-label="Jump to stage" className="min-w-0 flex-1">
          <ul className="-mx-1 flex gap-1 overflow-x-auto px-1 py-0.5 [scrollbar-width:none]">
            {columns.map((col) => {
              const meta = STATUS_META[col.status];
              const isOver = chipOver === col.status && dragFrom !== col.status;
              return (
                <li key={col.status} className="shrink-0">
                  <button
                    type="button"
                    onClick={() => nav.reveal(col.status)}
                    onDragOver={(e) => {
                      if (!dragId) return;
                      e.preventDefault();
                      e.dataTransfer.dropEffect = "move";
                      if (chipOver !== col.status) setChipOver(col.status);
                      nav.dwell(col.status);
                    }}
                    onDragLeave={() => {
                      setChipOver((c) => (c === col.status ? null : c));
                      nav.dwell(null);
                    }}
                    onDrop={(e) => {
                      setChipOver(null);
                      nav.dwell(null);
                      onDrop(e, col.status);
                    }}
                    aria-label={`${meta.label}: ${col.count} applications. Show this stage`}
                    className={cn(
                      "inline-flex h-7 items-center gap-1.5 rounded-full border px-2.5 text-xs font-semibold whitespace-nowrap transition-colors",
                      isOver
                        ? "border-brand bg-brand-soft text-fg"
                        : nav.inView.has(col.status)
                          ? "border-line-strong bg-surface text-fg"
                          : "border-transparent text-fg-muted hover:bg-subtle hover:text-fg",
                    )}
                  >
                    <span className="size-2 shrink-0 rounded-full" style={{ background: meta.color }} aria-hidden />
                    {meta.label}
                    <span className="tabular-nums text-fg-subtle">{col.count}</span>
                  </button>
                </li>
              );
            })}
          </ul>
        </nav>
        <div className="hidden shrink-0 items-center gap-1 sm:flex">
          <button
            type="button"
            onClick={() => nav.page(-1)}
            disabled={!nav.canLeft}
            aria-label="Scroll to earlier stages"
            className="grid size-7 place-items-center rounded-lg border border-line bg-surface text-fg-muted transition-colors hover:bg-subtle hover:text-fg disabled:pointer-events-none disabled:opacity-40"
          >
            <ChevronLeft className="size-4" aria-hidden />
          </button>
          <button
            type="button"
            onClick={() => nav.page(1)}
            disabled={!nav.canRight}
            aria-label="Scroll to later stages"
            className="grid size-7 place-items-center rounded-lg border border-line bg-surface text-fg-muted transition-colors hover:bg-subtle hover:text-fg disabled:pointer-events-none disabled:opacity-40"
          >
            <ChevronRight className="size-4" aria-hidden />
          </button>
        </div>
      </div>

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
        ref={boardRef}
        onDragOver={nav.onDragOver}
        onDragLeave={nav.onDragLeave}
        onDrop={nav.stop}
        className={cn(
          // Fixed-height board: below lg it fills the screen under the sticky top bar; on lg+ the page itself is sized to the viewport.
          "-mx-4 flex h-[calc(100dvh-7.5rem)] max-h-[48rem] min-h-[24rem] gap-2.5 overflow-x-auto overscroll-x-contain px-4 pb-2.5 sm:-mx-6 sm:px-6",
          "max-sm:snap-x max-sm:snap-mandatory max-sm:scroll-px-4 lg:mx-0 lg:h-auto lg:max-h-none lg:min-h-0 lg:flex-1 lg:px-0.5",
          "[scrollbar-color:var(--color-line-strong)_transparent] [scrollbar-width:thin]",
        )}
        role="list"
        aria-label="Pipeline stages"
      >
        {columns.map((col) => {
          const meta = STATUS_META[col.status];
          const isOver = overCol === col.status && dragFrom !== col.status;
          return (
            <section
              key={col.status}
              data-stage={col.status}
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
                "flex min-h-0 w-[80vw] max-w-[17rem] shrink-0 snap-start flex-col rounded-2xl border bg-subtle/50 transition-[border-color,background-color] sm:w-64",
                isOver ? "border-brand bg-brand-soft/50" : "border-line",
              )}
            >
              <header className="flex shrink-0 items-center gap-2 border-b border-line px-3 py-2">
                <span className="size-2.5 shrink-0 rounded-full" style={{ background: meta.color }} aria-hidden />
                <h2 id={`col-${col.status}`} className="min-w-0 flex-1 truncate text-[0.8125rem] font-semibold text-fg">
                  {meta.label}
                </h2>
                <span className="rounded-full bg-surface px-2 py-0.5 text-xs font-bold text-fg-muted tabular-nums" aria-label={`${col.count} applications`}>
                  {col.count}
                </span>
              </header>
              <ul
                className="flex min-h-0 flex-1 flex-col gap-1.5 overflow-y-auto overscroll-y-contain p-1.5 [scrollbar-color:var(--color-line-strong)_transparent] [scrollbar-width:thin]"
                aria-label={`${meta.label} applications`}
                tabIndex={col.cards.length > 0 ? 0 : undefined}
              >
                {col.cards.length === 0 ? (
                  <li className="flex flex-1 flex-col items-center justify-center gap-1 rounded-xl border border-dashed border-line-strong px-3 py-6 text-center text-xs text-fg-subtle">
                    <Inbox className="size-4" aria-hidden />
                    {isOver ? "Drop to move here" : "No applications"}
                  </li>
                ) : (
                  col.cards.map((card) => (
                    <li
                      key={card.application_id}
                      className="shrink-0"
                      draggable={!busyIds.has(card.application_id)}
                      onDragStart={(e) => {
                        e.dataTransfer.setData(DRAG_TYPE, card.application_id);
                        e.dataTransfer.effectAllowed = "move";
                        setDragId(card.application_id);
                      }}
                      onDragEnd={() => {
                        setDragId(null);
                        setOverCol(null);
                        setChipOver(null);
                        nav.stop();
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
                  <li className="shrink-0 px-1 py-1 text-center text-[0.6875rem] text-fg-subtle">
                    +{col.count - col.cards.length} more in table view
                  </li>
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

const EDGE = 72; // px from the board's left/right edge where a dragged card starts scrolling it
const MAX_SPEED = 18; // px per frame at the very edge
const STALE_MS = 600; // browsers repeat dragover while a drag is held; if they stop (pointer left the window), stop scrolling

/**
 * Horizontal navigation for the board: which columns are in view, page
 * left/right, jump to a stage, Shift + wheel, and edge auto-scroll while a
 * card is being dragged (HTML drag-and-drop does not scroll containers itself).
 */
function useBoardScroll(dragging: boolean, stagesKey: string) {
  const ref = useRef<HTMLDivElement | null>(null);
  const [inView, setInView] = useState<Set<string>>(new Set());
  const [canLeft, setCanLeft] = useState(false);
  const [canRight, setCanRight] = useState(false);
  const speed = useRef(0);
  const frame = useRef(0);
  const lastOver = useRef(0);
  const dwellTimer = useRef<number | undefined>(undefined);
  const dwellStage = useRef<string | null>(null);

  const smooth = () => (window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth");

  const updateEnds = useCallback(() => {
    const el = ref.current;
    if (!el) return;
    setCanLeft(el.scrollLeft > 2);
    setCanRight(el.scrollLeft + el.clientWidth < el.scrollWidth - 2);
  }, []);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    updateEnds();
    const io = new IntersectionObserver(
      (entries) =>
        setInView((prev) => {
          const next = new Set(prev);
          for (const e of entries) {
            const stage = (e.target as HTMLElement).dataset.stage!;
            if (e.intersectionRatio >= 0.6) next.add(stage);
            else next.delete(stage);
          }
          return next;
        }),
      { root: el, threshold: [0, 0.6, 1] },
    );
    el.querySelectorAll<HTMLElement>("[data-stage]").forEach((c) => io.observe(c));
    const ro = new ResizeObserver(updateEnds);
    ro.observe(el);
    // Shift + mouse wheel scrolls the board sideways (trackpads already send horizontal deltas).
    const onWheel = (e: WheelEvent) => {
      if (!e.shiftKey || e.deltaX !== 0 || e.deltaY === 0) return;
      e.preventDefault();
      el.scrollLeft += e.deltaY;
    };
    el.addEventListener("scroll", updateEnds, { passive: true });
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => {
      io.disconnect();
      ro.disconnect();
      el.removeEventListener("scroll", updateEnds);
      el.removeEventListener("wheel", onWheel);
    };
  }, [updateEnds, stagesKey]);

  const stop = useCallback(() => {
    speed.current = 0;
    cancelAnimationFrame(frame.current);
    frame.current = 0;
    window.clearTimeout(dwellTimer.current);
    dwellStage.current = null;
  }, []);

  useEffect(() => {
    if (!dragging) stop();
    return stop;
  }, [dragging, stop]);

  const startLoop = useCallback(() => {
    if (frame.current) return;
    const loop = () => {
      const el = ref.current;
      if (!el || speed.current === 0 || performance.now() - lastOver.current > STALE_MS) {
        speed.current = 0;
        frame.current = 0;
        return;
      }
      el.scrollLeft += speed.current;
      frame.current = requestAnimationFrame(loop);
    };
    frame.current = requestAnimationFrame(loop);
  }, []);

  const reveal = useCallback((stage: string) => {
    const el = ref.current;
    const col = el?.querySelector<HTMLElement>(`[data-stage="${stage}"]`);
    if (!el || !col) return;
    const left = col.offsetLeft - el.offsetLeft - (el.clientWidth - col.offsetWidth) / 2;
    el.scrollTo({ left, behavior: smooth() });
  }, []);

  const page = useCallback((dir: 1 | -1) => {
    const el = ref.current;
    if (el) el.scrollBy({ left: dir * el.clientWidth * 0.8, behavior: smooth() });
  }, []);

  /** Hovering a dragged card over a stage chip for a moment scrolls that column into view. */
  const dwell = useCallback(
    (stage: string | null) => {
      if (stage === dwellStage.current) return;
      window.clearTimeout(dwellTimer.current);
      dwellStage.current = stage;
      if (stage) dwellTimer.current = window.setTimeout(() => reveal(stage), 450);
    },
    [reveal],
  );

  const onDragOver = useCallback(
    (e: DragEvent<HTMLDivElement>) => {
      const el = ref.current;
      if (!dragging || !el) return;
      lastOver.current = performance.now();
      const r = el.getBoundingClientRect();
      const fromLeft = e.clientX - r.left;
      const fromRight = r.right - e.clientX;
      const ramp = (d: number) => Math.ceil(MAX_SPEED * (1 - Math.max(0, d) / EDGE));
      speed.current = fromLeft < EDGE ? -ramp(fromLeft) : fromRight < EDGE ? ramp(fromRight) : 0;
      if (speed.current !== 0) startLoop();
    },
    [dragging, startLoop],
  );

  const onDragLeave = useCallback((e: DragEvent<HTMLDivElement>) => {
    if (!e.currentTarget.contains(e.relatedTarget as Node | null)) speed.current = 0;
  }, []);

  return { ref, inView, canLeft, canRight, reveal, stop, page, dwell, onDragOver, onDragLeave };
}
