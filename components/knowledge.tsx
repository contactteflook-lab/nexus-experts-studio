"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useActionState, useEffect, useState, type FormEvent } from "react";
import { BookOpen, FileText, Image, LoaderCircle, Plus, Search, SlidersHorizontal, StickyNote, Upload } from "lucide-react";
import { updateAssignments } from "@/lib/actions";
import { apiResult } from "@/lib/client";
import { MAX_FILE, MAX_NOTE } from "@/lib/contracts";
import { compressImageUpload, IMAGE_INPUT_TYPES, isUploadImage } from "@/lib/image-upload";
import { Dialog } from "./dialog";
import { DeleteButton } from "./item-actions";

type Assignee = { id: string; name: string };
export type Source = {
  id: string; title: string; kind: string; created_at: string; document_experts: { expert_id: string }[];
};

const sourceDate = new Intl.DateTimeFormat("en", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });

export function Knowledge({ experts, sources }: { experts: Assignee[]; sources: Source[] }) {
  const [modal, setModal] = useState<"add" | Source | null>(null);
  const [query, setQuery] = useState("");
  const byId = new Map(experts.map((expert) => [expert.id, expert.name]));
  const shown = sources.filter((source) => source.title.toLowerCase().includes(query.trim().toLowerCase()));
  return <div className="page-shell">
    <header className="page-header">
      <div><div className="eyebrow"><span className="status-dot" /> EXPERTS STUDIO</div><h1>Knowledge base</h1></div>
      <button className="button primary" disabled={!experts.length} onClick={() => setModal("add")}><Plus size={18} /> Add source</button>
    </header>
    <p className="page-description">Add documents, images, and notes your experts can reference in conversations.</p>
    <div className="section-title knowledge-toolbar"><h2>Sources <span>{sources.length}</span></h2>
      {sources.length > 0 && <label className="search"><Search size={17} /><input type="search" aria-label="Search sources"
        placeholder="Search sources" value={query} onChange={(event) => setQuery(event.target.value)} /></label>}
    </div>
    {shown.length ? <div className="source-list">{shown.map((source) => {
      const Icon = source.kind === "image" ? Image : source.kind === "note" ? StickyNote : FileText;
      return <article key={source.id} className="source-row">
        <span className="tile-icon"><Icon size={20} /></span>
        <div className="source-info"><h3>{source.title}</h3><p>{source.kind.toUpperCase()} · {sourceDate.format(new Date(source.created_at))}</p></div>
        <div className="source-tags">
          {source.document_experts.length ? source.document_experts.map(({ expert_id }) =>
            <span key={expert_id} className="tag">{byId.get(expert_id) ?? "Expert"}</span>) : <span className="muted">Unassigned</span>}
        </div>
        <div className="row-actions">
          <button className="icon-button" disabled={!experts.length} aria-label={`Assign experts for ${source.title}`} title="Assign experts"
            onClick={() => setModal(source)}><SlidersHorizontal size={17} /></button>
          <DeleteButton kind="documents" id={source.id} title={source.title} />
        </div>
      </article>;
    })}</div> : <div className="empty-state">
      <span className="tile-icon"><BookOpen size={24} /></span>
      <h3>{sources.length ? "No matching sources" : "No sources yet"}</h3>
      {!sources.length && <><p>{experts.length ? "Upload a file or write a note, then choose which experts can use it." : "Create an expert before adding a knowledge source."}</p>
        {experts.length ? <button className="button" onClick={() => setModal("add")}><Upload size={17} /> Add source</button>
          : <Link href="/dashboard" className="button">Go to experts</Link>}</>}
    </div>}
    {modal === "add" && <AddSource experts={experts} close={() => setModal(null)} />}
    {modal && modal !== "add" && <Assignment source={modal} experts={experts} close={() => setModal(null)} />}
  </div>;
}

