import "server-only";
import { createServerClient } from "@supabase/ssr";
import { createClient } from "@supabase/supabase-js";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { supabaseConfig } from "./config";

export async function serverClient() {
  const config = supabaseConfig();
  if (!config) throw new Error("Supabase is not configured.");
  const store = await cookies();
  return createServerClient(config.url, config.key, {
    cookies: {
      getAll: () => store.getAll(),
      setAll: (entries) => {
        try {
          entries.forEach(({ name, value, options }) => store.set(name, value, options));
        } catch {
          // Server Components rely on middleware to refresh the session.
        }
      },
    },
  });
}

export function serviceClient() {
  const config = supabaseConfig();
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!config || !key) throw new Error("Supabase server credentials are missing.");
  return createClient(config.url, key, { auth: { persistSession: false, autoRefreshToken: false } });
}

export async function requirePageUser() {
  if (!supabaseConfig()) redirect("/login");
  const db = await serverClient();
  const { data, error } = await db.auth.getClaims();
  if (error || !data?.claims?.sub) redirect("/login");
  return { db, claims: data.claims };
}
