"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { BookOpen, LayoutGrid, LogOut, MessageSquare } from "lucide-react";
import { Brand } from "./brand";
import { signOut } from "@/lib/actions";

export function WorkspaceNav({ email, recent }: { email: string; recent: { id: string; name: string }[] }) {
  const path = usePathname();
  return <aside className="sidebar">
    <Link href="/dashboard" className="brand-link" aria-label="Nexus dashboard"><Brand /></Link>
    <nav aria-label="Workspace" className="workspace-nav">
      <Link href="/dashboard" aria-current={path === "/dashboard" ? "page" : undefined}><LayoutGrid size={18} /> Experts</Link>
      <Link href="/knowledge" aria-current={path === "/knowledge" ? "page" : undefined}><BookOpen size={18} /> Knowledge</Link>
    </nav>
    {recent.length > 0 && <div className="sidebar-experts">
      <div className="eyebrow">YOUR EXPERTS</div>
      {recent.map(({ id, name }) => <Link href={`/chat/${id}`} key={id}
        aria-current={path === `/chat/${id}` ? "page" : undefined}><MessageSquare size={16} /><span>{name}</span></Link>)}
    </div>}
    <div className="sidebar-account">
      <span className="account-avatar">{email.slice(0, 1).toUpperCase()}</span>
      <span className="account-email" title={email}>{email}</span>
      <form action={signOut}><button className="icon-button" aria-label="Sign out" title="Sign out"><LogOut size={17} /></button></form>
    </div>
  </aside>;
}