function ExpertChoices({ experts, selected = [] }: { experts: Assignee[]; selected?: string[] }) {
  return <fieldset className="choices"><legend>Experts with access</legend>
    <div>{experts.map(({ id, name }) => <label key={id} className="checkbox-label">
      <input type="checkbox" name="expertId" value={id} defaultChecked={selected.includes(id)} />{name}
    </label>)}</div>
  </fieldset>;
}

function AddSource({ experts, close }: { experts: Assignee[]; close: () => void }) {
  const router = useRouter();
  const [mode, setMode] = useState<"file" | "note">("file");
  const [phase, setPhase] = useState<"compressing" | "indexing" | null>(null);
  const [error, setError] = useState("");
  const busy = phase !== null;
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const body = new FormData(event.currentTarget);
    if (!body.getAll("expertId").length) { setError("Select at least one expert."); return; }
    setError("");
    try {
      const file = body.get("file");
      if (file instanceof File) {
        if (isUploadImage(file)) {
          setPhase("compressing");
          body.set("file", await compressImageUpload(file));
          if (!body.get("title")) body.set("title", file.name);
        } else if (file.size > MAX_FILE) {
          throw new Error("Choose a file under 4 MB.");
        }
      }
      setPhase("indexing");
      await apiResult("/api/documents/upload", body);
      router.refresh();
      close();
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "Upload failed.");
    } finally {
      setPhase(null);
    }
  }
  return <Dialog title="Add a knowledge source" close={busy ? () => {} : close}>
    <form className="stack" onSubmit={submit}>
      <div className="segmented">
        <button type="button" aria-pressed={mode === "file"} disabled={busy} onClick={() => setMode("file")}><Upload size={16} /> Upload file</button>
        <button type="button" aria-pressed={mode === "note"} disabled={busy} onClick={() => setMode("note")}><StickyNote size={16} /> Write note</button>
      </div>
      <label>Title<input name="title" maxLength={180} required={mode === "note"} placeholder={mode === "file" ? "Defaults to the file name" : "Name this note"} /></label>
      {mode === "file" ? <label>File<input name="file" type="file" accept={`.pdf,.docx,.txt,${IMAGE_INPUT_TYPES}`} disabled={busy} required />
        <small>PDF, DOCX, TXT, JPG, JFIF, PNG, WebP, or HEIC/HEIF. Documents up to 4 MB.</small></label>
        : <label>Note<textarea name="note" rows={6} required maxLength={MAX_NOTE} placeholder="Write or paste your reference text." /></label>}
      <ExpertChoices experts={experts} selected={experts.length === 1 ? [experts[0].id] : []} />
      {error && <p className="form-error" role="alert">{error}</p>}
      <div className="dialog-footer"><button type="button" className="button" onClick={close} disabled={busy}>Cancel</button>
        <button className="button primary" disabled={busy}>{busy && <LoaderCircle size={17} className="animate-spin" aria-hidden="true" />}
          <span role="status">{phase === "compressing" ? "Compressing..." : phase === "indexing" ? "Indexing…" : "Add source"}</span></button></div>
    </form>
  </Dialog>;
}

function Assignment({ source, experts, close }: { source: Source; experts: Assignee[]; close: () => void }) {
  const [state, action, pending] = useActionState(updateAssignments, {});
  useEffect(() => { if (state.success) close(); }, [state.success, close]);
  return <Dialog title="Manage expert access" close={close}>
    <form action={action} className="stack">
      <input type="hidden" name="id" value={source.id} />
      <p className="muted">{source.title}</p>
      <ExpertChoices experts={experts} selected={source.document_experts.map(({ expert_id }) => expert_id)} />
      {state.error && <p className="form-error" role="alert">{state.error}</p>}
      <div className="dialog-footer"><button type="button" className="button" onClick={close}>Cancel</button>
        <button className="button primary" disabled={pending}>{pending ? "Saving…" : "Save access"}</button></div>
    </form>
  </Dialog>;
}
