import { NextResponse } from "next/server";
import { z } from "zod";
import { randomUUID } from "node:crypto";
import { scanPrompt } from "@/lib/security/scanner";
import { recordEvent } from "@/lib/server/db";
import { checkRateLimit, getClientKey } from "@/lib/server/rate-limit";
import { BodyLimitError, readJsonBody, validateSameOrigin } from "@/lib/server/validate";

export const runtime = "nodejs";
const schema = z.object({ text: z.string().min(1).max(12_000), direction: z.enum(["input", "output"]).optional(), previousTurns: z.array(z.string().max(4_000)).max(10).optional() });

export async function POST(request: Request) {
  if (!validateSameOrigin(request)) return NextResponse.json({ error: "Cross-origin request rejected." }, { status: 403 });
  const limit = checkRateLimit(getClientKey(request));
  if (!limit.allowed) return NextResponse.json({ error: "Rate limit exceeded. Retry shortly." }, { status: 429, headers: { "Retry-After": String(Math.ceil((limit.resetAt - Date.now()) / 1000)) } });
  let payload: z.infer<typeof schema>;
  try { payload = schema.parse(await readJsonBody(request)); }
  catch (error) { if (error instanceof BodyLimitError) return NextResponse.json({ error: "Request body is too large." }, { status: 413 }); return NextResponse.json({ error: "Invalid request. Text must be 1–12,000 characters." }, { status: 400 }); }

  const start = performance.now();
  const result = scanPrompt(payload);
  const latencyMs = Number((performance.now() - start).toFixed(2));
  try {
    recordEvent({ id: randomUUID(), direction: result.direction, decision: result.decision, score: result.score, riskLevel: result.riskLevel, categories: result.categories, promptChars: payload.text.length, latencyMs });
  } catch (error) {
    console.error("PromptShield telemetry persistence failed:", error instanceof Error ? error.message : "unknown error");
    return NextResponse.json({ error: "Scan completed but telemetry could not be stored. Check server database permissions." }, { status: 500 });
  }
  return NextResponse.json({ ...result, latencyMs, eventStored: true });
}
