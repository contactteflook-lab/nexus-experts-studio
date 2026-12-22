import { z } from "zod";
import { apiUser, endpoint, readForm, RequestError, response, takeAiCall } from "@/lib/api";
import { formats, MAX_IMAGE, MAX_QUESTION, messageFields, uuid } from "@/lib/contracts";
import { errorDiagnostics, optionalLookup } from "@/lib/diagnostics";
import { extractImage } from "@/lib/documents";
import { embed, generateReply } from "@/lib/gemini";
import { loadHistory } from "@/lib/history";
import { serviceClient } from "@/lib/supabase/server";

export const runtime = "nodejs";
export const maxDuration = 90;

const query = z.object({
  expertId: uuid,
  chatId: uuid.optional(),
  format: z.enum(formats),
  question: z.string().trim().max(MAX_QUESTION),
});

function chatError(error: unknown) {
  const diagnostics = errorDiagnostics(error);
  console.error("/api/chat request failed", diagnostics);
  const status = error instanceof RequestError ? error.status : 500;
  const message = error instanceof RequestError
    ? diagnostics.message : "The request could not be completed. Please try again.";
  if (process.env.NODE_ENV !== "development") return response({ error: message }, status);
  return response({
    error: diagnostics.message.replace(/\s+/g, " ").slice(0, 240),
    code: diagnostics.code ?? `HTTP_${diagnostics.status ?? status}`,
  }, status);
}

export const GET = endpoint(async (request) => {
  const { db } = await apiUser();
  const params = new URL(request.url).searchParams;
  const chatId = uuid.safeParse(params.get("chatId"));
  const before = z.coerce.number().int().positive().safeParse(params.get("before"));
  if (!chatId.success || !before.success) throw new RequestError("Invalid history request.");
  const { data, error } = await db.from("chats").select("id").eq("id", chatId.data).maybeSingle();
  if (error) throw error;
  if (!data) throw new RequestError("Conversation unavailable.", 404);
  return response(await loadHistory(db, chatId.data, before.data));
}, chatError);

export const POST = endpoint(async (request) => {
  const { db, user } = await apiUser();
  // Leave room for multipart framing and the UTF-8 question above the image cap.
  const form = await readForm(request, MAX_IMAGE + 48_000);
  let image = form.get("image");
  form.delete("image");
  const parsed = query.safeParse({
    expertId: form.get("expertId"),
    chatId: form.get("chatId") ?? undefined,
    format: form.get("format"),
    question: form.get("question") ?? "",
  });
  if (!parsed.success || (!parsed.data.question && !(image instanceof File))) {
    throw new RequestError("Provide a message or image and a valid expert.");
  }
  const { expertId, chatId, format, question } = parsed.data;
  const [expert, hasKnowledge, feedback, chat] = await Promise.all([
    db.from("experts").select("instructions").eq("id", expertId).maybeSingle(),
    optionalLookup("/api/chat document assignment lookup failed", async () => {
      const { data, error } = await db.from("document_experts").select("document_id").eq("expert_id", expertId).limit(1)
        .abortSignal(AbortSignal.timeout(5_000));
      if (error) throw error;
      return Boolean(data?.length);
    }, false),
    optionalLookup("/api/chat recent_expert_feedback failed", async () => {
      const { data, error } = await db.rpc("recent_expert_feedback", { p_expert: expertId })
        .abortSignal(AbortSignal.timeout(5_000));
      if (error) throw error;
      return data ?? [];
    }, []),
    chatId ? db.from("chats").select("id").eq("id", chatId).eq("expert_id", expertId).maybeSingle() : null,
  ]);
  const lookupError = expert.error ?? chat?.error;
  if (lookupError) throw lookupError;
  if (!expert.data || (chatId && !chat?.data)) throw new RequestError("Expert or conversation unavailable.", 404);

  const history = chatId
    ? await db.from("messages").select("seq,role,content,image_text").eq("chat_id", chatId).order("seq", { ascending: false }).limit(12)
    : null;
  if (history?.error) throw history.error;
  await takeAiCall(user);
  const imageText = image instanceof File ? await extractImage(image) : null;
  image = null;
  const previous = history?.data ?? [];
  const priorQuestion = previous.find((message) => message.role === "user");
  const references = hasKnowledge ? await optionalLookup("/api/chat knowledge retrieval failed", async () => {
    const retrieval = [question, imageText?.slice(0, 1600), priorQuestion?.content.slice(0, 1000)].filter(Boolean).join("\n");
    const [vector] = await embed([`task: question answering | query: ${retrieval}`], AbortSignal.timeout(10_000));
    const matches = await db.rpc("match_knowledge_chunks", { p_expert: expertId, p_query: vector, p_limit: 6 })
      .abortSignal(AbortSignal.timeout(5_000));
    if (matches.error) throw matches.error;
    return ((matches.data ?? []) as { title: string; content: string }[]).map(({ title, content }, index) => ({
      id: index + 1, title, content,
    }));
  }, []) : [];
  const displayQuestion = question || "📎";
  const reply = await generateReply(format, expert.data.instructions, {
    conversation: previous.slice().reverse().map(({ role, content, image_text }) => ({
      role, content: content.slice(0, 3000), imageText: image_text?.slice(0, 1400),
    })),
    feedback,
    references,
    currentMessage: question,
    currentImageText: imageText,
  }, references.map(({ title }) => title));

  const saved = await serviceClient().rpc("save_turn", {
    p_user: user, p_expert: expertId, p_chat: chatId ?? null, p_expected_seq: previous[0]?.seq ?? null,
    p_question: displayQuestion, p_image_text: imageText, p_format: format, p_answer: reply.answer,
    p_payload: reply.payload, p_sources: reply.sources,
  }).select(messageFields);
  if (saved.error?.code === "40001") throw new RequestError("This conversation changed. Reload before sending again.", 409);
  if (saved.error?.code === "P0001") throw new RequestError("Conversation capacity reached. Delete an old conversation and try again.", 409);
  if (saved.error) throw saved.error;
  if (!Array.isArray(saved.data) || saved.data.length !== 2) throw new Error("Expected two saved messages.");
  return response({ chatId: saved.data[0].chat_id, messages: saved.data });
}, chatError);
