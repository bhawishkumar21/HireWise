"use client";

import { useRouter } from "next/navigation";
import { useCallback } from "react";
import { useToast } from "@/components/ui/toast";
import { apiJson, type ApiResult } from "@/lib/client-api";

/**
 * Calls the profile API under `apiBase` ("/api/candidates/:id" for HR,
 * "/api/me" for the signed-in candidate), toasts the outcome and refreshes
 * the server-rendered profile.
 */
export function useProfileApi(apiBase: string) {
  const router = useRouter();
  const toast = useToast();

  const run = useCallback(
    async <T = unknown>(method: string, path: string, body: unknown, success: string): Promise<ApiResult<T>> => {
      const res = await apiJson<T>(method, `${apiBase}${path}`, body);
      if (res.ok) {
        toast.success(success);
        router.refresh();
      } else if (Object.keys(res.fieldErrors).length === 0) {
        toast.error("Couldn't save", res.error);
      }
      return res;
    },
    [apiBase, router, toast],
  );

  return { run, refresh: router.refresh, toast };
}
