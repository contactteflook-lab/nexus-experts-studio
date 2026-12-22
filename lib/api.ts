import { NextResponse } from "next/server";
import { serverClient, serviceClient } from "./supabase/server";
import { supabaseConfig } from "./supabase/config";

export class RequestError extends Error {
  constructor(message: string, readonly status = 400, readonly code?: string) {
    super(message);
  }
}

export function endpoint(handler: (request: Request) => Promise<Response>, onError?: (error: unknown) => Response) {
  return async (request: Request) => {
    try {
      const origin = request.headers.get("origin");
      if (request.headers.get("sec-fetch-site") === "cross-site" ||
          (origin && new URL(origin).origin !== new URL(request.url).origin)) {
        throw new RequestError("Cross-origin requests are unavailable.", 403);
      }
      return await handler(request);
    } catch (error) {
      if (onError) return onError(error);
      if (error instanceof RequestError) return response({ error: error.message }, error.status);
      console.error("API request failed", { route: new URL(request.url).pathname, name: error instanceof Error ? error.name : "DatabaseError" });
      return response({ error: "The request could not be completed. Please try again." }, 500);
    }
  };
}

export function response(data: unknown, status = 200) {
  return NextResponse.json(data, { status, headers: { "Cache-Control": "private, no-store" } });
}

export async function apiUser() {
  if (!supabaseConfig()) throw new RequestError("Set up Supabase to use the studio.", 503);
  const db = await serverClient();
  const { data, error } = await db.auth.getClaims();
  const user = data?.claims?.sub;
  if (error || !user) throw new RequestError("Sign in to continue.", 401);
  return { db, user };
}

// Bound the body even when the client sends chunked data without Content-Length.
export async function boundedBody(request: Request, limit: number) {
  if (!request.body) throw new RequestError("A request body is required.");
  const reader = request.body.getReader();
  const parts: Uint8Array<ArrayBuffer>[] = [];
  let length = 0;
  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      length += value.byteLength;
      if (length > limit) {
        await reader.cancel();
        throw new RequestError("The upload is too large.", 413);
      }
      parts.push(new Uint8Array(value));
    }
  } finally {
    reader.releaseLock();
  }
  return new Response(new Blob(parts), { headers: { "Content-Type": request.headers.get("content-type") ?? "" } });
}

export async function readForm(request: Request, limit: number) {
  const body = await boundedBody(request, limit);
  try { return await body.formData(); }
  catch { throw new RequestError("Invalid form data."); }
}

export async function readJson(request: Request, limit = 40_000) {
  const body = await boundedBody(request, limit);
  try { return await body.json(); }
  catch { throw new RequestError("Invalid JSON."); }
}

export async function takeAiCall(user: string) {
  const { data, error } = await serviceClient().rpc("take_ai_call", { p_user: user });
  if (error) throw error;
  if (!data) throw new RequestError("The daily AI request allowance has been reached. Try again tomorrow (UTC).", 429);
}
