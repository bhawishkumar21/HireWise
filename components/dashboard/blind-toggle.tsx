"use client";

import { usePathname, useRouter } from "next/navigation";
import { useTransition } from "react";
import { Switch } from "@/components/ui/switch";

/**
 * Switches between the anonymized SQL view (blind) and the full view.
 * State lives in the URL (?blind=0) so the server only ever fetches PII
 * when screening is explicitly un-blinded.
 */
export function BlindToggle({ blind }: { blind: boolean }) {
  const router = useRouter();
  const pathname = usePathname();
  const [pending, startTransition] = useTransition();

  return (
    <Switch
      checked={blind}
      disabled={pending}
      onChange={() =>
        startTransition(() => {
          router.replace(blind ? `${pathname}?blind=0` : pathname, { scroll: false });
        })
      }
      label={`Blind screening ${pending ? "…" : blind ? "on" : "off"}`}
      description={blind ? "Name, email & phone hidden" : "Candidate details visible"}
    />
  );
}
