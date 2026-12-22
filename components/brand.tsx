import { Orbit } from "lucide-react";

export function Brand({ studio = true }: { studio?: boolean }) {
  return <div className="brand">
    <span className="brand-mark"><Orbit size={22} strokeWidth={1.8} /></span>
    <span>Nexus{studio && <small>Experts Studio</small>}</span>
  </div>;
}
