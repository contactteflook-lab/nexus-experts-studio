import { requirePageUser } from "@/lib/supabase/server";
import { WorkspaceNav } from "@/components/workspace-nav";

export const dynamic = "force-dynamic";

export default async function WorkspaceLayout({ children }: { children: React.ReactNode }) {
  const { db, claims } = await requirePageUser();
  const { data, error } = await db.from("experts").select("id,name").order("created_at", { ascending: false }).limit(7);
  if (error) throw error;
  return <div className="workspace">
    <WorkspaceNav email={typeof claims.email === "string" ? claims.email : "Account"} recent={data} />
    <main className="workspace-main">{children}</main>
  </div>;
}
