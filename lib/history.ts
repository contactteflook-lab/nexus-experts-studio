import type { SupabaseClient } from "@supabase/supabase-js";
import { messageFields, type Feedback, type Message } from "./contracts";
import { optionalLookup } from "./diagnostics";

export async function loadHistory(db: SupabaseClient, chatId: string, before?: number) {
  const query = db.from("messages").select(messageFields).eq("chat_id", chatId)
    .order("seq", { ascending: false }).limit(31);
  if (before !== undefined) query.lt("seq", before);
  const page = await query;
  if (page.error) throw page.error;

  const messages = (page.data as Message[]).slice(0, 30).reverse();
  const assistantIds = messages.filter(({ role }) => role === "assistant").map(({ id }) => id);
  if (assistantIds.length) {
    const feedback = await optionalLookup("Chat history evaluation lookup failed", async () => {
      const { data, error } = await db.from("evaluations").select("message_id,rating,note").in("message_id", assistantIds)
        .abortSignal(AbortSignal.timeout(5_000));
      if (error) throw error;
      return data ?? [];
    }, []);
    const byId = new Map<string, Feedback>(feedback.map(({ message_id, rating, note }) => [message_id, { rating, note }]));
    messages.forEach((message) => { message.feedback = byId.get(message.id); });
  }
  return { messages, hasOlder: page.data.length > 30 };
}
