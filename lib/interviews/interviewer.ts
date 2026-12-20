import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { redirect } from "next/navigation";
import { jsonError } from "@/lib/api";
import { getCandidateProfile } from "@/lib/candidates/queries";
import type { CandidateProfile, ResumeItem } from "@/lib/candidates/types";
import { isUuid } from "@/lib/list-params";
import { getJob } from "@/lib/queries/jobs";
import { getSupabaseAdmin } from "@/lib/supabase/admin";
import { createUserClient } from "@/lib/supabase/user";
import type { Job } from "@/lib/types";
import type { InterviewStatus, Recommendation, StoredInterviewType } from "./constants";

/*
 * Interviewer workspace. Access is decided by the database: the session's
 * RLS-bound client claims the interviewer record (claim_interviewer_account)
 * and reads only my_assigned_interviews, which is filtered to the signed-in
 * interviewer and has no HR notes. A row in that view is the proof of
 * assignment the server checks before loading candidate details.
 */

export interface InterviewerSession {
  client: SupabaseClient;
  userId: string;
  email: string;
  interviewerId: string;
  name: string;
  /** Signed in through an invitation link and has not chosen a password yet (UX flag only, not an access control). */
  needsPassword: boolean;
}

export const ACCOUNT_PATH = "/interviewer/account";

export type InterviewerSessionResult =
  | { ok: true; session: InterviewerSession }
  | { ok: false; reason: "signed_out" }
  | { ok: false; reason: "denied"; message: string };

export async function getInterviewerSession(): Promise<InterviewerSessionResult> {
  const client = await createUserClient();
  const { data, error } = await client.auth.getUser();
  if (error || !data.user) return { ok: false, reason: "signed_out" };
  const claim = await client.rpc("claim_interviewer_account");
  if (claim.error || !claim.data) {
    const known = claim.error && ["HR401", "HR403", "HR409"].includes(claim.error.code);
    return { ok: false, reason: "denied", message: known ? claim.error!.message : "Your interviewer access could not be checked. Please try again." };
  }
  const { data: me } = await client.from("interviewers").select("full_name").eq("interviewer_id", claim.data).maybeSingle();
  const meta = (data.user.user_metadata ?? {}) as { needs_password?: boolean };
  return {
    ok: true,
    session: {
      client,
      userId: data.user.id,
      email: data.user.email ?? "",
      interviewerId: claim.data as string,
      name: (me?.full_name as string) ?? data.user.email ?? "",
      needsPassword: meta.needs_password === true,
    },
  };
}

/**
 * For interviewer pages: the session, or a redirect to sign-in / an error
 * message. Someone who arrived through an invitation link is sent to choose a
 * password first.
 */
export async function requireInterviewerPage(returnTo: string): Promise<{ session: InterviewerSession } | { error: string }> {
  const res = await getInterviewerSession();
  if (res.ok) {
    if (res.session.needsPassword && !returnTo.startsWith(ACCOUNT_PATH)) redirect(`${ACCOUNT_PATH}?welcome=1`);
    return { session: res.session };
  }
  if (res.reason === "signed_out") redirect(`/interviewer-sign-in?next=${encodeURIComponent(returnTo)}`);
  return { error: res.message };
}

export async function requireInterviewerApi(): Promise<InterviewerSession | Response> {
  const res = await getInterviewerSession();
  if (res.ok) return res.session;
  return res.reason === "signed_out" ? jsonError(401, "Sign in with your interviewer account to continue.") : jsonError(403, res.message);
}

/* ---------- Reads ---------- */

export interface AssignedInterview {
  interview_id: string;
  application_id: string;
  round_number: number;
  round_name: string;
  interview_type: StoredInterviewType;
  starts_at: string;
  ends_at: string;
  timezone: string;
  meeting_link: string | null;
  location: string | null;
  instructions: string;
  status: InterviewStatus;
  candidate_id: string;
  candidate_name: string;
  job_id: string;
  job_title: string;
  department: string;
  feedback_locked: boolean;
  panel: string[];
  feedback_id: string | null;
  feedback_submitted_at: string | null;
  feedback_updated_at: string | null;
  /** 0011+: the interviewer's own recommendation (undefined on older databases). */
  feedback_recommendation?: Recommendation | null;
  /** 0013+: the group interview this candidate is part of (null / undefined for an individual interview). */
  session_id?: string | null;
}

export async function listMyAssignedInterviews(client: SupabaseClient): Promise<AssignedInterview[]> {
  const { data, error } = await client.from("my_assigned_interviews").select("*").order("starts_at", { ascending: true });
  if (error) throw new Error(`Failed to load your interviews: ${error.message}`);
  return (data ?? []) as AssignedInterview[];
}

export async function getMyAssignedInterview(client: SupabaseClient, interviewId: string): Promise<AssignedInterview | null> {
  if (!isUuid(interviewId)) return null;
  const { data, error } = await client.from("my_assigned_interviews").select("*").eq("interview_id", interviewId).maybeSingle();
  if (error) throw new Error(`Failed to load the interview: ${error.message}`);
  return (data as AssignedInterview | null) ?? null;
}

