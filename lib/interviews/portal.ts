import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { InterviewStatus, StoredInterviewType } from "./constants";

/*
 * Candidate portal: the my_interviews view returns only the signed-in
 * candidate's interviews, without interviewer identities, feedback, ratings,
 * HR notes or cancellation reasons. `client` is the user's RLS-bound client.
 */

export interface MyInterview {
  interview_id: string;
  application_id: string;
  job_id: string;
  job_title: string;
  department: string;
  round_number: number;
  round_name: string;
  interview_type: StoredInterviewType;
  starts_at: string;
  ends_at: string;
  timezone: string;
  status: InterviewStatus;
  meeting_link: string | null;
  location: string | null;
  instructions: string;
  cancelled_at: string | null;
  updated_at: string;
  /** 0013+: a group interview (shared meeting with other candidates). Other participants are never exposed. */
  is_group?: boolean;
}

export async function listMyInterviews(client: SupabaseClient): Promise<MyInterview[]> {
  const { data, error } = await client.from("my_interviews").select("*").order("starts_at", { ascending: true });
  if (error) throw new Error(`Failed to load your interviews: ${error.message}`);
  return (data ?? []) as MyInterview[];
}
