import { Knowledge } from "@/components/knowledge";
import { requirePageUser } from "@/lib/supabase/server";

export const metadata = { title: "Knowledge base" };

export default async function KnowledgePage() {
  const { db } = await requirePageUser();
  const [experts, sources] = await Promise.all([
    db.from("experts").select("id,name").order("name"),
    db.from("documents").select("id,title,kind,created_at,document_experts(expert_id)").order("created_at", { ascending: false }),
  ]);
  const error = experts.error ?? sources.error;
  if (error) throw error;
  return <Knowledge experts={experts.data ?? []} sources={sources.data ?? []} />;
}
