import type { CandidateProfile } from "./types";

export interface CompletionItem {
  key: string;
  label: string;
  done: boolean;
  /** Where the user fixes it, relative to the profile page. */
  anchor: string;
}

/** Profile completeness from real data. Certifications are optional and not counted. */
export function profileCompletion(p: CandidateProfile): { percent: number; items: CompletionItem[] } {
  const c = p.candidate;
  const items: CompletionItem[] = [
    { key: "photo", label: "Add a profile photo", done: Boolean(c.profile_picture_path), anchor: "#personal" },
    { key: "headline", label: "Write a professional headline", done: c.professional_headline.trim().length > 0, anchor: "#personal" },
    { key: "contact", label: "Add your phone and location", done: Boolean(c.phone) && c.location.trim().length > 0, anchor: "#personal" },
    { key: "about", label: "Write an About section", done: c.professional_summary.trim().length >= 50, anchor: "#summary" },
    { key: "education", label: "Add your education", done: p.education.length > 0, anchor: "#education" },
    { key: "experience", label: "Add work experience", done: p.experience.length > 0, anchor: "#experience" },
    { key: "skills", label: "List at least 3 skills", done: p.skills.length >= 3, anchor: "#skills" },
    { key: "projects", label: "Add a project", done: p.projects.length > 0, anchor: "#projects" },
    { key: "resume", label: "Upload your resume", done: p.resumes.length > 0, anchor: "resume" },
  ];
  const done = items.filter((i) => i.done).length;
  return { percent: Math.round((done / items.length) * 100), items };
}
