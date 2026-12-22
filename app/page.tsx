import { redirect } from "next/navigation";
import { supabaseConfig } from "@/lib/supabase/config";
import { serverClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export default async function Home() {
  if (supabaseConfig()) {
    const db = await serverClient();
    const { data } = await db.auth.getClaims();
    if (data?.claims?.sub) redirect("/dashboard");
  }
  redirect("/login");
}
