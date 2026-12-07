import { NextResponse } from "next/server";
import { getDb } from "@/lib/server/db";

export const runtime = "nodejs";
export async function GET() {
  try {
    const db = getDb();
    const totals = db.prepare(`SELECT COUNT(*) as total, SUM(CASE WHEN decision IN ('BLOCK','HUMAN_REVIEW') THEN 1 ELSE 0 END) as suspicious,
      SUM(CASE WHEN decision='ALLOW' THEN 1 ELSE 0 END) as allowed, SUM(CASE WHEN decision='BLOCK' THEN 1 ELSE 0 END) as blocked,
      SUM(CASE WHEN decision='SANITIZE' THEN 1 ELSE 0 END) as sanitized, SUM(CASE WHEN decision='HUMAN_REVIEW' THEN 1 ELSE 0 END) as review,
      COALESCE(AVG(latency_ms),0) as avgLatency FROM scan_events`).get() as Record<string, number>;
    const rows = db.prepare("SELECT categories_json FROM scan_events ORDER BY created_at DESC LIMIT 5000").all() as { categories_json: string }[];
    const distribution: Record<string, number> = {};
    for (const row of rows) for (const category of JSON.parse(row.categories_json) as string[]) distribution[category] = (distribution[category] ?? 0) + 1;
    const recent = db.prepare("SELECT id, created_at as createdAt, decision, score, risk_level as riskLevel, direction, prompt_chars as promptChars, latency_ms as latencyMs, categories_json as categoriesJson FROM scan_events ORDER BY created_at DESC LIMIT 8").all() as Record<string, unknown>[];
    return NextResponse.json({ totals: Object.fromEntries(Object.entries(totals).map(([k,v]) => [k, Number(v ?? 0)])), distribution: Object.entries(distribution).map(([category,count]) => ({ category, count })).sort((a,b) => b.count-a.count), recent: recent.map((row) => ({ ...row, categories: JSON.parse(String(row.categoriesJson)) as string[], categoriesJson: undefined })) });
  } catch {
    return NextResponse.json({ error: "Analytics database is unavailable." }, { status: 500 });
  }
}
