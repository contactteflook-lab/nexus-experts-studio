import { notFound } from "next/navigation";
import { Chat } from "@/components/chat";
import { expertFields, uuid } from "@/lib/contracts";
import { loadHistory } from "@/lib/history";
import { requirePageUser } from "@/lib/supabase/server";

export const metadata = { title: "Chat" };

export default async function ChatPage({ params, searchParams }: {
  params: Promise<{ expertId: string }>;
  searchParams: Promise<{ chat?: string }>;
}) {
  const [{ expertId }, { chat }] = await Promise.all([params, searchParams]);
  if (!uuid.safeParse(expertId).success || (chat !== undefined && !uuid.safeParse(chat).success)) notFound();
  const { db } = await requirePageUser();
  const [expert, conversations] = await Promise.all([
    db.from("experts").select(expertFields).eq("id", expertId).maybeSingle(),
    db.from("chats").select("id,title").eq("expert_id", expertId).order("created_at", { ascending: false }),
  ]);
  const error = expert.error ?? conversations.error;
  if (error) throw error;
  if (!expert.data || (chat && !conversations.data?.some(({ id }) => id === chat))) notFound();
  const history = chat ? await loadHistory(db, chat) : { messages: [], hasOlder: false };
  return <Chat key={`${expertId}:${chat ?? ""}`} expert={expert.data} chatId={chat} conversations={conversations.data ?? []}
    initialMessages={history.messages} hasOlder={history.hasOlder} />;
}
