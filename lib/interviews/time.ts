/*
 * Time-zone strategy for interviews
 *
 *  - Every interview is stored as a UTC instant (timestamptz) plus the IANA
 *    time zone it was scheduled in (interviews.timezone).
 *  - Forms collect a wall-clock date + times in a chosen zone; the server
 *    converts them to UTC with zonedToUtc() and rejects times that don't exist
 *    in that zone (DST gaps).
 *  - The HR calendar, lists and "today" counters use one organisation zone
 *    (NEXT_PUBLIC_HIREWISE_TIMEZONE, default UTC), so server and browser render
 *    the same days. Each interview's own zone is shown alongside its times.
 *
 * No dependencies: everything is derived from Intl, so it runs identically on
 * the server and in the browser.
 */

export function isValidTimeZone(tz: string): boolean {
  if (!tz || tz.length > 64) return false;
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

const configured = process.env.NEXT_PUBLIC_HIREWISE_TIMEZONE ?? "";
/** The organisation's time zone for calendars and day boundaries. */
export const ORG_TIMEZONE = configured && isValidTimeZone(configured) ? configured : "UTC";

/** Common zones offered in forms (the organisation zone is always included). */
export const COMMON_TIMEZONES = Array.from(
  new Set([
    ORG_TIMEZONE,
    "UTC",
    "Asia/Karachi",
    "Asia/Dubai",
    "Asia/Kolkata",
    "Asia/Riyadh",
    "Asia/Singapore",
    "Europe/London",
    "Europe/Berlin",
    "America/New_York",
    "America/Chicago",
    "America/Los_Angeles",
    "Australia/Sydney",
  ]),
);

interface Parts {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
}

const partsFormatters = new Map<string, Intl.DateTimeFormat>();
function zonedParts(date: Date, tz: string): Parts {
  let f = partsFormatters.get(tz);
  if (!f) {
    f = new Intl.DateTimeFormat("en-US", {
      timeZone: tz,
      hourCycle: "h23",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
    });
    partsFormatters.set(tz, f);
  }
  const p = Object.fromEntries(f.formatToParts(date).map((x) => [x.type, x.value]));
  return { year: Number(p.year), month: Number(p.month), day: Number(p.day), hour: Number(p.hour), minute: Number(p.minute) };
}

function offsetMs(date: Date, tz: string): number {
  const p = zonedParts(date, tz);
  const asUtc = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute);
  return asUtc - Math.floor(date.getTime() / 60_000) * 60_000;
}

const DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
const TIME_RE = /^([01]\d|2[0-3]):([0-5]\d)$/;

export const isDateKey = (v: string) => DATE_RE.test(v) && new Date(`${v}T00:00:00Z`).toISOString().slice(0, 10) === v;
export const isTimeOfDay = (v: string) => TIME_RE.test(v);

/** Wall-clock date + time in `tz` → UTC instant; null when invalid or inside a DST gap. */
export function zonedToUtc(date: string, time: string, tz: string): Date | null {
  if (!isDateKey(date) || !isTimeOfDay(time) || !isValidTimeZone(tz)) return null;
  const [y, m, d] = date.split("-").map(Number);
  const [hh, mm] = time.split(":").map(Number);
  const guess = Date.UTC(y, m - 1, d, hh, mm);
  let ts = guess - offsetMs(new Date(guess), tz);
  ts = guess - offsetMs(new Date(ts), tz);
  const back = zonedParts(new Date(ts), tz);
  if (back.year !== y || back.month !== m || back.day !== d || back.hour !== hh || back.minute !== mm) return null;
  return new Date(ts);
}

const pad = (n: number) => String(n).padStart(2, "0");

/** YYYY-MM-DD of an instant in `tz`. */
export function dateKeyIn(iso: string | Date, tz: string): string {
  const p = zonedParts(typeof iso === "string" ? new Date(iso) : iso, tz);
  return `${p.year}-${pad(p.month)}-${pad(p.day)}`;
}

