import { redirect } from "next/navigation";

/** The portal opens on the candidate dashboard (which asks to sign in if needed). */
export default function PortalIndex() {
  redirect("/portal/dashboard");
}
