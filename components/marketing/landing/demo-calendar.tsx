"use client";

import { useSyncExternalStore } from "react";
import { FocusCalendar, monthGrid, type FocusEvent } from "@/components/interviews/focus-calendar";
import { addDays, addMonths, ORG_TIMEZONE, startOfMonth, startOfWeek, todayKey, zonedToUtc } from "@/lib/interviews/time";

/*
 * The real FocusCalendar component in demo mode, on the landing page.
 * The month and "today" follow the visitor's actual date (read after
 * hydration through useSyncExternalStore, so the static page and the browser
 * never disagree during hydration). The interviews are sample data placed
 * around today, clearly a preview; rows are not links.
 */

const FALLBACK = "2026-12-14"; // used only for the prerendered HTML

/* Same zone as the calendar's day grouping, so sample events land on the intended days. */
const localToday = () => todayKey(ORG_TIMEZONE);
const subscribe = () => () => {};

const SAMPLE: { offset: number; at: string; mins: number; candidate: string; job: string; round: string; type: FocusEvent["type"]; who: string[]; status?: FocusEvent["status"] }[] = [
  { offset: 0, at: "09:30", mins: 45, candidate: "Amina Rahman", job: "Frontend engineer", round: "Technical", type: "online", who: ["Sana Iqbal", "Omar Sheikh"] },
  { offset: 0, at: "11:00", mins: 45, candidate: "Daniyal Qureshi", job: "Data analyst", round: "HR round", type: "onsite", who: ["Hira Aslam"] },
  { offset: 0, at: "14:30", mins: 60, candidate: "Sofia Mendes", job: "Product designer", round: "Panel", type: "online", who: ["Bilal Ahmed", "Sana Iqbal"] },
  { offset: 1, at: "10:00", mins: 30, candidate: "Kamran Ali", job: "Support lead", round: "Screening call", type: "phone", who: ["Hira Aslam"] },
  { offset: 2, at: "15:00", mins: 60, candidate: "Bilal Khan", job: "Platform engineer", round: "Technical", type: "online", who: ["Omar Sheikh"] },
  { offset: -1, at: "12:00", mins: 45, candidate: "Zara Malik", job: "Frontend engineer", round: "Technical", type: "online", who: ["Sana Iqbal"], status: "completed" },
  { offset: -3, at: "16:00", mins: 45, candidate: "Ali Raza", job: "Data analyst", round: "HR round", type: "onsite", who: ["Hira Aslam"], status: "completed" },
  { offset: 6, at: "11:30", mins: 60, candidate: "Mehwish Tariq", job: "Product designer", round: "Portfolio review", type: "online", who: ["Bilal Ahmed"] },
];

function hhmm(at: string, plus: number): string {
  const [h, m] = at.split(":").map(Number);
  const t = h! * 60 + m! + plus;
  return `${String(Math.floor(t / 60)).padStart(2, "0")}:${String(t % 60).padStart(2, "0")}`;
}

export function DemoCalendar() {
  const today = useSyncExternalStore(subscribe, localToday, () => FALLBACK);
  const first = startOfMonth(today);
  const start = startOfWeek(first);
  const lastDay = addDays(addMonths(first, 1), -1);
  const end = addDays(startOfWeek(lastDay), 7);
  const days = monthGrid(start, end);

  const events: FocusEvent[] = SAMPLE.map((s, i) => {
    const day = addDays(today, s.offset);
    return {
      id: `demo-${i}`,
      startsAt: (zonedToUtc(day, s.at, ORG_TIMEZONE) ?? new Date(`${day}T${s.at}:00Z`)).toISOString(),
      endsAt: (zonedToUtc(day, hhmm(s.at, s.mins), ORG_TIMEZONE) ?? new Date(`${day}T${s.at}:00Z`)).toISOString(),
      timezone: ORG_TIMEZONE,
      status: s.status ?? "scheduled",
      type: s.type,
      candidate: s.candidate,
      job: s.job,
      round: s.round,
      interviewers: s.who,
    };
  });

  return <FocusCalendar key={today} demo days={days} month={today.slice(0, 7)} today={today} initial={today} events={events} />;
}
