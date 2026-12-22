import { z } from "zod";

export const formats = ["text", "mindmap", "table", "graph", "examples"] as const;
export type Format = (typeof formats)[number];
export const formatLabels: Record<Format, string> = {
  text: "Text", mindmap: "Mind Map", table: "Table", graph: "Graph", examples: "Examples",
};
export const uuid = z.uuid();
export const expertSelection = z.array(uuid).min(1).max(40)
  .transform((ids) => [...new Set(ids)]);
export const evaluation = z.discriminatedUnion("rating", [
  z.object({ messageId: uuid, rating: z.enum(["true", "false", "ignore"]), note: z.null().optional() }),
  z.object({ messageId: uuid, rating: z.literal("remarque"), note: z.string().trim().min(1).max(1500) }),
]);
export type Rating = z.infer<typeof evaluation>["rating"];

export const mindMap = z.object({
  title: z.string().min(1).max(100),
  branches: z.array(z.object({
    label: z.string().min(1).max(100),
    children: z.array(z.string().min(1).max(115)).max(5),
  })).min(1).max(7),
});
export const graph = z.object({
  title: z.string().min(1).max(120),
  kind: z.enum(["bar", "line"]),
  unit: z.string().max(60),
  points: z.array(z.object({
    label: z.string().min(1).max(80),
    value: z.number().min(-1e15).max(1e15),
  })).min(1).max(30),
});

export type Expert = {
  id: string;
  name: string;
  description: string;
  instructions: string;
};
export const expertFields = "id,name,description,instructions";
export type ChatSummary = { id: string; title: string };
export type Feedback = { rating: Rating; note: string | null };
export type Message = {
  id: string;
  seq: number;
  chat_id: string;
  role: "user" | "assistant";
  content: string;
  image_text: string | null;
  format: Format;
  payload: unknown;
  sources: string[];
  feedback?: Feedback;
};
export const messageFields = "id,seq,chat_id,role,content,image_text,format,payload,sources";

export const MAX_FILE = 4_000_000;
export const MAX_IMAGE = 850_000;
export const MAX_NOTE = 40_000;
export const MAX_QUESTION = 6000;
