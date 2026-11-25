"use client";

import type { ApiError } from "@/lib/types";

export type ApiResult<T> =
  | { ok: true; data: T }
  | { ok: false; status: number; error: string; fieldErrors: Record<string, string> };

function flattenFieldErrors(fe: ApiError["fieldErrors"]): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(fe ?? {})) if (v?.[0]) out[k] = v[0];
  return out;
}

/** fetch() wrapper returning a typed result instead of throwing. */
export async function apiJson<T = unknown>(method: string, url: string, body?: unknown): Promise<ApiResult<T>> {
  try {
    const res = await fetch(url, {
      method,
      headers: body === undefined ? undefined : { "content-type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const json = (await res.json().catch(() => ({}))) as T & Partial<ApiError>;
    if (!res.ok) {
      return { ok: false, status: res.status, error: json.error ?? "Something went wrong.", fieldErrors: flattenFieldErrors(json.fieldErrors) };
    }
    return { ok: true, data: json };
  } catch {
    return { ok: false, status: 0, error: "Network error — check your connection and try again.", fieldErrors: {} };
  }
}

/** Multipart upload with progress events (fetch can't report upload progress). */
export function uploadWithProgress<T = unknown>(
  url: string,
  form: FormData,
  onProgress: (percent: number) => void,
  method = "POST",
): Promise<ApiResult<T>> {
  return new Promise((resolve) => {
    const xhr = new XMLHttpRequest();
    xhr.open(method, url);
    xhr.responseType = "json";
    xhr.upload.onprogress = (e) => {
      if (e.lengthComputable) onProgress(Math.round((e.loaded / e.total) * 100));
    };
    xhr.onload = () => {
      const json = (xhr.response ?? {}) as T & Partial<ApiError>;
      if (xhr.status >= 200 && xhr.status < 300) resolve({ ok: true, data: json });
      else resolve({ ok: false, status: xhr.status, error: json.error ?? "Upload failed.", fieldErrors: flattenFieldErrors(json.fieldErrors) });
    };
    xhr.onerror = () => resolve({ ok: false, status: 0, error: "Network error — the upload was interrupted.", fieldErrors: {} });
    xhr.send(form);
  });
}
