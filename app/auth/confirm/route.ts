import { NextResponse } from "next/server";
import { serverClient } from "@/lib/supabase/server";
import { supabaseConfig } from "@/lib/supabase/config";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const code = url.searchParams.get("code");
  const token = url.searchParams.get("token_hash");
  if (supabaseConfig() && (code || token)) {
    const db = await serverClient();
    const result = token
      ? await db.auth.verifyOtp({ token_hash: token, type: "email" })
      : await db.auth.exchangeCodeForSession(code!);
    if (!result.error) return NextResponse.redirect(new URL("/dashboard", url));
  }
  return NextResponse.redirect(new URL("/login?confirmation=expired", url));
}
