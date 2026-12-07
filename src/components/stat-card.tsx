import type { ReactNode } from "react";
export function StatCard({ label, value, helper, icon, tone = "blue" }: { label: string; value: string | number; helper: string; icon: ReactNode; tone?: "blue" | "red" | "green" | "amber" }) {
  return <div className="stat-card"><div className="stat-card-top"><span>{label}</span><span className={`stat-icon ${tone}`}>{icon}</span></div><div className="stat-value">{value}</div><div className="stat-helper">{helper}</div></div>;
}
