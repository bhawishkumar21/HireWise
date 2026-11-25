import "server-only";
import { ApiError, GoogleGenAI, type Part } from "@google/genai";
import type { z } from "zod";
import { env } from "@/lib/env";

/**
 * The single Gemini entry point for HireWise. Every AI call goes through
 * generateStructured(): server-only, schema-constrained JSON output, timeout,
 * bounded retries for transient failures, and strict validation of the reply.
 */

export type AiErrorCode =
  | "not_configured"
  | "rate_limited"
  | "timeout"
  | "unavailable"
  | "invalid_request"
  | "blocked"
  | "malformed_response"
  | "unknown";

export class AiError extends Error {
  constructor(
    public readonly code: AiErrorCode,
    message: string,
    public readonly retryable = false,
  ) {
    super(message);
    this.name = "AiError";
  }
}

/** Safe to show HR; never includes the key, prompt or raw model output. */
export const AI_ERROR_MESSAGE: Record<AiErrorCode, string> = {
  not_configured: "AI is not configured. Add GEMINI_API_KEY to the server environment.",
  rate_limited: "The AI service is rate-limiting requests. Wait a minute and try again.",
  timeout: "The AI service took too long to respond. Try again.",
  unavailable: "The AI service is temporarily unavailable. Try again shortly.",
  invalid_request: "The AI service rejected the request. Check the model name and that the file is readable.",
  blocked: "The AI service declined to process this document.",
  malformed_response: "The AI returned an incomplete or invalid answer. Try again.",
  unknown: "The AI request failed unexpectedly. Try again.",
};

let client: GoogleGenAI | undefined;
let clientKey: string | undefined;

/** Lets tests inject a fake transport (no network, no key needed). */
let testFetch: typeof fetch | undefined;
export function __setTestFetch(f: typeof fetch | undefined) {
  testFetch = f;
  client = undefined;
}

function getClient(): GoogleGenAI {
  const apiKey = env.geminiApiKey() ?? (testFetch ? "test-key" : undefined);
  if (!apiKey) throw new AiError("not_configured", AI_ERROR_MESSAGE.not_configured);
  if (!client || clientKey !== apiKey) {
    client = new GoogleGenAI({
      apiKey,
      httpOptions: { timeout: env.geminiTimeoutMs(), ...(testFetch ? { fetch: testFetch } : {}) },
    });
    clientKey = apiKey;
  }
  return client;
}

export function isAiConfigured(): boolean {
  return Boolean(env.geminiApiKey());
}

export function aiModelName(): string {
  return env.geminiModel();
}

interface StructuredRequest<T> {
  /** Fixed instructions (never mixed with document content). */
  system: string;
  /** User turn: task text + untrusted document parts. */
  parts: Part[];
  /** Strict schema the reply must satisfy. */
  schema: z.ZodType<T>;
  /** JSON Schema sent to Gemini to constrain generation. */
  jsonSchema: unknown;
  label: string;
}

const MAX_ATTEMPTS = 3;

export async function generateStructured<T>(req: StructuredRequest<T>): Promise<{ data: T; model: string }> {
  const ai = getClient();
  const model = aiModelName();
  let lastError: AiError | undefined;

  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
    try {
      const res = await ai.models.generateContent({
        model,
        contents: [{ role: "user", parts: req.parts }],
        config: {
          systemInstruction: req.system,
          responseMimeType: "application/json",
          responseJsonSchema: req.jsonSchema,
          temperature: 0,
        },
      });

      const blockReason = res.promptFeedback?.blockReason;
      if (blockReason) throw new AiError("blocked", AI_ERROR_MESSAGE.blocked);
      const text = res.text;
      if (!text) throw new AiError("malformed_response", AI_ERROR_MESSAGE.malformed_response, true);

      let json: unknown;
      try {
        json = JSON.parse(text);
      } catch {
        throw new AiError("malformed_response", AI_ERROR_MESSAGE.malformed_response, true);
      }
      const parsed = req.schema.safeParse(json);
      if (!parsed.success) {
        console.warn(`[ai:${req.label}] response failed validation`, parsed.error.issues.slice(0, 5));
        throw new AiError("malformed_response", AI_ERROR_MESSAGE.malformed_response, true);
      }
      return { data: parsed.data, model };
    } catch (err) {
      lastError = toAiError(err);
      console.warn(`[ai:${req.label}] attempt ${attempt}/${MAX_ATTEMPTS} failed: ${lastError.code}`);
      // Malformed output is retried once at most; config/blocked errors never.
      const allowRetry = lastError.retryable && (lastError.code !== "malformed_response" || attempt < 2);
      if (!allowRetry || attempt === MAX_ATTEMPTS) break;
      await sleep(backoffMs(attempt, lastError.code));
    }
  }
  throw lastError ?? new AiError("unknown", AI_ERROR_MESSAGE.unknown);
}

function toAiError(err: unknown): AiError {
  if (err instanceof AiError) return err;
  if (err instanceof ApiError) {
    const s = err.status;
    if (s === 429) return new AiError("rate_limited", AI_ERROR_MESSAGE.rate_limited, true);
    if (s === 408 || s === 504) return new AiError("timeout", AI_ERROR_MESSAGE.timeout, true);
    if (s === 500 || s === 502 || s === 503) return new AiError("unavailable", AI_ERROR_MESSAGE.unavailable, true);
    if (s === 401 || s === 403) return new AiError("not_configured", "The Gemini API key was rejected. Check GEMINI_API_KEY.");
    if (s === 400 || s === 404) return new AiError("invalid_request", AI_ERROR_MESSAGE.invalid_request);
    return new AiError("unknown", AI_ERROR_MESSAGE.unknown);
  }
  const name = (err as { name?: string })?.name;
  if (name === "AbortError" || name === "TimeoutError" || /timed? ?out/i.test(String((err as Error)?.message))) {
    return new AiError("timeout", AI_ERROR_MESSAGE.timeout, true);
  }
  if (err instanceof TypeError) return new AiError("unavailable", AI_ERROR_MESSAGE.unavailable, true); // network failure
  return new AiError("unknown", AI_ERROR_MESSAGE.unknown);
}

function backoffMs(attempt: number, code: AiErrorCode): number {
  const base = code === "rate_limited" ? 4000 : 1000;
  const jitter = Math.random() * 400;
  return testFetch ? 1 : base * 2 ** (attempt - 1) + jitter;
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
