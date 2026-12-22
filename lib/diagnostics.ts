import "server-only";
import { ApiError } from "@google/genai";

type ErrorFields = { status?: number | string; code?: number | string; message?: string; details?: unknown };

function redact(value: string) {
  const apiKey = process.env.GEMINI_API_KEY;
  const redacted = apiKey ? value.replaceAll(apiKey, "[redacted]") : value;
  return redacted.replace(/AIza[\w-]{35}/g, "[redacted]");
}

export function errorDiagnostics(error: unknown) {
  const fields = error && typeof error === "object" ? error as ErrorFields : {};
  let provider: ErrorFields | undefined;
  if (error instanceof ApiError) {
    // The SDK stores Google's JSON error envelope in Error.message.
    try { provider = JSON.parse(error.message)?.error; } catch { /* Plain-text SDK error. */ }
  }
  const message = provider?.message ?? fields.message ?? (typeof error === "string" ? error : "Unknown error");
  const details = provider?.details ?? fields.details;
  const code = provider?.status ?? fields.code;
  let safeDetails: string | null = null;
  if (details != null) {
    try {
      safeDetails = redact(JSON.stringify(details, (_, value: unknown) =>
        typeof value === "string" ? redact(value) : value) ?? "").slice(0, 4000);
    } catch { safeDetails = "[unserializable details]"; }
  }
  return {
    status: typeof fields.status === "string" ? redact(fields.status) :
      typeof fields.status === "number" ? fields.status : null,
    code: typeof code === "string" || typeof code === "number" ? redact(String(code)) : undefined,
    message: redact(typeof message === "string" ? message : "Unknown error").slice(0, 1000),
    details: safeDetails,
  };
}

export async function optionalLookup<T>(operation: string, read: () => PromiseLike<T>, fallback: T): Promise<T> {
  try { return await read(); }
  catch (error) {
    console.warn(operation, errorDiagnostics(error));
    return fallback;
  }
}
