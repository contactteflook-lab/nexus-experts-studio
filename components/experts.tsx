"use client";

import Link from "next/link";
import { useActionState, useEffect, useState } from "react";
import { ArrowRight, Bot, Brain, Compass, Pencil, Plus, Shapes, Sparkles } from "lucide-react";
import { saveExpert } from "@/lib/actions";
import type { Expert } from "@/lib/contracts";
import { Dialog } from "./dialog";
import { DeleteButton } from "./item-actions";

const expertIcons = [Sparkles, Compass, Brain, Shapes];

export function Experts({ experts, chats, sources }: { experts: Expert[]; chats: number; sources: number }) {
  const [editing, setEditing] = useState<Expert | "create" | null>(null);
  return <div className="page-shell">
    <header className="page-header">
      <div><div className="eyebrow"><span className="status-dot" /> EXPERTS STUDIO</div><h1>Expert workspace</h1></div>
      <button className="button primary" onClick={() => setEditing("create")}><Plus size={18} /> New expert</button>
    </header>
    <section className="workspace-banner">
      <div className="orbit-art" aria-hidden="true"><i /><i /><i /><i /><span /><span /><span /></div>
      <div className="banner-content"><h2>Build an expert for your work.</h2>
        <p>Set its instructions, connect your sources, and choose how it answers.</p>
        <Link href="/knowledge" className="banner-link">Manage knowledge <ArrowRight size={16} /></Link>
      </div>
    </section>
    <div className="stats" aria-label="Workspace totals">
      <div><strong>{experts.length}</strong><span>Experts</span></div>
      <div><strong>{sources}</strong><span>Knowledge sources</span></div>
      <div><strong>{chats}</strong><span>Conversations</span></div>
    </div>
    <section className="section">
      <div className="section-title"><h2>Your experts</h2></div>
      {experts.length ? <div className="expert-grid">{experts.map((expert, index) => {
        const Icon = expertIcons[index % expertIcons.length];
        return <article className="expert-card" key={expert.id}>
          <div className="card-top"><span className={`tile-icon tone-${index % 4}`}><Icon size={21} /></span>
            <div className="row-actions">
              <button className="icon-button" aria-label={`Edit ${expert.name}`} title="Edit expert" onClick={() => setEditing(expert)}><Pencil size={16} /></button>
              <DeleteButton kind="experts" id={expert.id} title={expert.name} />
            </div>
          </div>
          <h3>{expert.name}</h3><p>{expert.description || "Custom AI expert"}</p>
          <Link className="card-link" href={`/chat/${expert.id}`}>Open chat <ArrowRight size={16} /></Link>
        </article>;
      })}</div> : <div className="empty-state">
        <span className="tile-icon"><Bot size={24} /></span><h3>Create your first expert</h3>
        <p>Define a role and instructions. Then start a conversation or add sources to guide its answers.</p>
        <button className="button" onClick={() => setEditing("create")}><Plus size={17} /> New expert</button>
      </div>}
    </section>
    {editing && <ExpertForm expert={editing === "create" ? null : editing} close={() => setEditing(null)} />}
  </div>;
}

function ExpertForm({ expert, close }: { expert: Expert | null; close: () => void }) {
  const [state, action, pending] = useActionState(saveExpert, {});
  useEffect(() => { if (state.success) close(); }, [state.success, close]);
  return <Dialog title={expert ? "Edit expert" : "New expert"} close={close}>
    <form action={action} className="stack">
      {expert && <input type="hidden" name="id" value={expert.id} />}
      <label>Name<input name="name" maxLength={70} defaultValue={expert?.name} placeholder="e.g. Research partner" required /></label>
      <label>Description<input name="description" maxLength={240} defaultValue={expert?.description} placeholder="What does this expert help you do?" /></label>
      <label>Instructions<textarea name="instructions" rows={6} maxLength={6000} defaultValue={expert?.instructions}
        placeholder="Describe its role, priorities, and how you want it to answer." required /></label>
      {state.error && <p className="form-error" role="alert">{state.error}</p>}
      <div className="dialog-footer"><button type="button" className="button" onClick={close}>Cancel</button>
        <button className="button primary" disabled={pending}>{pending ? "Saving…" : "Save expert"}</button></div>
    </form>
  </Dialog>;
}
