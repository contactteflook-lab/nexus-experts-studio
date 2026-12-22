"use client";

import { useActionState, useEffect, useState } from "react";
import { Trash2 } from "lucide-react";
import { removeItem } from "@/lib/actions";
import { Dialog } from "./dialog";

export function DeleteButton({ kind, id, title, expert, after }: {
  kind: "experts" | "documents" | "chats"; id: string; title: string; expert?: string; after?: () => void;
}) {
  const [open, setOpen] = useState(false);
  return <>
    <button type="button" className="icon-button danger-icon" aria-label={`Delete ${title}`}
      title={`Delete ${title}`} onClick={() => setOpen(true)}><Trash2 size={17} /></button>
    {open && <DeleteDialog kind={kind} id={id} expert={expert} title={title}
      close={() => setOpen(false)} after={after} />}
  </>;
}

function DeleteDialog({ kind, id, title, expert, close, after }: {
  kind: "experts" | "documents" | "chats"; id: string; title: string; expert?: string; close: () => void; after?: () => void;
}) {
  const [state, action, pending] = useActionState(removeItem, {});
  useEffect(() => { if (state.success) { close(); after?.(); } }, [state.success, close, after]);
  return <Dialog title={`Delete ${title}?`} close={close}>
    <form className="stack" action={action}>
      <input type="hidden" name="kind" value={kind} />
      <input type="hidden" name="id" value={id} />
      {expert && <input type="hidden" name="expert" value={expert} />}
      <p className="muted">{kind === "experts" ? "This also deletes the expert’s conversations and their feedback." :
        kind === "chats" ? "This deletes the conversation, its messages, and their feedback." : "This deletes the extracted text and embeddings for this source."}</p>
      {state.error && <p className="form-error" role="alert">{state.error}</p>}
      <div className="dialog-footer"><button type="button" className="button" onClick={close}>Cancel</button>
        <button className="button danger" disabled={pending}>{pending ? "Deleting…" : "Delete"}</button></div>
    </form>
  </Dialog>;
}