/**
 * Every participant of one group interview that is assigned to the signed-in
 * interviewer (my_assigned_interviews, so RLS-bound). Empty when the session
 * doesn't exist, isn't theirs, or 0013 isn't applied — the caller answers 404.
 */
export async function listMySessionInterviews(client: SupabaseClient, sessionId: string): Promise<AssignedInterview[]> {
  if (!isUuid(sessionId)) return [];
  const { data, error } = await client.from("my_assigned_interviews").select("*").eq("session_id", sessionId).order("candidate_name");
  if (error) {
    if (error.code === "42703") return []; // session_id column missing: before 0013
    throw new Error(`Failed to load the group interview: ${error.message}`);
  }
  return (data ?? []) as AssignedInterview[];
}

export interface MyFeedback {
  technical_knowledge_rating: number;
  communication_rating: number;
  problem_solving_rating: number;
  experience_rating: number;
  overall_rating: number;
  strengths: string;
  improvement_areas: string;
  comments: string;
  recommendation: Recommendation;
  submitted_at: string;
  updated_at: string;
}

/** What an assigned interviewer may see: no HR notes, AI scores, other feedback or pipeline data. */
export interface InterviewerBrief {
  interview: AssignedInterview;
  candidate: Pick<CandidateProfile["candidate"], "candidate_id" | "full_name" | "email" | "location" | "professional_headline" | "professional_summary">;
  avatarUrl: string | null;
  education: CandidateProfile["education"];
  experience: CandidateProfile["experience"];
  skills: CandidateProfile["skills"];
  projects: CandidateProfile["projects"];
  resume: Pick<ResumeItem, "resume_id" | "original_file_name" | "file_type" | "file_size"> | null;
  job: Pick<
    Job,
    "job_id" | "title" | "department_name" | "summary" | "responsibilities" | "required_qualifications" | "preferred_qualifications" | "required_skills" | "optional_skills" | "minimum_experience" | "maximum_experience" | "education_requirements" | "employment_type" | "workplace_type" | "location"
  >;
  myFeedback: MyFeedback | null;
}

export async function getInterviewerBrief(session: InterviewerSession, interviewId: string): Promise<InterviewerBrief | null> {
  const interview = await getMyAssignedInterview(session.client, interviewId);
  if (!interview) return null; // not assigned (or doesn't exist): same answer
  const admin = getSupabaseAdmin();
  const [profile, job, app, fb] = await Promise.all([
    getCandidateProfile(admin, interview.candidate_id),
    getJob(interview.job_id),
    admin.from("applications").select("resume_id").eq("application_id", interview.application_id).single(),
    session.client
      .from("interview_feedback")
      .select("technical_knowledge_rating, communication_rating, problem_solving_rating, experience_rating, overall_rating, strengths, improvement_areas, comments, recommendation, submitted_at, updated_at")
      .eq("interview_id", interviewId)
      .eq("interviewer_id", session.interviewerId)
      .maybeSingle(),
  ]);
  if (app.error) throw new Error(app.error.message);
  if (fb.error) throw new Error(fb.error.message);
  if (!profile || !job) return null;
  const c = profile.candidate;
  const r = app.data.resume_id ? profile.resumes.find((x) => x.resume_id === app.data.resume_id) : null;
  return {
    interview,
    candidate: {
      candidate_id: c.candidate_id,
      full_name: c.full_name,
      email: c.email,
      location: c.location,
      professional_headline: c.professional_headline,
      professional_summary: c.professional_summary,
    },
    avatarUrl: profile.avatarUrl,
    education: profile.education,
    experience: profile.experience,
    skills: profile.skills,
    projects: profile.projects,
    resume: r ? { resume_id: r.resume_id, original_file_name: r.original_file_name, file_type: r.file_type, file_size: r.file_size } : null,
    job: {
      job_id: job.job_id,
      title: job.title,
      department_name: job.department_name,
      summary: job.summary,
      responsibilities: job.responsibilities,
      required_qualifications: job.required_qualifications,
      preferred_qualifications: job.preferred_qualifications,
      required_skills: job.required_skills,
      optional_skills: job.optional_skills,
      minimum_experience: job.minimum_experience,
      maximum_experience: job.maximum_experience,
      education_requirements: job.education_requirements,
      employment_type: job.employment_type,
      workplace_type: job.workplace_type,
      location: job.location,
    },
    myFeedback: (fb.data as MyFeedback | null) ?? null,
  };
}

/** The application's resume, only for an interviewer assigned to this interview. */
export async function getAssignedResumeTarget(session: InterviewerSession, interviewId: string): Promise<{ candidateId: string; resumeId: string } | null> {
  const interview = await getMyAssignedInterview(session.client, interviewId);
  if (!interview) return null;
  const { data } = await getSupabaseAdmin().from("applications").select("resume_id").eq("application_id", interview.application_id).single();
  return data?.resume_id ? { candidateId: interview.candidate_id, resumeId: data.resume_id as string } : null;
}
