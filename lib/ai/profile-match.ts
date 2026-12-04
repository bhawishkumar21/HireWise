/*
 * "Is this resume entry already in the profile?" — shared by the review
 * screen (to flag entries) and the server (to skip them before saving).
 * Looser than the database's exact-text check because two AI readings of the
 * same resume can word things differently ("MS" vs "MS Computer Science"), and
 * candidates edit titles after saving. Client-safe (no server imports).
 */

export const normText = (s: string | null | undefined) =>
  (s ?? "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();

const year = (d: string | null | undefined) => (d ? d.slice(0, 4) : null);
const month = (d: string | null | undefined) => (d ? d.slice(0, 7) : null);
const prefixMatch = (a: string, b: string) => Boolean(a && b) && (a === b || a.startsWith(`${b} `) || b.startsWith(`${a} `));

export interface EduKey {
  degree: string | null;
  institution: string | null;
  start_date: string | null;
  end_date: string | null;
}
export function sameEducation(a: EduKey, b: EduKey): boolean {
  if (normText(a.institution) !== normText(b.institution) || !normText(a.institution)) return false;
  const da = normText(a.degree);
  const db = normText(b.degree);
  if (prefixMatch(da, db)) return true;
  return Boolean(year(a.end_date)) && year(a.end_date) === year(b.end_date) && year(a.start_date) === year(b.start_date);
}

export interface ExpKey {
  company_name: string | null;
  job_title: string | null;
  start_date: string | null;
}
export function sameExperience(a: ExpKey, b: ExpKey): boolean {
  if (normText(a.company_name) !== normText(b.company_name) || !normText(a.company_name)) return false;
  return (Boolean(month(a.start_date)) && month(a.start_date) === month(b.start_date)) || normText(a.job_title) === normText(b.job_title);
}

export const sameName = (a: string | null | undefined, b: string | null | undefined) => Boolean(normText(a)) && normText(a) === normText(b);
