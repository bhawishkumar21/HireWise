import { redirect } from "next/navigation";

/** Until the candidate overview ships, the portal opens on the application form. */
export default function PortalIndex() {
  redirect("/portal/apply");
}
