"use client";

import { useActionState, useState } from "react";
import { ArrowRight, Eye, EyeOff, LoaderCircle } from "lucide-react";
import { authenticate } from "@/lib/actions";

export function AuthForm({ configured, expired }: { configured: boolean; expired: boolean }) {
  const [mode, setMode] = useState<"login" | "signup">("login");
  return <section className="auth-content">
    <div className="eyebrow"><span className="status-dot" /> YOUR AI WORKSPACE</div>
    <h1>{mode === "login" ? "Welcome to Nexus." : "Create your account."}</h1>
    <p className="muted">{mode === "login" ? "Sign in to your Experts Studio." : "Set up your private workspace for custom AI experts."}</p>
    <div className="segmented auth-tabs" aria-label="Account access">
      <button type="button" aria-pressed={mode === "login"} onClick={() => setMode("login")}>Sign in</button>
      <button type="button" aria-pressed={mode === "signup"} onClick={() => setMode("signup")}>Create account</button>
    </div>
    <Credentials key={mode} mode={mode} />
    {expired && <p className="form-error" role="alert">That confirmation link expired or is invalid. Sign up again to request a fresh link.</p>}
    {!configured && <p className="setup-notice">Local setup required. Add your Supabase URL and anon key to <code>.env.local</code>.</p>}
  </section>;
}

function Credentials({ mode }: { mode: "login" | "signup" }) {
  const [state, action, pending] = useActionState(authenticate, {});
  const [visible, setVisible] = useState(false);
  return <form action={action} className="stack auth-form">
    <input type="hidden" name="mode" value={mode} />
    <label>Email address<input type="email" name="email" placeholder="you@example.com" autoComplete="email" required /></label>
    <label>Password
      <span className="password-field">
        <input type={visible ? "text" : "password"} name="password" minLength={8} maxLength={72} placeholder="Enter your password"
          autoComplete={mode === "login" ? "current-password" : "new-password"} required />
        <button type="button" className="icon-button" aria-label={visible ? "Hide password" : "Show password"} onClick={() => setVisible(!visible)}>
          {visible ? <EyeOff size={17} /> : <Eye size={17} />}
        </button>
      </span>
    </label>
    {state.error && <p className="form-error" role="alert">{state.error}</p>}
    {state.notice && <p className="setup-notice" role="status">{state.notice}</p>}
    <button className="button primary auth-submit" disabled={pending}>
      {mode === "login" ? "Sign in" : "Create account"}
      {pending ? <LoaderCircle size={17} className="animate-spin" /> : <ArrowRight size={18} />}
    </button>
  </form>;
}
