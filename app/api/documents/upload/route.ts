import { z } from "zod";
import { apiUser, endpoint, readForm, RequestError, response, takeAiCall } from "@/lib/api";
import { expertSelection, MAX_FILE, MAX_NOTE } from "@/lib/contracts";
import { chunkText, extractFile } from "@/lib/documents";
import { embed } from "@/lib/gemini";
import { serviceClient } from "@/lib/supabase/server";

export const runtime = "nodejs";
export const maxDuration = 60;

export const POST = endpoint(async (request) => {
  const { db, user } = await apiUser();
  // Allow multipart framing above the document cap while staying below Vercel's 4.5 MB limit.
  const form = await readForm(request, MAX_FILE + 128_000);
  let upload = form.get("file");
  form.delete("file");
  const fields = z.object({
    title: z.string().trim().min(1).max(180),
    experts: expertSelection,
    note: z.string().trim().max(MAX_NOTE),
  }).safeParse({
    title: form.get("title") || (upload instanceof File ? upload.name : ""),
    experts: form.getAll("expertId"),
    note: form.get("note") ?? "",
  });
  if (!fields.success || Boolean(fields.data.note) === (upload instanceof File)) {
    throw new RequestError("Provide one file or note, a title, and at least one expert.");
  }
  const { title, experts, note } = fields.data;
  const assigned = await db.from("experts").select("id").in("id", experts);
  if (assigned.error) throw assigned.error;
  if (assigned.data.length !== experts.length) throw new RequestError("One or more experts are unavailable.", 404);

  await takeAiCall(user);
  const source = upload instanceof File ? await extractFile(upload) : { kind: "note", text: note };
  upload = null;
  const chunks = chunkText(source.text);
  const stored: { content: string; embedding: string }[] = [];
  for (let offset = 0; offset < chunks.length; offset += 24) {
    const batch = chunks.slice(offset, offset + 24);
    const vectors = await embed(batch.map((content) => `title: ${title} | text: ${content}`));
    stored.push(...batch.map((content, index) => ({ content, embedding: vectors[index] })));
  }
  const { data, error } = await serviceClient().rpc("ingest_document", {
    p_user: user, p_title: title, p_kind: source.kind, p_experts: experts, p_chunks: stored,
  });
  if (error?.code === "P0001") throw new RequestError("Knowledge capacity reached. Remove a source before adding more.", 409);
  if (error?.code === "22023" || error?.code === "23503") throw new RequestError("An assigned expert was removed. Refresh and try again.", 409);
  if (error) throw error;
  return response({ id: data }, 201);
});
