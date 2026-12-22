import { BookOpen, GitFork, Sparkles } from "lucide-react";
import { AuthForm } from "@/components/auth-form";
import { Brand } from "@/components/brand";
import { supabaseConfig } from "@/lib/supabase/config";

export const metadata = { title: "Sign in" };

export default async function Login({ searchParams }: { searchParams: Promise<{ confirmation?: string }> }) {
  const { confirmation } = await searchParams;
  return <main className="login-layout">
    <aside className="login-aside">
      <Brand />
      <div className="orbit-art" aria-hidden="true"><i /><i /><i /><i /><span /><span /><span /></div>
      <div className="login-story">
        <h2>Expertise,<br />on your terms.</h2>
        <p>Build AI experts around your work. Give them your sources, get answers you can explore, and refine them with feedback.</p>
        <div className="login-features"><span><Sparkles size={15} /> Custom experts</span><span><BookOpen size={15} /> Your knowledge</span><span><GitFork size={15} /> Visual answers</span></div>
      </div>
    </aside>
    <div className="login-main"><AuthForm configured={Boolean(supabaseConfig())} expired={confirmation === "expired"} /></div>
  </main>;
}
