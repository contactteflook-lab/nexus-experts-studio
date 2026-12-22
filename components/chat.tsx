"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { ArrowUp, BarChart3, ChevronDown, GitFork, ImagePlus, Lightbulb, LoaderCircle, Plus, Sparkles, Table2, Text, X } from "lucide-react";
import { apiErrorMessage, apiResult } from "@/lib/client";
import { formatLabels, formats, MAX_QUESTION, type ChatSummary, type Expert, type Format, type Message } from "@/lib/contracts";
import { compressImageUpload, IMAGE_INPUT_TYPES } from "@/lib/image-upload";
import { Answer } from "./answer";
import { DeleteButton } from "./item-actions";

const formatIcons = { text: Text, mindmap: GitFork, table: Table2, graph: BarChart3, examples: Lightbulb };

export function Chat({ expert, chatId, conversations, initialMessages, hasOlder }: {
  expert: Expert; chatId?: string; conversations: ChatSummary[]; initialMessages: Message[]; hasOlder: boolean;
}) {
  const router = useRouter();
  const [messages, setMessages] = useState(initialMessages);
  const [older, setOlder] = useState(hasOlder);
  const [loadingHistory, setLoadingHistory] = useState(false);
  const [question, setQuestion] = useState("");
  const [image, setImage] = useState<{ file: File; name: string } | null>(null);
  const [compressing, setCompressing] = useState(false);
  const [format, setFormat] = useState<Format>(initialMessages.findLast(({ role }) => role === "assistant")?.format ?? "text");
  const [sending, setSending] = useState(false);
  const [openingChat, setOpeningChat] = useState(false);
  const [error, setError] = useState("");
  const imageInput = useRef<HTMLInputElement>(null);
  const form = useRef<HTMLFormElement>(null);
  const bottom = useRef<HTMLDivElement>(null);
  const details = useRef<HTMLDetailsElement>(null);
  const base = `/chat/${expert.id}`;
  const latest = messages.at(-1)?.id;
  const busy = sending || openingChat;
  const canSend = !busy && !compressing && Boolean(question.trim() || image);

  useEffect(() => {
    if (latest || sending) bottom.current?.scrollIntoView({ block: "end" });
  }, [latest, sending]);

  async function attachImage(file: File) {
    if (busy || compressing) return;
    setCompressing(true);
    setError("");
    try {
      setImage({ file: await compressImageUpload(file), name: file.name });
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "The image could not be compressed.");
    } finally {
      setCompressing(false);
    }
  }

  async function send(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!canSend) return;
    setSending(true);
    setError("");
    try {
      const body = new FormData();
      body.set("expertId", expert.id);
      if (chatId) body.set("chatId", chatId);
      body.set("format", format);
      body.set("question", question.trim());
      if (image) body.set("image", image.file);
      const result = await apiResult<{ chatId: string; messages: Message[] }>("/api/chat", body);
      setMessages((history) => [...history, ...result.messages.slice().sort((a, b) => a.seq - b.seq)]);
      setQuestion("");
      setImage(null);
      if (!chatId) {
        setOpeningChat(true);
        router.replace(`${base}?chat=${result.chatId}`);
      }
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "The message could not be sent.");
    } finally {
      setSending(false);
    }
  }

  async function loadOlder() {
    if (!chatId || loadingHistory || !messages.length) return;
    setLoadingHistory(true);
    setError("");
    try {
      const params = new URLSearchParams({ chatId, before: String(messages[0].seq) });
      const result = await fetch(`/api/chat?${params}`, { cache: "no-store" });
      if (!result.ok) {
        throw new Error(apiErrorMessage(await result.json().catch(() => null), "Older messages could not be loaded."));
      }
      const page: { messages: Message[]; hasOlder: boolean } = await result.json();
      setMessages((current) => [...page.messages, ...current]);
      setOlder(page.hasOlder);
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "Older messages could not be loaded.");
    } finally {
      setLoadingHistory(false);
    }
  }

  return <div className="chat-page">
    <header className="chat-header">
      <div className="chat-title"><span className="tile-icon"><Sparkles size={21} /></span><div><h1>{expert.name}</h1>
        {expert.description && <p>{expert.description}</p>}</div></div>
      <div className="chat-header-actions">
        {chatId && <DeleteButton kind="chats" id={chatId} expert={expert.id} title="conversation" />}
        <details ref={details} className="chat-history">
          <summary className="button">History <ChevronDown size={15} /></summary>
          <div className="history-menu">{conversations.length ? conversations.map((chat) =>
            <Link key={chat.id} href={`${base}?chat=${chat.id}`} aria-current={chat.id === chatId ? "page" : undefined}
              onClick={() => { if (details.current) details.current.open = false; }}>{chat.title}</Link>)
            : <span className="muted">No conversations yet</span>}</div>
        </details>
        <Link href={base} className="button"><Plus size={17} /> New chat</Link>
      </div>
    </header>
    <div className="chat-thread">
      {!messages.length && <div className="chat-welcome">
        <span className="tile-icon"><Sparkles size={27} /></span><h2>Chat with {expert.name}</h2>
        <p>Ask a question, attach an image, or pick a response format to get started.</p>
      </div>}
      {older && <button className="button older-button" type="button" disabled={loadingHistory} onClick={loadOlder}>
        {loadingHistory ? "Loading…" : "Load older messages"}
      </button>}
      {messages.map((message) => message.role === "assistant" ?
        <article key={message.id} className="chat-message assistant-message">
          <div className="message-author"><Sparkles size={16} /> {expert.name}</div>
          <Answer message={message} />
        </article> : <article key={message.id} className="chat-message user-message">
          <div className="message-author">You</div>
          {message.content !== "📎" || !message.image_text ? <p dir="auto">{message.content}</p> : null}
          {message.image_text && <details className="image-transcript"><summary>Image transcript</summary><p dir="auto">{message.image_text}</p></details>}
        </article>)}
      {sending && <div className="thinking" role="status"><LoaderCircle size={17} className="animate-spin" /> {expert.name} is preparing a response…</div>}
      <div ref={bottom} />
    </div>
    <div className="composer-wrap">
      {error && <p className="form-error" role="alert">{error}</p>}
      <form ref={form} className="composer" onSubmit={send}>
        {compressing && <div className="attachment" role="status">
          <LoaderCircle size={15} className="animate-spin" aria-hidden="true" /> Compressing...
        </div>}
        {image && <div className="attachment"><ImagePlus size={15} /><span>{image.name}</span>
          <button type="button" disabled={busy} className="icon-button" aria-label="Remove image" onClick={() => setImage(null)}><X size={15} /></button>
        </div>}
        <textarea aria-label="Message" placeholder={`Message ${expert.name}…`} dir="auto" rows={2}
          maxLength={MAX_QUESTION} value={question} onChange={(event) => setQuestion(event.target.value)} disabled={busy}
          onKeyDown={(event) => {
            if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
              event.preventDefault();
              form.current?.requestSubmit();
            }
          }} />
        <input type="file" hidden ref={imageInput} accept={IMAGE_INPUT_TYPES} onChange={(event) => {
          const file = event.target.files?.[0];
          event.target.value = "";
          if (file) void attachImage(file);
        }} />
        <div className="composer-actions">
          <button type="button" className="icon-button" disabled={busy || compressing} onClick={() => imageInput.current?.click()}
            aria-label="Attach image" title="Attach image"><ImagePlus size={20} /></button>
          <div className="format-picker" aria-label="Response format">{formats.map((value) => {
            const Icon = formatIcons[value];
            return <button key={value} type="button" disabled={busy} className="feedback-button"
              aria-pressed={format === value} onClick={() => setFormat(value)}><Icon size={15} />{formatLabels[value]}</button>;
          })}</div>
          <button className="button primary send-button" aria-label="Send message" title="Send message" disabled={!canSend}>
            <ArrowUp size={20} />
          </button>
        </div>
      </form>
    </div>
  </div>;
}
