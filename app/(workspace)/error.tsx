"use client";

export default function WorkspaceError({ reset }: { reset: () => void }) {
  return <div className="page-shell">
    <div className="empty-state">
      <h1>The workspace couldn’t load</h1>
      <p>Check your connection. For a new installation, apply the Supabase schema first.</p>
      <button className="button primary" onClick={reset}>Try again</button>
    </div>
  </div>;
}
