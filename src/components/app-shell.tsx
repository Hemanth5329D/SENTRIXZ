"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { ShieldCheck, LayoutDashboard, ScanSearch, ChartNoAxesCombined, FlaskConical, Activity, ExternalLink } from "lucide-react";
import type { ReactNode } from "react";

const nav = [
  { href: "/", label: "Overview", icon: LayoutDashboard },
  { href: "/scanner", label: "Prompt scanner", icon: ScanSearch },
  { href: "/analytics", label: "Analytics", icon: ChartNoAxesCombined },
  { href: "/benchmark", label: "Red-team benchmark", icon: FlaskConical }
];

export function AppShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  return <div className="app-frame">
    <aside className="sidebar">
      <Link href="/" className="brand"><span className="brand-mark"><ShieldCheck size={22} /></span><span><strong>PromptShield</strong><small>SECURITY CONSOLE</small></span></Link>
      <div className="workspace-label">WORKSPACE</div>
      <nav className="side-nav" aria-label="Main navigation">
        {nav.map((item) => {
          const Icon = item.icon;
          const active = pathname === item.href || (item.href !== "/" && pathname.startsWith(item.href));
          return <Link key={item.href} href={item.href} className={`nav-link ${active ? "active" : ""}`}><Icon size={18} /><span>{item.label}</span>{active && <i />}</Link>;
        })}
      </nav>
      <div className="sidebar-bottom">
        <div className="engine-status"><span className="live-dot" /><div><b>Local engine online</b><small>Ruleset v1.0.0</small></div></div>
        <div className="sidebar-note">Prompts are analyzed on your server. Raw prompt text is not stored in telemetry.</div>
      </div>
    </aside>
    <main className="main-area">
      <header className="topbar"><div><span className="crumb-muted">Workspace</span><span className="crumb-slash">/</span><span className="crumb-current">{nav.find((n) => n.href === pathname)?.label ?? (pathname === "/" ? "Overview" : "PromptShield")}</span></div><div className="topbar-right"><span className="privacy-pill"><ShieldCheck size={14} /> Privacy-first analysis</span><span className="avatar">PS</span></div></header>
      <div className="page-wrap">{children}</div>
      <footer className="footer"><span><Activity size={13} /> PromptShield analysis engine</span><span>Deterministic baseline · No perfect-detection claims</span><a href="https://nextjs.org/docs" target="_blank" rel="noreferrer">Built with Next.js <ExternalLink size={12} /></a></footer>
    </main>
  </div>;
}