/** HH:MM of an instant in `tz`. */
export function timeIn(iso: string | Date, tz: string): string {
  const p = zonedParts(typeof iso === "string" ? new Date(iso) : iso, tz);
  return `${pad(p.hour)}:${pad(p.minute)}`;
}

/** True once the instant has passed (read at call time; use in handlers and per-request server code). */
export function isPast(iso: string): boolean {
  return new Date(iso).getTime() <= Date.now();
}

export function todayKey(tz: string = ORG_TIMEZONE): string {
  return dateKeyIn(new Date(), tz);
}

/* ---------- Calendar-date arithmetic on YYYY-MM-DD keys (zone-free) ---------- */

const keyToUtc = (key: string) => new Date(`${key}T00:00:00Z`);
const utcToKey = (d: Date) => d.toISOString().slice(0, 10);

export function addDays(key: string, n: number): string {
  const d = keyToUtc(key);
  d.setUTCDate(d.getUTCDate() + n);
  return utcToKey(d);
}

export function addMonths(key: string, n: number): string {
  const d = keyToUtc(key);
  const day = d.getUTCDate();
  d.setUTCDate(1);
  d.setUTCMonth(d.getUTCMonth() + n);
  const last = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate();
  d.setUTCDate(Math.min(day, last));
  return utcToKey(d);
}

/** Monday of the week containing `key`. */
export function startOfWeek(key: string): string {
  const dow = (keyToUtc(key).getUTCDay() + 6) % 7; // Mon = 0
  return addDays(key, -dow);
}

export function startOfMonth(key: string): string {
  return `${key.slice(0, 7)}-01`;
}

export function daysBetween(fromKey: string, toKey: string): number {
  return Math.round((keyToUtc(toKey).getTime() - keyToUtc(fromKey).getTime()) / 86_400_000);
}

/** Start of the day `key` in `tz`, as a UTC instant. */
export function dayStartUtc(key: string, tz: string = ORG_TIMEZONE): Date {
  // Midnight can fall in a DST gap in a few zones; fall back to 01:00.
  return zonedToUtc(key, "00:00", tz) ?? zonedToUtc(key, "01:00", tz) ?? keyToUtc(key);
}

/* ---------- Display (explicit zone, deterministic on server and client) ---------- */

export function formatDayLabel(key: string, opts: Intl.DateTimeFormatOptions = { weekday: "long", day: "numeric", month: "long", year: "numeric" }): string {
  return new Intl.DateTimeFormat("en-GB", { ...opts, timeZone: "UTC" }).format(keyToUtc(key));
}

export function formatDateIn(iso: string, tz: string): string {
  return new Intl.DateTimeFormat("en-GB", { weekday: "short", day: "numeric", month: "short", year: "numeric", timeZone: tz }).format(new Date(iso));
}

/** Short zone name, e.g. "PKT", "GMT+5" or "UTC". */
export function zoneAbbr(iso: string, tz: string): string {
  const part = new Intl.DateTimeFormat("en-GB", { timeZone: tz, timeZoneName: "short" }).formatToParts(new Date(iso)).find((p) => p.type === "timeZoneName");
  return part?.value ?? tz;
}

/** "14:00 – 15:00 PKT" */
export function formatTimeRange(startIso: string, endIso: string, tz: string): string {
  return `${timeIn(startIso, tz)} – ${timeIn(endIso, tz)} ${zoneAbbr(startIso, tz)}`;
}

export function durationMinutes(startIso: string, endIso: string): number {
  return Math.round((new Date(endIso).getTime() - new Date(startIso).getTime()) / 60_000);
}

export function formatDuration(min: number): string {
  if (min < 60) return `${min} min`;
  const h = Math.floor(min / 60);
  const m = min % 60;
  return m ? `${h} h ${m} min` : `${h} h`;
}
