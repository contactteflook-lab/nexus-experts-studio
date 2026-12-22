"use client";

import dynamic from "next/dynamic";
import { useState, type FormEvent } from "react";
import { BookOpen, Check, CircleMinus, MessageSquare, X } from "lucide-react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import type { Feedback, Message, Rating } from "@/lib/contracts";
import { graph } from "@/lib/contracts";
import { apiResult } from "@/lib/client";
import { readMindMap } from "@/lib/mindmap";

const MindMap = dynamic(() => import("./visuals").then((module) => module.MindMapView), { ssr: false });
const Graph = dynamic(() => import("./visuals").then((module) => module.GraphView), { ssr: false });
const ratings = [
  { rating: "true", label: "True", icon: Check },
  { rating: "false", label: "False", icon: X },
  { rating: "ignore", label: "Ignore", icon: CircleMinus },
  { rating: "remarque", label: "Remarque", icon: MessageSquare },
] as const;

export function Answer({ message }: { message: Message }) {
  const map = message.format === "mindmap" ? readMindMap(message.payload) : null;
  const chart = message.format === "graph" ? graph.safeParse(message.payload) : null;
  return <>
    <div className="markdown" dir="auto"><ReactMarkdown remarkPlugins={[remarkGfm]} skipHtml
      components={{ img: ({ alt }) => alt ? <span>{alt}</span> : null,
        table: ({ children }) => <div className="table-scroll"><table>{children}</table></div> }}>
      {message.content}
    </ReactMarkdown></div>
    {map && <MindMap map={map} />}
    {chart?.success && <Graph data={chart.data} />}
    {message.sources.length > 0 && <div className="citations" aria-label="Sources">
      {message.sources.map((source) => <span className="tag" key={source}><BookOpen size={13} /> {source}</span>)}
    </div>}
    <Evaluation message={message} />
  </>;
}

function Evaluation({ message }: { message: Message }) {
  const [feedback, setFeedback] = useState(message.feedback);
  const [showNote, setShowNote] = useState(false);
  const [note, setNote] = useState(message.feedback?.note ?? "");
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  async function rate(rating: Rating, remark?: string) {
    if (pending) return;
    setPending(true);
    setError("");
    try {
      const saved = await apiResult<Feedback>("/api/evaluations",
        JSON.stringify({ messageId: message.id, rating, note: remark }), { "Content-Type": "application/json" });
      setFeedback(saved);
      setShowNote(false);
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "Feedback could not be saved.");
    } finally {
      setPending(false);
    }
  }
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!note.trim()) { setError("Enter a remark before saving."); return; }
    void rate("remarque", note.trim());
  }
  return <div className="evaluation">
    <div className="feedback-actions" aria-label="Evaluate answer">
      {ratings.map(({ rating, label, icon: Icon }) => <button key={rating} type="button"
        aria-pressed={feedback?.rating === rating} disabled={pending} className="feedback-button"
        onClick={() => rating === "remarque" ? setShowNote(!showNote) : void rate(rating)}>
        <Icon size={14} />{label}
      </button>)}
    </div>
    {showNote && <form className="stack note-form" onSubmit={submit}>
      <label>Remarque<textarea rows={3} maxLength={1500} value={note} onChange={(event) => setNote(event.target.value)}
        placeholder="What should this expert know for next time?" required /></label>
      <button className="button primary" disabled={pending}>Save remark</button>
    </form>}
    {error && <p className="form-error" role="alert">{error}</p>}
  </div>;
}
