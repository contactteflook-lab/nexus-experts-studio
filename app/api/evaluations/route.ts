import { apiUser, endpoint, readJson, RequestError, response } from "@/lib/api";
import { evaluation } from "@/lib/contracts";

export const POST = endpoint(async (request) => {
  const { db, user } = await apiUser();
  const parsed = evaluation.safeParse(await readJson(request, 12_000));
  if (!parsed.success) throw new RequestError("Choose a valid rating and add a note for Remarque.");
  const { messageId, rating, note } = parsed.data;
  const { error } = await db.from("evaluations").upsert({
    message_id: messageId, user_id: user, rating, note: note ?? null, updated_at: new Date().toISOString(),
  });
  if (error?.code === "23503") throw new RequestError("Assistant message unavailable.", 404);
  if (error) throw error;
  return response({ rating, note: note ?? null });
});
