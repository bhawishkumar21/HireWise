import type { EducationLevel, ExperienceType, SkillCategory } from "./types";

export const EDUCATION_LEVEL_LABEL: Record<EducationLevel, string> = {
  high_school: "High school",
  diploma: "Diploma",
  associate: "Associate degree",
  bachelor: "Bachelor's degree",
  master: "Master's degree",
  doctorate: "Doctorate",
  other: "Other",
};

export const SKILL_CATEGORY_LABEL: Record<SkillCategory, string> = {
  technical: "Technical",
  soft: "Soft skills",
  tool: "Tools",
  language: "Languages",
  other: "Other",
};

export const EXPERIENCE_TYPE_LABEL: Record<ExperienceType, string> = {
  "Full-time": "Full-time",
  "Part-time": "Part-time",
  Contract: "Contract",
  Internship: "Internship",
  Freelance: "Freelance",
  Temporary: "Temporary",
};

/** "Sep 2016" from YYYY-MM-DD, timezone-safe. */
export function monthYear(date: string | null): string {
  if (!date) return "";
  return new Intl.DateTimeFormat("en-GB", { month: "short", year: "numeric", timeZone: "UTC" }).format(new Date(`${date.slice(0, 10)}T00:00:00Z`));
}

export function dateRange(start: string | null, end: string | null, current = false): string {
  const s = monthYear(start);
  const e = current ? "Present" : monthYear(end);
  if (!s && !e) return "";
  if (!s) return e;
  return `${s} – ${e || "?"}`;
}

/** 37 → "3 yrs 1 mo"; 0 → "No experience listed". */
export function formatExperienceMonths(months: number): string {
  if (!months) return "—";
  const y = Math.floor(months / 12);
  const m = months % 12;
  if (y === 0) return `${m} mo`;
  return m ? `${y} yr${y > 1 ? "s" : ""} ${m} mo` : `${y} yr${y > 1 ? "s" : ""}`;
}
