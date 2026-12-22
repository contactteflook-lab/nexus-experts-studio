import { Experts } from "@/components/experts";
import { expertFields } from "@/lib/contracts";
import { requirePageUser } from "@/lib/supabase/server";

export const metadata = { title: "Experts" };

export default async function Dashboard() {
  const { db } = await requirePageUser();
  const [experts, chats, sources] = await Promise.all([
    db.from("experts").select(expertFields).order("created_at", { ascending: false }),
    db.from("chats").select("id", { count: "exact", head: true }),
    db.from("documents").select("id", { count: "exact", head: true }),
  ]);
  const error = experts.error ?? chats.error ?? sources.error;
  if (error) throw error;
  return <Experts experts={experts.data ?? []} chats={chats.count ?? 0} sources={sources.count ?? 0} />;
}
