"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { expertSelection, uuid } from "./contracts";
import { supabaseConfig } from "./supabase/config";
import { requirePageUser, serverClient, serviceClient } from "./supabase/server";

export type ActionState = { error?: string; notice?: string; success?: boolean };

export async function authenticate(_: ActionState, form: FormData): Promise<ActionState> {
  if (!supabaseConfig()) return { error: "Add your Supabase URL and anon key to .env.local to get started." };
  const data = z.object({ email: z.email(), password: z.string().min(8).max(72) }).safeParse({
    email: String(form.get("email") ?? "").trim(), password: form.get("password"),
  });
  if (!data.success) return { error: "Enter a valid email and a password of 8 to 72 characters." };
  const db = await serverClient();
  if (form.get("mode") === "signup") {
    const origin = (await headers()).get("origin");
    const { data: account, error } = await db.auth.signUp({
      ...data.data, options: { emailRedirectTo: origin ? new URL("/auth/confirm", origin).href : undefined },
    });
    if (error) return { error: error.message };
    if (!account.session) return { notice: "Check your inbox for the confirmation link, then return here to sign in." };
  } else {
    const { error } = await db.auth.signInWithPassword(data.data);
    if (error) return { error: error.message };
  }
  redirect("/dashboard");
}

export async function signOut() {
  const db = await serverClient();
  const { error } = await db.auth.signOut({ scope: "local" });
  if (error) throw error;
  redirect("/login");
}

export async function saveExpert(_: ActionState, form: FormData): Promise<ActionState> {
  const fields = z.object({
    id: uuid.optional(),
    name: z.string().trim().min(1).max(70),
    description: z.string().trim().max(240),
    instructions: z.string().trim().min(1).max(6000),
  }).safeParse({
    id: form.get("id") ?? undefined, name: form.get("name"),
    description: form.get("description"), instructions: form.get("instructions"),
  });
  if (!fields.success) return { error: "Give the expert a name and instructions within the stated limits." };
  const { db } = await requirePageUser();
  const { id, ...values } = fields.data;
  const query = id ? db.from("experts").update(values).eq("id", id) : db.from("experts").insert(values);
  const { data, error } = await query.select("id").maybeSingle();
  if (error || !data) return { error: "The expert could not be saved. Try again." };
  revalidatePath("/dashboard");
  revalidatePath("/knowledge");
  if (id) revalidatePath(`/chat/${id}`);
  return { success: true };
}

export async function updateAssignments(_: ActionState, form: FormData): Promise<ActionState> {
  const id = uuid.safeParse(form.get("id"));
  const experts = expertSelection.safeParse(form.getAll("expertId"));
  if (!id.success || !experts.success) return { error: "Select at least one expert." };
  const { claims } = await requirePageUser();
  const { error } = await serviceClient().rpc("set_document_experts", {
    p_user: claims.sub, p_document: id.data, p_experts: experts.data,
  });
  if (error) return { error: "The source permissions could not be updated. Refresh and try again." };
  revalidatePath("/knowledge");
  return { success: true };
}

export async function removeItem(_: ActionState, form: FormData): Promise<ActionState> {
  const parsed = z.object({
    kind: z.enum(["experts", "documents", "chats"]), id: uuid, expert: uuid.optional(),
  }).safeParse({ kind: form.get("kind"), id: form.get("id"), expert: form.get("expert") ?? undefined });
  if (!parsed.success) return { error: "Invalid selection." };
  const { db } = await requirePageUser();
  const { kind, id, expert } = parsed.data;
  const { data, error } = await db.from(kind).delete().eq("id", id).select("id").maybeSingle();
  if (error || !data) return { error: "This item could not be deleted. Refresh and try again." };
  revalidatePath("/dashboard");
  revalidatePath("/knowledge");
  if (kind === "chats" && expert) redirect(`/chat/${expert}`);
  return { success: true };
}
