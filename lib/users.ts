import "server-only";
import type { User } from "@supabase/supabase-js";
import { oneOf, pageNumber, param, sanitizeSearch, type SearchParamsRecord } from "@/lib/list-params";
import { getSupabaseAdmin } from "@/lib/supabase/admin";

/*
 * Account administration for HR. HireWise has two application roles — HR and
 * Candidate. In the database "admin" is the original HR account and is
 * treated exactly like "hr"; "interviewer" is the Phase 6 interview-only login
 * (managed from Interviews → Interviewers), shown here read-only.
 *
 * Everything runs on the server with the service role. Account status uses
 * Supabase Auth's ban (blocks sign-in and token refresh); nothing is deleted.
 */

export type DbRole = "admin" | "hr" | "candidate" | "interviewer";
export type RoleFilter = "all" | "hr" | "candidate" | "interviewer";

export const ROLE_LABEL: Record<DbRole, string> = { admin: "HR", hr: "HR", candidate: "Candidate", interviewer: "Interviewer" };
export const isHrRole = (r: DbRole) => r === "hr" || r === "admin";

export type AccountStatus = "active" | "deactivated" | "unconfirmed";

export interface UserRow {
  id: string;
  full_name: string;
  email: string;
  role: DbRole;
  created_at: string;
  last_sign_in_at: string | null;
  status: AccountStatus;
  providers: string[];
  candidate_id: string | null;
}

export interface UserListParams {
  q: string;
  role: RoleFilter;
  status: AccountStatus | "all";
  page: number;
}

export function parseUserParams(sp: SearchParamsRecord): UserListParams {
  return {
    q: sanitizeSearch(param(sp, "q")),
    role: oneOf(param(sp, "role"), ["all", "hr", "candidate", "interviewer"] as const, "all"),
    status: oneOf(param(sp, "status"), ["all", "active", "deactivated", "unconfirmed"] as const, "all"),
    page: pageNumber(sp),
  };
}

function statusOf(u: User | undefined): AccountStatus {
  if (!u) return "active";
  const banned = (u as User & { banned_until?: string | null }).banned_until;
  if (banned && new Date(banned).getTime() > Date.now()) return "deactivated";
  if (!u.email_confirmed_at) return "unconfirmed";
  return "active";
}

/** All auth users (paged through the Admin API). Only safe fields are kept. */
async function authUsers(): Promise<Map<string, User>> {
  const db = getSupabaseAdmin();
  const map = new Map<string, User>();
  for (let page = 1; page <= 50; page++) {
    const { data, error } = await db.auth.admin.listUsers({ page, perPage: 1000 });
    if (error) throw new Error(`Failed to load accounts: ${error.message}`);
    for (const u of data.users) map.set(u.id, u);
    if (data.users.length < 1000) break;
  }
  return map;
}

async function buildRows(profileFilter?: (q: ReturnType<typeof profileQuery>) => ReturnType<typeof profileQuery>): Promise<UserRow[]> {
  const db = getSupabaseAdmin();
  let q = profileQuery();
  if (profileFilter) q = profileFilter(q);
  const [{ data: profiles, error }, auth, { data: cands }] = await Promise.all([q, authUsers(), db.from("candidates").select("candidate_id, user_id").not("user_id", "is", null)]);
  if (error) throw new Error(`Failed to load users: ${error.message}`);
  const candidateOf = new Map((cands ?? []).map((c) => [c.user_id as string, c.candidate_id as string]));
  return ((profiles ?? []) as { id: string; full_name: string; email: string; role: DbRole; created_at: string }[]).map((p) => {
    const u = auth.get(p.id);
    return {
      ...p,
      last_sign_in_at: u?.last_sign_in_at ?? null,
      status: statusOf(u),
      providers: [...new Set([...((u?.app_metadata?.providers as string[] | undefined) ?? []), ...(u?.identities ?? []).map((i) => i.provider)])],
      candidate_id: candidateOf.get(p.id) ?? null,
    };
  });
}

function profileQuery() {
  return getSupabaseAdmin().from("profiles").select("id, full_name, email, role, created_at").order("created_at", { ascending: false });
}

