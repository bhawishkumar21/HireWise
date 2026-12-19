import "server-only";
import type { User } from "@supabase/supabase-js";
import { callbackUrl } from "@/lib/auth-redirect";
import type { HrActor } from "@/lib/hr-auth";
import { isUuid } from "@/lib/list-params";
import { getSupabaseAdmin } from "@/lib/supabase/admin";
import type { AccountState } from "./constants";

/*
 * Interviewer logins (HR → Interviews → Interviewers → Invite).
 *
 * The invitation e-mail is sent by Supabase Auth (inviteUserByEmail), the
 * same mailer that sends candidate sign-up confirmations. Its link signs the
 * interviewer in once and lands on /interviewer/account, where they choose
 * their own password. HireWise never sees or sets a password for them.
 *
 * The auth account is tied to the interviewer record by the database
 * function link_interviewer_account() (0011), which refuses candidate
 * accounts and accounts linked elsewhere. Access itself is decided per
 * request by current_interviewer_id(): an inactive interviewer has none.
 */

/** Where the invitation link lands after Supabase verifies it. */
export const WELCOME_PATH = "/interviewer/account?welcome=1";

function stateOf(u: User | null | undefined): AccountState {
  if (!u) return "none";
  const banned = (u as User & { banned_until?: string | null }).banned_until;
  if (banned && new Date(banned).getTime() > Date.now()) return "disabled";
  return u.email_confirmed_at ? "active" : "invited";
}

/** Login state for each linked profile id (Admin API; a handful of calls per page). */
export async function getAccountStates(profileIds: (string | null)[]): Promise<Map<string, { state: AccountState; lastSignInAt: string | null }>> {
  const ids = [...new Set(profileIds.filter((x): x is string => Boolean(x)))];
  const admin = getSupabaseAdmin().auth.admin;
  const out = new Map<string, { state: AccountState; lastSignInAt: string | null }>();
  for (let i = 0; i < ids.length; i += 10) {
    await Promise.all(
      ids.slice(i, i + 10).map(async (id) => {
        const { data, error } = await admin.getUserById(id);
        // A linked profile whose auth user is gone reads as "no login".
        out.set(id, error ? { state: "none", lastSignInAt: null } : { state: stateOf(data.user), lastSignInAt: data.user?.last_sign_in_at ?? null });
      }),
    );
  }
  return out;
}

export type InviteOutcome =
  /** A new login was created and the invitation e-mail sent. */
  | "invited"
  /** The login had not been accepted yet: the invitation was sent again. */
  | "reinvited"
  /** An account with this address already existed and is now linked (no e-mail). */
  | "linked_existing";

export type InviteResult = { ok: true; outcome: InviteOutcome; message: string } | { ok: false; status: number; error: string };

const fail = (status: number, error: string): InviteResult => ({ ok: false, status, error });

/** Maps Supabase Auth errors (status + code only; never logs the address). */
function authFail(err: { status?: number; code?: string; name?: string }): InviteResult {
  console.warn("[interviewers:invite] auth error", err.status, err.code ?? err.name);
  if (err.code === "over_email_send_rate_limit" || err.status === 429) {
    return fail(429, "The e-mail limit of the authentication service was reached. Wait a while and send the invitation again, or configure custom SMTP in Supabase.");
  }
  if (err.code === "email_exists" || err.code === "user_already_exists") {
    return fail(409, "An account with this email address already exists and has been confirmed. They can sign in at /interviewer-sign-in.");
  }
  if (err.code === "email_address_invalid" || err.code === "validation_failed") return fail(422, "The authentication service rejected this email address.");
  return fail(502, "The invitation could not be sent. Please try again.");
}

async function link(actor: HrActor, interviewerId: string, userId: string, invited: boolean): Promise<InviteResult | null> {
  const { error } = await getSupabaseAdmin().rpc("link_interviewer_account", {
    p_actor: actor.id,
    p_interviewer_id: interviewerId,
    p_user_id: userId,
    p_invited: invited,
  });
  if (!error) return null;
  if (error.code && ["HR403", "HR404", "HR409", "HR422"].includes(error.code)) return fail(error.code === "HR404" ? 404 : error.code === "HR403" ? 403 : 409, error.message);
  console.error("[interviewers:link]", error.code, error.message);
  if (error.code === "PGRST202" || error.code === "42883") return fail(500, "Apply supabase/migrations/0011_interviewer_accounts.sql first.");
  return fail(500, "The login could not be linked to the interviewer. Please try again.");
}

/**
 * Sends (or re-sends) the invitation for an interviewer, or links the
 * existing account with the same address. `origin` is the app's own origin.
 */
export async function inviteInterviewer(interviewerId: string, actor: HrActor, origin: string): Promise<InviteResult> {
  if (!isUuid(interviewerId)) return fail(404, "Interviewer not found.");
  const db = getSupabaseAdmin();
  const { data: iv, error } = await db.from("interviewers").select("interviewer_id, full_name, email, is_active, profile_id").eq("interviewer_id", interviewerId).maybeSingle();
  if (error) {
    console.error("[interviewers:invite] read", error.code, error.message);
    return fail(500, "The interviewer could not be loaded.");
  }
  if (!iv) return fail(404, "Interviewer not found.");
  if (!iv.is_active) return fail(409, "Reactivate this interviewer before sending an invitation.");

  const redirectTo = callbackUrl(origin, "email", WELCOME_PATH);
  const invite = () => db.auth.admin.inviteUserByEmail(iv.email as string, { redirectTo, data: { full_name: iv.full_name, needs_password: true } });

  // Already linked: re-send only while the invitation has not been accepted.
  if (iv.profile_id) {
    const { data: u, error: uErr } = await db.auth.admin.getUserById(iv.profile_id as string);
    if (!uErr && u.user) {
      const state = stateOf(u.user);
      if (state === "active") return fail(409, `${iv.full_name} already has an active login. They sign in at /interviewer-sign-in.`);
      if (state === "disabled") return fail(409, "This login was deactivated in User Management. Reactivate it there first.");
      const { error: invErr } = await invite();
      if (invErr) return authFail(invErr);
      const linkErr = await link(actor, interviewerId, iv.profile_id as string, true);
      return linkErr ?? { ok: true, outcome: "reinvited", message: `Invitation sent again to ${iv.email}.` };
    }
    // The linked auth user no longer exists: fall through and invite afresh.
  }

  // An account with this address already exists (e.g. an HR user who also interviews).
  const { data: existing, error: pErr } = await db.from("profiles").select("id").eq("email", (iv.email as string).toLowerCase()).maybeSingle();
  if (pErr) {
    console.error("[interviewers:invite] profile lookup", pErr.code, pErr.message);
    return fail(500, "The invitation could not be prepared.");
  }
  if (existing) {
    const linkErr = await link(actor, interviewerId, existing.id as string, false);
    return linkErr ?? { ok: true, outcome: "linked_existing", message: `${iv.email} already had a HireWise login; it now has interviewer access. They sign in at /interviewer-sign-in with their existing password.` };
  }

  const { data: created, error: invErr } = await invite();
  if (invErr || !created.user) return authFail(invErr ?? { status: 502 });
  const linkErr = await link(actor, interviewerId, created.user.id, true);
  return linkErr ?? { ok: true, outcome: "invited", message: `Invitation sent to ${iv.email}. The link lets them choose a password and sign in.` };
}
