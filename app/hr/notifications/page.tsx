import { redirect } from "next/navigation";

/** Moved to Email & Activity Logs (Phase 8); kept so old links keep working. */
export default async function NotificationsRedirect({ searchParams }: PageProps<"/hr/notifications">) {
  const sp = new URLSearchParams();
  for (const [k, v] of Object.entries(await searchParams)) if (typeof v === "string") sp.set(k, v);
  const qs = sp.toString();
  redirect(qs ? `/hr/logs?${qs}` : "/hr/logs");
}