export async function listUsers(p: UserListParams, pageSize = 20) {
  const rows = await buildRows((q) => {
    let x = q;
    if (p.q) x = x.or(`full_name.ilike.*${p.q}*,email.ilike.*${p.q}*`);
    if (p.role === "hr") x = x.in("role", ["hr", "admin"]);
    else if (p.role !== "all") x = x.eq("role", p.role);
    return x;
  });
  const filtered = p.status === "all" ? rows : rows.filter((r) => r.status === p.status);
  const from = (p.page - 1) * pageSize;
  return { rows: filtered.slice(from, from + pageSize), total: filtered.length, page: p.page, pageSize };
}

export async function getUserCounts(): Promise<Record<"hr" | "candidate" | "interviewer" | "deactivated", number>> {
  const rows = await buildRows();
  return {
    hr: rows.filter((r) => isHrRole(r.role)).length,
    candidate: rows.filter((r) => r.role === "candidate").length,
    interviewer: rows.filter((r) => r.role === "interviewer").length,
    deactivated: rows.filter((r) => r.status === "deactivated").length,
  };
}

export async function getUser(id: string): Promise<UserRow | null> {
  const rows = await buildRows((q) => q.eq("id", id));
  return rows[0] ?? null;
}

/* ---------- Actions (all guarded) ---------- */

export type ActionResult = { ok: true; before: string; after: string } | { ok: false; status: number; error: string };

/** Active HR accounts other than `exceptId`. */
async function otherActiveHr(exceptId: string): Promise<number> {
  const rows = await buildRows((q) => q.in("role", ["hr", "admin"]));
  return rows.filter((r) => r.id !== exceptId && r.status === "active").length;
}

export async function renameUser(actorId: string, target: UserRow, fullName: string): Promise<ActionResult> {
  const { error } = await getSupabaseAdmin().from("profiles").update({ full_name: fullName }).eq("id", target.id);
  if (error) return { ok: false, status: 500, error: "The name could not be saved." };
  return { ok: true, before: target.full_name, after: fullName };
}

export async function setUserActive(actorId: string, target: UserRow, active: boolean): Promise<ActionResult> {
  if (target.id === actorId) return { ok: false, status: 409, error: "You can't deactivate your own account." };
  if (!active && isHrRole(target.role) && (await otherActiveHr(target.id)) === 0) {
    return { ok: false, status: 409, error: "This is the only active HR account. Give someone else HR access first." };
  }
  const { error } = await getSupabaseAdmin().auth.admin.updateUserById(target.id, { ban_duration: active ? "none" : "876000h" });
  if (error) {
    console.error("[users:status]", error.status, error.code);
    return { ok: false, status: 502, error: "The account status could not be changed." };
  }
  return { ok: true, before: target.status, after: active ? "active" : "deactivated" };
}

export async function setUserRole(actorId: string, target: UserRow, role: "hr" | "candidate"): Promise<ActionResult> {
  if (target.id === actorId) return { ok: false, status: 409, error: "You can't change your own access." };
  if (target.role === "interviewer") return { ok: false, status: 409, error: "Interviewer logins are managed from Interviews → Interviewers." };
  const current = isHrRole(target.role) ? "hr" : "candidate";
  if (current === role) return { ok: false, status: 409, error: `This account already has ${ROLE_LABEL[role]} access.` };
  if (role === "hr" && target.status !== "active") return { ok: false, status: 409, error: "Only active, confirmed accounts can be given HR access." };
  if (role === "candidate" && (await otherActiveHr(target.id)) === 0) {
    return { ok: false, status: 409, error: "This is the only active HR account. Give someone else HR access first." };
  }
  const { error } = await getSupabaseAdmin().from("profiles").update({ role }).eq("id", target.id);
  if (error) {
    console.error("[users:role]", error.code, error.message);
    return { ok: false, status: 500, error: "The access level could not be changed." };
  }
  return { ok: true, before: ROLE_LABEL[target.role], after: ROLE_LABEL[role] };
}
