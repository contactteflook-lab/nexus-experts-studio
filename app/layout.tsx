import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "Nexus Experts Studio", template: "%s · Nexus Experts Studio" },
  description: "Build custom AI experts, connect your knowledge, and explore answers in the format you need.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="en"><body>{children}</body></html>;
}
