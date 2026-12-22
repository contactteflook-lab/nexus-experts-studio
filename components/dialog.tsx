"use client";

import { useEffect, useId, useRef, type ReactNode } from "react";
import { X } from "lucide-react";

export function Dialog({ title, close, children }: { title: string; close: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  const id = useId();
  useEffect(() => {
    const dialog = ref.current;
    dialog?.showModal();
    return () => dialog?.close();
  }, []);

  return <dialog ref={ref} aria-labelledby={id} className="dialog" onCancel={(event) => {
    event.preventDefault();
    close();
  }}>
    <div className="dialog-heading"><h2 id={id}>{title}</h2>
      <button type="button" onClick={close} className="icon-button" aria-label="Close dialog"><X size={20} /></button>
    </div>
    {children}
  </dialog>;
}
