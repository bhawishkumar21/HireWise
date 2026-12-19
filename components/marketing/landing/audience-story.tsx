"use client";

import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { Bell, Check, Sparkles } from "lucide-react";
import { useId, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { LogoMark } from "@/components/brand/logo";
import { cn } from "@/lib/cn";

/*
 * "Built for everyone in the hiring room" — five stories told one at a time.
 *
 * Desktop (≥1024px, motion allowed) — a pinned storytelling sequence
 * (gsap-web: pin + scrubbed timeline + snap to labels):
 *   - As the stage arrives, the first heading rises in and the HR card drops
 *     in from above and settles.
 *   - While pinned, scrolling steps through five labelled states. On each
 *     step the outgoing heading slides up out of its mask and the outgoing
 *     card lifts away; the next heading rises in and the next card comes up
 *     from below. Timings and eases vary slightly per step.
 *   - Step 4 turns the "loop" orbit; step 5 settles with a small overshoot and
 *     its record rows land one by one.
 *   - A directional snap settles on whole steps; the pin lasts ~2.6 viewport heights and
 *     releases after step 5. The step rail is real navigation: each step is a
 *     button that scrolls to that state (and shows which step is active).
 *
 * Below 1024px, or with reduced motion — no pinning. The five stories are a
 * normal vertical list; on mobile each heading + card pair enters together
 * (the first card from above, the rest from below). Reduced motion: static.
 *
 * transform/opacity only (60fps-animation); everything is reverted on unmount
 * by gsap.matchMedia().
 */

interface Story {
  heading: string;
  tag: string;
  body: string;
  points: string[];
  visual: ReactNode;
}

const WEEK = [12, 18, 9, 31, 22, 16, 26];
const ROWS = [
  { n: "Amina Rahman", r: "Frontend engineer", s: "Interview", tone: "var(--brand)", m: "Strong match" },
  { n: "Bilal Khan", r: "Backend engineer", s: "Shortlisted", tone: "var(--ai)", m: "Potential match" },
  { n: "Sofia Mendes", r: "Product designer", s: "Screening", tone: "var(--pink)", m: "Low match" },
];
const ORBIT = [
  { i: "HR", a: 0, r: 1, c: "var(--brand)" },
  { i: "IN", a: 120, r: 1, c: "var(--pink)" },
  { i: "CA", a: 240, r: 1, c: "var(--ai)" },
  { i: "AR", a: 60, r: 0.6, c: "var(--tone-4)" },
  { i: "BK", a: 180, r: 0.6, c: "var(--ai)" },
  { i: "SM", a: 300, r: 0.6, c: "var(--pink)" },
];

const STORIES: Story[] = [
  {
    heading: "For HR",
    tag: "HR workspace",
    body: "Publish jobs, read every applicant with an AI summary, and move people through the pipeline.",
    points: ["Publish and close jobs", "AI resume summaries", "Every stage move recorded"],
    visual: <HrVisual />,
  },
  {
    heading: "For Interviewer",
    tag: "Interviewer workspace",
    body: "See only the interviews assigned to you, open the candidate's profile and leave structured feedback.",
    points: ["Only your assigned interviews", "Profile and CV in one place", "Ratings and a recommendation"],
    visual: <InterviewerVisual />,
  },
  {
    heading: "For Candidate",
    tag: "Careers portal",
    body: "Build a profile from a resume, apply in a few clicks and follow every application to its decision.",
    points: ["Profile filled from your resume", "Apply in a few clicks", "Follow every status"],
    visual: <CandidateVisual />,
  },
  {
    heading: "Everything in the Loop",
    tag: "Shared workflow",
    body: "HR, interviewers and candidates each see their part, and every change is on the record.",
    points: ["Role-based workspaces", "Emails when interviews and decisions change", "An activity log HR can review"],
    visual: <LoopVisual />,
  },
  {
    heading: "Every Applicant on One Record",
    tag: "Candidate record",
    body: "Contact details, the parsed resume, AI match evidence, interview feedback and the decision, in one place.",
    points: ["Contact and parsed resume", "AI match evidence", "Feedback and the decision"],
    visual: <RecordVisual />,
  },
];
const N = STORIES.length;

export function AudienceStory() {
  const rootRef = useRef<HTMLDivElement>(null);
  const pinRef = useRef<HTMLDivElement>(null);
  const goRef = useRef<((i: number) => void) | null>(null);
  const [active, setActive] = useState(0);

  useLayoutEffect(() => {
    const root = rootRef.current;
    const pin = pinRef.current;
    if (!root || !pin) return;
    gsap.registerPlugin(ScrollTrigger);
    const mm = gsap.matchMedia();

    /* ---------- Desktop: pinned five-step sequence ----------
     * Deterministic by construction: every element's state is a pure function
     * of scroll position. Two scrubbed timelines cover two ranges that never
     * overlap (the arrival, then the pinned steps), every tween is a fromTo
     * with explicit start values, and nothing plays on its own — so forward,
     * reverse, fast, slow, re-entering and reloading mid-section all land on
     * the same state for the same scroll position.
     *
     * Headings never overlap: the outgoing heading finishes leaving (and is
     * hidden) at the exact moment the incoming one starts rising.
     *
     * Note: no invalidateOnRefresh. Re-recording start values on refresh made
     * GSAP re-read the headings' computed transforms, turning their 110%
     * yPercent offset into an extra pixel `y` — every heading then sat 110%
     * too low, showed up one step late and stacked on the previous ones. The
     * same re-read happens when an effect re-runs (React dev double-invoke,
     * Fast Refresh) over an element still holding a translate(…,110%) from the
     * previous run — so every heading start state also pins `y: 0` explicitly.
     */
    mm.add("(min-width: 1024px) and (prefers-reduced-motion: no-preference)", () => {
      const q = gsap.utils.selector(pin);
      const cards = q<HTMLElement>("[data-st-card]");
      const heads = q<HTMLElement>("[data-st-head]");
      const bodies = q<HTMLElement>("[data-st-body]");
      const nums = q<HTMLElement>("[data-st-num]");
      const fill = q<HTMLElement>("[data-st-fill]")[0];
      const orbit = cards[3]!.querySelector<HTMLElement>("[data-orbit]");
      const loopPaths = cards[3]!.querySelectorAll<SVGPathElement>("[data-loop-path]");
      const rows = cards[4]!.querySelectorAll<HTMLElement>("[data-record-row]");

      // The pinned timeline owns the five headings / cards / texts; the
      // arrival owns *wrappers* (heading 1's inner span, the text grids, the
      // card stage). No element is animated by both, so they can never fight.
      const headIn = heads[0]!.querySelector<HTMLElement>("[data-st-hin]")!;
      const arriveText = q<HTMLElement>("[data-st-textgrid]");
      const stage = q<HTMLElement>("[data-st-stage]")[0]!;

      // Step-1 state for the pinned timeline: step 1 shown, the rest waiting.
      gsap.set(cards, { autoAlpha: 0, y: 150, scale: 0.94, rotateX: 0, transformPerspective: 1200 });
      gsap.set(cards[0]!, { autoAlpha: 1, y: 0, scale: 1 });
      gsap.set(heads, { autoAlpha: 0, x: 0, y: 0, yPercent: 110 });
      gsap.set(heads[0]!, { autoAlpha: 1, y: 0, yPercent: 0 });
      gsap.set(headIn, { x: 0, y: 0, yPercent: 0 });
      gsap.set([...bodies, ...nums], { autoAlpha: 0, y: 16 });
      gsap.set([bodies[0]!, nums[0]!], { autoAlpha: 1, y: 0 });
      if (orbit) gsap.set(orbit, { "--spin": "-60deg" });
      gsap.set(loopPaths, { strokeDashoffset: 1 });
      gsap.set(rows, { autoAlpha: 0, x: 28 });

      /* Range 1 — arrival (scrubbed; ends exactly where the pin begins):
         "For HR" rises out of its mask and the HR card drops in from above. */
      const arrive = gsap.timeline({
        scrollTrigger: { trigger: pin, start: "top 80%", end: "top top", scrub: 0.6, refreshPriority: 1 },
      });
      arrive
        .fromTo(stage, { autoAlpha: 0, y: -150, scale: 0.95 }, { autoAlpha: 1, y: 0, scale: 1, duration: 0.85, ease: "power4.out" }, 0)
        .fromTo(headIn, { y: 0, yPercent: 110 }, { yPercent: 0, duration: 0.55, ease: "expo.out" }, 0.15)
        .fromTo(arriveText, { autoAlpha: 0, y: 16 }, { autoAlpha: 1, y: 0, duration: 0.45, ease: "power3.out", stagger: 0.05 }, 0.3);

      /* Range 2 — the pinned steps 2–5 (scrubbed). */
      const DUR = [1, 1.12, 0.94, 1.2]; // slight variation, no mechanical repeat
      const EASE_IN = ["power3.out", "expo.out", "power2.out", "back.out(1.35)"];
      const tl = gsap.timeline({ defaults: { immediateRender: false, ease: "power2.inOut" } });
      tl.addLabel("s0", 0);
      for (let i = 1; i < N; i++) {
        const d = DUR[i - 1]!;
        const at = tl.duration() + 0.25; // a short hold on each state
        const swap = at + d * 0.45; // outgoing text is gone exactly here; incoming starts here
        // out: previous card, heading, counter + body
        tl.fromTo(cards[i - 1]!, { autoAlpha: 1, y: 0, scale: 1, rotateX: 0 }, { autoAlpha: 0, y: -90, scale: 0.92, rotateX: 8, duration: d * 0.6, ease: "power2.in" }, at)
          .fromTo(heads[i - 1]!, { autoAlpha: 1, y: 0, yPercent: 0 }, { autoAlpha: 0, yPercent: -110, duration: d * 0.45, ease: "power2.in" }, at)
          .fromTo([nums[i - 1]!, bodies[i - 1]!], { autoAlpha: 1, y: 0 }, { autoAlpha: 0, y: -12, duration: d * 0.45, ease: "power1.in" }, at)
          // in: next card (from below), heading, counter + body
          .fromTo(cards[i]!, { autoAlpha: 0, y: 170, scale: 0.94, rotateX: -6 }, { autoAlpha: 1, y: 0, scale: 1, rotateX: 0, duration: d, ease: EASE_IN[i - 1] }, at + d * 0.3)
          .fromTo(heads[i]!, { autoAlpha: 1, y: 0, yPercent: 110 }, { autoAlpha: 1, yPercent: 0, duration: d * 0.6, ease: "expo.out" }, swap)
          .fromTo([nums[i]!, bodies[i]!], { autoAlpha: 0, y: 16 }, { autoAlpha: 1, y: 0, duration: d * 0.5, ease: "power3.out", stagger: 0.05 }, swap);
        if (i === 3) {
          if (orbit) tl.fromTo(orbit, { "--spin": "-60deg" }, { "--spin": "0deg", duration: d * 1.1, ease: "power3.out" }, at + d * 0.3);
          tl.fromTo(loopPaths, { strokeDashoffset: 1 }, { strokeDashoffset: 0, duration: d * 0.9, stagger: 0.1, ease: "power2.out" }, at + d * 0.55);
        }
        if (i === 4) {
          tl.fromTo(rows, { autoAlpha: 0, x: 28 }, { autoAlpha: 1, x: 0, duration: 0.5, stagger: 0.12, ease: "power3.out" }, at + d * 0.75);
        }
        tl.addLabel(`s${i}`, Math.max(tl.duration(), at + d));
      }
      tl.to({}, { duration: 0.3 }); // hold the final state briefly before the pin releases

      // The rail follows the timeline itself (which lags the scrollbar by the
      // scrub smoothing), so the rail and the stage never disagree. A step
      // counts as active from the moment its heading starts rising.
      const labelTimes = Array.from({ length: N }, (_, i) => tl.labels[`s${i}`] ?? 0);
      const swapTimes = labelTimes.map((lt, i) => (i === 0 ? 0 : labelTimes[i - 1]! + 0.25 + DUR[i - 1]! * 0.45));
      let shown = -1;
      const sync = () => {
        const t = tl.time();
        let idx = 0;
        swapTimes.forEach((st, i) => {
          if (t >= st) idx = i;
        });
        if (idx !== shown) {
          shown = idx;
          setActive(idx);
        }
      };
      tl.eventCallback("onUpdate", sync);
      sync();

      let navigating = false;
      let navTimer = 0;
      const st = ScrollTrigger.create({
        trigger: pin,
        start: "top top",
        end: () => `+=${Math.round(window.innerHeight * 2.6)}`,
        pin: true,
        anticipatePin: 1,
        // Triggers further down the page were created first; refreshing this pin
        // first lets them account for the scroll distance it adds.
        refreshPriority: 1,
        scrub: 0.8,
        animation: tl,
        snap: {
          // Directional snap to the five states, from where the reader actually
          // is (`value` is a velocity projection that can be steps away). A
          // position already on a state stays; rail navigation is not second-guessed.
          snapTo: (value: number, self?: ScrollTrigger) => {
            const at = self?.progress ?? value;
            if (navigating) return at;
            const marks = labelTimes.map((t) => t / tl.duration());
            const near = marks.find((m) => Math.abs(m - at) < 0.02);
            if (near !== undefined) return near;
            return (self?.direction ?? 1) > 0 ? (marks.find((m) => m > at) ?? 1) : ([...marks].reverse().find((m) => m < at) ?? 0);
          },
          duration: { min: 0.2, max: 0.55 },
          delay: 0.08,
          ease: "power1.inOut",
        },
        onUpdate: (self) => {
          if (fill) fill.style.transform = `scaleY(${self.progress})`;
        },
      });

      goRef.current = (i: number) => {
        navigating = true;
        window.clearTimeout(navTimer);
        const done = () => {
          window.clearTimeout(navTimer);
          navTimer = window.setTimeout(() => (navigating = false), 150);
        };
        window.addEventListener("scrollend", done, { once: true });
        navTimer = window.setTimeout(() => {
          window.removeEventListener("scrollend", done);
          navigating = false;
        }, 2500); // fallback where scrollend is unsupported
        window.scrollTo({ top: Math.round(st.labelToScroll(`s${i}`)), behavior: "smooth" });
      };

      return () => {
        window.clearTimeout(navTimer);
        goRef.current = null;
        setActive(0);
      };
    });

    /* ---------- Mobile / tablet: simple sequential reveals ---------- */
    mm.add("(max-width: 1023.98px) and (prefers-reduced-motion: no-preference)", () => {
      const items = gsap.utils.toArray<HTMLElement>("[data-st-item]", root);
      items.forEach((item, i) => {
        const head = item.querySelector("[data-st-mhead]");
        const card = item.querySelector("[data-st-mcard]");
        gsap.set(head, { y: 0, yPercent: 110 });
        gsap.set(card, { autoAlpha: 0, y: i === 0 ? -60 : 70, scale: 0.97 });
        gsap
          .timeline({ scrollTrigger: { trigger: item, start: "top 82%", once: true } })
          .to(head, { yPercent: 0, duration: 0.8, ease: "expo.out" })
          .to(card, { autoAlpha: 1, y: 0, scale: 1, duration: 0.9 + (i % 2) * 0.12, ease: "power3.out", clearProps: "transform" }, 0.08);
      });
    });

    return () => mm.revert();
  }, []);

  return (
    <div ref={rootRef}>
      {/* ---------- Desktop pinned stage ---------- */}
      <div ref={pinRef} className="hidden h-[100svh] min-h-[40rem] items-center lg:motion-safe:flex">
        <div className="mx-auto grid w-full max-w-7xl grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)] items-center gap-16 px-8 pt-16">
          <div className="flex min-w-0 gap-8">
            {/* step rail: navigation + progress */}
            <nav aria-label="Who HireWise is for" className="relative shrink-0 py-1">
              <span className="absolute top-3 bottom-3 left-[0.6875rem] w-px bg-line" aria-hidden />
              <span data-st-fill className="absolute top-3 bottom-3 left-[0.6875rem] w-px origin-top scale-y-0 bg-[linear-gradient(180deg,var(--brand),var(--ai),var(--pink))]" aria-hidden />
              <ol className="relative flex flex-col gap-5">
                {STORIES.map((s, i) => (
                  <li key={s.heading}>
                    <button
                      type="button"
                      onClick={() => goRef.current?.(i)}
                      aria-current={active === i ? "step" : undefined}
                      aria-label={`${i + 1}. ${s.heading}`}
                      className="group flex cursor-pointer items-center gap-3"
                    >
                      <span
                        className={cn(
                          "inline-flex size-6 items-center justify-center rounded-full border text-[0.625rem] font-bold tabular-nums transition-[background-color,border-color,color,box-shadow] duration-300",
                          active === i
                            ? "border-transparent bg-[linear-gradient(140deg,var(--brand),var(--ai))] text-white shadow-[var(--glow-brand)]"
                            : i < active
                              ? "border-brand/40 bg-surface text-brand-ink"
                              : "border-line-strong bg-surface text-fg-subtle group-hover:border-brand/50",
                        )}
                      >
                        {i + 1}
                      </span>
                    </button>
                  </li>
                ))}
              </ol>
            </nav>

            <div className="min-w-0 flex-1">
              {/* Each layer stacks the five versions in one grid cell, so its height
                  is always the tallest version: long headings wrap, never clip or
                  collide with the text below, and nothing shifts between steps. */}
              <div data-st-textgrid className="grid">
                {STORIES.map((s, i) => (
                  <p key={s.heading} data-st-num className={cn("[grid-area:1/1] font-mono text-xs font-semibold tracking-[0.18em] text-fg-subtle uppercase", i > 0 && "invisible opacity-0")}>
                    {String(i + 1).padStart(2, "0")} / {String(N).padStart(2, "0")} · {s.tag}
                  </p>
                ))}
              </div>
              <div className="hw-display mt-4 grid text-[clamp(2.4rem,1.2rem+2.2vw,3.6rem)] leading-[0.98]">
                {STORIES.map((s, i) => (
                  <div key={s.heading} className="self-start overflow-clip [grid-area:1/1] [overflow-clip-margin:0.12em]">
                    <h3 data-st-head className={cn("pb-[0.08em] text-balance text-fg", i > 0 && "invisible opacity-0")}>
                      <span data-st-hin className="block">
                        {s.heading}
                      </span>
                    </h3>
                  </div>
                ))}
              </div>
              <div data-st-textgrid className="mt-6 grid max-w-md">
                {STORIES.map((s, i) => (
                  <p key={s.heading} data-st-body className={cn("hw-lead [grid-area:1/1] text-fg-muted", i > 0 && "invisible opacity-0")}>
                    {s.body}
                  </p>
                ))}
              </div>
            </div>
          </div>

          <div data-st-stage className="relative h-[min(33rem,68svh)]">
            {STORIES.map((s, i) => (
              <div key={s.heading} data-st-card className={cn("absolute inset-0 will-change-transform", i > 0 && "invisible opacity-0")}>
                <StoryCard story={s} />
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* ---------- Mobile / tablet / reduced motion: the same five, in order ---------- */}
      <ol className="mx-auto flex max-w-3xl flex-col gap-14 px-4 sm:px-6 lg:motion-safe:hidden">
        {STORIES.map((s, i) => (
          <li key={s.heading} data-st-item className="flex flex-col gap-5">
            <div>
              <p className="font-mono text-xs font-semibold tracking-[0.18em] text-fg-subtle uppercase">
                {String(i + 1).padStart(2, "0")} / {String(N).padStart(2, "0")} · {s.tag}
              </p>
              <div className="mt-2 overflow-clip [overflow-clip-margin:0.12em]">
                <h3 data-st-mhead className="hw-display pb-[0.06em] text-[clamp(2rem,1.4rem+3vw,3rem)] leading-[1] text-fg">
                  {s.heading}
                </h3>
              </div>
              <p className="mt-3 max-w-xl text-[0.9375rem] leading-relaxed text-fg-muted">{s.body}</p>
            </div>
            <div data-st-mcard className="h-[26rem] sm:h-[28rem]">
              <StoryCard story={s} />
            </div>
          </li>
        ))}
      </ol>
    </div>
  );
}

/* ============================================================== Card */

function StoryCard({ story }: { story: Story }) {
  return (
    <article className="hw-story-card group relative flex h-full flex-col overflow-hidden rounded-[2rem] border border-line bg-surface">
      <span className="absolute inset-x-0 top-0 z-10 h-[3px] bg-[linear-gradient(90deg,var(--brand),var(--ai),var(--pink))]" aria-hidden />
      <div className="hw-story-visual relative flex min-h-0 flex-1 items-center justify-center overflow-hidden px-6 pt-8 pb-4" aria-hidden>
        {story.visual}
      </div>
      <ul className="grid gap-px border-t border-line bg-line sm:grid-cols-3" aria-label={`${story.heading}: what's included`}>
        {story.points.map((p) => (
          <li key={p} className="flex items-start gap-2 bg-surface px-4 py-3.5 text-[0.8125rem] leading-snug font-medium text-fg">
            <span className="mt-px inline-flex size-4 shrink-0 items-center justify-center rounded-full bg-brand-soft text-brand-ink">
              <Check className="size-2.5" strokeWidth={3.5} aria-hidden />
            </span>
            {p}
          </li>
        ))}
      </ul>
    </article>
  );
}

/* ============================================================== Visuals (sample data, decorative) */

function Panel({ className = "", children }: { className?: string; children: ReactNode }) {
  return <div className={`rounded-2xl border border-line bg-surface shadow-[var(--shadow-md)] transition-transform duration-500 ease-[var(--ease-out)] group-hover:-translate-y-1 ${className}`}>{children}</div>;
}

function HrVisual() {
  const max = Math.max(...WEEK);
  return (
    <Panel className="w-full max-w-[22rem] p-5">
      <p className="flex items-center justify-between text-xs font-semibold text-fg-muted">
        Applications <span className="text-fg-subtle">This week</span>
      </p>
      <p className="mt-1 font-display text-3xl font-bold tracking-[-0.04em] text-fg tabular-nums">134</p>
      <div className="mt-4 flex h-28 items-end gap-2">
        {WEEK.map((v, i) => (
          <span key={i} className="relative flex-1">
            {i === 3 && <span className="absolute -top-7 left-1/2 -translate-x-1/2 rounded-md bg-fg px-1.5 py-0.5 text-[0.6875rem] font-bold text-canvas">{v}</span>}
            <span
              className="block w-full rounded-lg"
              style={{ height: `${(v / max) * 104}px`, background: i === 3 ? "linear-gradient(180deg, var(--pink), var(--brand))" : "color-mix(in srgb, var(--brand) 24%, var(--subtle))" }}
            />
          </span>
        ))}
      </div>
      <div className="mt-2 flex justify-between text-[0.625rem] font-semibold text-fg-subtle">
        {["M", "T", "W", "T", "F", "S", "S"].map((d, i) => (
          <span key={i} className="flex-1 text-center">
            {d}
          </span>
        ))}
      </div>
    </Panel>
  );
}

function InterviewerVisual() {
  return (
    <div className="relative w-full max-w-[22rem]">
      <Panel className="p-5">
        <p className="text-xs font-semibold text-fg-muted">My interviews · Today</p>
        {[
          { t: "11:00", n: "Daniyal Qureshi", r: "HR round" },
          { t: "14:30", n: "Amina Rahman", r: "Technical round" },
        ].map((x) => (
          <div key={x.n} className="mt-3 grid grid-cols-[3rem_1fr] gap-3 rounded-xl bg-subtle/70 p-3 text-xs">
            <span className="font-semibold text-fg tabular-nums">{x.t}</span>
            <span className="min-w-0">
              <span className="block truncate font-semibold text-fg">{x.n}</span>
              <span className="block truncate text-fg-subtle">{x.r}</span>
            </span>
          </div>
        ))}
      </Panel>
      <div className="absolute -right-3 -bottom-6 flex items-center gap-3 rounded-2xl border border-line bg-surface p-3 pr-4 shadow-[var(--shadow-lg)]">
        <span className="inline-flex size-9 items-center justify-center rounded-xl bg-[linear-gradient(140deg,var(--pink),var(--brand))] text-white shadow-[var(--glow-pink)]">
          <Bell className="size-4" />
        </span>
        <span className="text-xs leading-tight">
          <span className="block font-semibold text-fg">Feedback due</span>
          <span className="block text-fg-muted">Technical round · 14:30</span>
        </span>
      </div>
    </div>
  );
}

function CandidateVisual() {
  // Rendered twice (pinned stage + list); a shared gradient id would resolve to
  // the copy inside the hidden layout and paint nothing.
  const gid = `story-ring-${useId().replace(/:/g, "")}`;
  return (
    <Panel className="flex w-full max-w-[22rem] items-center gap-5 p-5">
      <svg viewBox="0 0 64 64" className="size-24 shrink-0 -rotate-90">
        <defs>
          <linearGradient id={gid} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="var(--brand)" />
            <stop offset="0.55" stopColor="var(--ai)" />
            <stop offset="1" stopColor="var(--pink)" />
          </linearGradient>
        </defs>
        <circle cx="32" cy="32" r="26" fill="none" stroke="var(--subtle)" strokeWidth="6" />
        <circle cx="32" cy="32" r="26" fill="none" stroke={`url(#${gid})`} strokeWidth="6" strokeLinecap="round" pathLength={100} strokeDasharray="100" strokeDashoffset={22} />
      </svg>
      <span className="min-w-0 text-xs leading-tight">
        <span className="block font-display text-3xl font-bold tracking-[-0.04em] text-fg">78%</span>
        <span className="block text-fg-muted">Profile complete</span>
        <span className="mt-2 inline-flex rounded-full bg-brand-soft px-2 py-1 font-semibold text-brand-ink">Next: add a project</span>
        <span className="mt-2 flex items-center gap-1.5 font-medium text-fg-muted">
          <span className="size-1.5 rounded-full bg-ai" /> Frontend engineer · In review
        </span>
      </span>
    </Panel>
  );
}

function LoopVisual() {
  return (
    <div data-orbit className="relative size-60" style={{ "--spin": "0deg" } as CSSProperties}>
      <svg viewBox="0 0 240 240" className="absolute inset-0 size-full" fill="none">
        <circle cx="120" cy="120" r="118" stroke="var(--line-strong)" strokeDasharray="2 6" />
        <circle cx="120" cy="120" r="71" stroke="var(--line)" />
        {/* the loop: HR → interviewer → candidate → HR */}
        {[
          "M120 2 A118 118 0 0 1 222.2 179",
          "M222.2 179 A118 118 0 0 1 17.8 179",
          "M17.8 179 A118 118 0 0 1 120 2",
        ].map((d, i) => (
          <path key={i} data-loop-path d={d} pathLength={1} strokeDasharray="1" stroke={["var(--brand)", "var(--pink)", "var(--ai)"][i]} strokeWidth="2.5" strokeLinecap="round" />
        ))}
      </svg>
      {ORBIT.map((o) => (
        <span key={o.i} className="absolute inset-0" style={{ transform: `rotate(calc(${o.a}deg + var(--spin, 0deg)))` }}>
          <span
            className="absolute left-1/2 inline-flex size-10 items-center justify-center rounded-full border-2 border-surface text-[0.625rem] font-bold text-white shadow-[var(--shadow-sm)]"
            style={{ top: `${(1 - o.r) * 50}%`, background: o.c, transform: `translate(-50%, -50%) rotate(calc(${-o.a}deg - var(--spin, 0deg)))` }}
          >
            {o.i}
          </span>
        </span>
      ))}
      <span className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2">
        <LogoMark className="size-14" />
      </span>
    </div>
  );
}

function RecordVisual() {
  return (
    <Panel className="w-full max-w-[30rem] p-2">
      <p className="flex items-center justify-between px-3 pt-2 pb-2.5 text-xs font-semibold text-fg-muted">
        Frontend engineer · Applicants <span className="text-fg-subtle">Sample</span>
      </p>
      {ROWS.map((r) => (
        <div key={r.n} data-record-row className="grid grid-cols-[minmax(0,1fr)_auto_auto] items-center gap-3 rounded-xl px-3 py-3 odd:bg-subtle/60">
          <span className="flex min-w-0 items-center gap-3">
            <span className="inline-flex size-9 shrink-0 items-center justify-center rounded-xl text-[0.6875rem] font-bold text-white" style={{ background: r.tone }}>
              {r.n.split(" ").map((p) => p[0]).join("")}
            </span>
            <span className="min-w-0 text-xs leading-tight">
              <span className="block truncate font-semibold text-fg">{r.n}</span>
              <span className="block truncate text-fg-subtle">{r.r}</span>
            </span>
          </span>
          <span className="rounded-full px-2 py-0.5 text-[0.6875rem] font-semibold" style={{ color: r.tone, background: `color-mix(in srgb, ${r.tone} 12%, transparent)` }}>
            {r.s}
          </span>
          <span className="hidden items-center gap-1 text-[0.6875rem] font-semibold text-ai-ink sm:inline-flex">
            <Sparkles className="size-3" /> {r.m}
          </span>
        </div>
      ))}
    </Panel>
  );
}
