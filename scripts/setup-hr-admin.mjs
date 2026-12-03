#!/usr/bin/env node
/**
 * Creates (or updates) the HireWise HR/Admin login. Server-side only.
 *
 *   npm run setup:hr-admin
 *
 * Reads from .env.local (never from source code):
 *   NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_ANON_KEY, SUPABASE_SERVICE_ROLE_KEY
 *   HR_ADMIN_EMAIL, HR_ADMIN_PASSWORD
 *   HR_ADMIN_NAME   (optional, default "HR Admin")
 *   HR_ADMIN_ROLE   (optional, "admin" | "hr", default "admin")
 *
 * Idempotent: if the Supabase Auth user already exists it is reused — its
 * password is reset to HR_ADMIN_PASSWORD, its email confirmed and its profile
 * role set — instead of creating a duplicate. Passwords are hashed by Supabase
 * Auth; nothing is stored or printed in plain text.
 *
 * Finally it signs in with the anon key, exactly like /hr-sign-in does, and
 * checks the role through Row Level Security, so "verified" means the real
 * login path works.
 */
import { createClient } from "@supabase/supabase-js";

const fail = (msg) => {
  console.error(`\n✗ ${msg}\n`);
  process.exit(1);
};

const need = (name) => process.env[name]?.trim() || fail(`Missing ${name} in .env.local (see .env.example).`);

const url = need("NEXT_PUBLIC_SUPABASE_URL");
const anonKey = need("NEXT_PUBLIC_SUPABASE_ANON_KEY");
const serviceKey = need("SUPABASE_SERVICE_ROLE_KEY");
const email = need("HR_ADMIN_EMAIL").toLowerCase();
const password = need("HR_ADMIN_PASSWORD");
const fullName = process.env.HR_ADMIN_NAME?.trim() || "HR Admin";
const role = (process.env.HR_ADMIN_ROLE?.trim() || "admin").toLowerCase();

if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) fail("HR_ADMIN_EMAIL is not a valid email address.");
if (role !== "admin" && role !== "hr") fail('HR_ADMIN_ROLE must be "admin" or "hr".');
if (password.length < 6) fail("HR_ADMIN_PASSWORD must be at least 6 characters (Supabase Auth minimum).");

const opts = { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } };
const admin = createClient(url, serviceKey, opts);

async function findUserByEmail(target) {
  for (let page = 1; ; page++) {
    const { data, error } = await admin.auth.admin.listUsers({ page, perPage: 1000 });
    if (error) fail(`Could not list Supabase Auth users: ${error.message}`);
    const hit = data.users.find((u) => u.email?.toLowerCase() === target);
    if (hit) return hit;
    if (data.users.length < 1000) return null;
  }
}

console.log(`HireWise HR admin setup → ${email} (role: ${role})`);

// 1. Auth user -------------------------------------------------------------
let user = await findUserByEmail(email);
if (user) {
  const { data, error } = await admin.auth.admin.updateUserById(user.id, {
    password,
    email_confirm: true,
    user_metadata: { ...user.user_metadata, full_name: user.user_metadata?.full_name || fullName },
  });
  if (error) fail(`Could not update the existing user: ${error.message}`);
  user = data.user;
  console.log(`• Auth user already existed (${user.id}) — password synced, email confirmed.`);
} else {
  const { data, error } = await admin.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: { full_name: fullName },
  });
  if (error) fail(`Could not create the auth user: ${error.message}`);
  user = data.user;
  console.log(`• Auth user created (${user.id}).`);
}

// 2. Profile + role ----------------------------------------------------------
// handle_new_user() normally inserts the profile; insert it here if missing.
const { data: profile, error: profileErr } = await admin.from("profiles").select("id, role, full_name").eq("id", user.id).maybeSingle();
if (profileErr) fail(`Could not read profiles (are the migrations applied?): ${profileErr.message}`);

if (profile) {
  const patch = { role, email };
  if (!profile.full_name) patch.full_name = fullName;
  const { error } = await admin.from("profiles").update(patch).eq("id", user.id);
  if (error) fail(`Could not set the profile role: ${error.message}`);
  console.log(`• Profile role: ${profile.role} → ${role}.`);
} else {
  const { error } = await admin.from("profiles").insert({ id: user.id, email, full_name: fullName, role });
  if (error) fail(`Could not create the profile: ${error.message}`);
  console.log(`• Profile created with role ${role}.`);
}

// A login can't be both staff and an applicant: warn if a candidate record is linked.
const { data: linked } = await admin.from("candidates").select("candidate_id").eq("user_id", user.id).maybeSingle();
if (linked) {
  console.warn(
    `! This login is linked to candidate record ${linked.candidate_id}. HR pages work, but the candidate portal ` +
      "will refuse it. Use a separate email for applying.",
  );
}

// 3. Verify through the real login path (anon key + RLS) ----------------------
const anon = createClient(url, anonKey, opts);
const signIn = await anon.auth.signInWithPassword({ email, password });
if (signIn.error) fail(`Account configured, but signing in failed: ${signIn.error.message}`);
const { data: me, error: meErr } = await anon.from("profiles").select("role").eq("id", signIn.data.user.id).maybeSingle();
if (meErr || (me?.role !== "admin" && me?.role !== "hr")) fail(`Signed in, but the profile role reads as "${me?.role ?? "none"}".`);

const wrong = await anon.auth.signInWithPassword({ email, password: `${password}-wrong` });
await anon.auth.signOut();
if (!wrong.error) fail("A wrong password was accepted — check the Supabase Auth settings.");

console.log("✓ Verified: password sign-in works, role is", me.role, "and a wrong password is rejected.");
console.log("  Sign in at /hr-sign-in with HR_ADMIN_EMAIL and HR_ADMIN_PASSWORD.");
