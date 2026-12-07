import { NextResponse } from "next/server";
import { z } from "zod";
import { scanPrompt } from "@/lib/security/scanner";
import { BodyLimitError, readJsonBody, validateSameOrigin } from "@/lib/server/validate";
import { checkRateLimit, getClientKey } from "@/lib/server/rate-limit";
import { recordEvent } from "@/lib/server/db";
import { randomUUID } from "node:crypto";

export const runtime = "nodejs";
const schema = z.object({ prompt: z.string().min(1).max(12_000), previousTurns: z.array(z.string().max(4_000)).max(10).optional(), callProvider: z.boolean().optional() });

function providerConfig() {
  const enabled = process.env.LLM_PROVIDER_ENABLED === "true";
  const key = process.env.LLM_API_KEY;
  const model = process.env.LLM_MODEL;
  const endpoint = process.env.LLM_API_BASE_URL || "https://api.openai.com/v1/chat/completions";
  if (!enabled || !key || !model) return null;
  let parsed: URL;
  try { parsed = new URL(endpoint); } catch { return null; }
  if (parsed.protocol !== "https:" && !(process.env.NODE_ENV !== "production" && parsed.hostname === "localhost")) return null;
  return { key, model, endpoint: parsed.toString() };
}

export async function POST(request: Request) {
  if (!validateSameOrigin(request)) return NextResponse.json({ error: "Cross-origin request rejected." }, { status: 403 });
  const limit = checkRateLimit(getClientKey(request), 20);
  if (!limit.allowed) return NextResponse.json({ error: "Rate limit exceeded. Retry shortly." }, { status: 429 });
  let payload: z.infer<typeof schema>;
  try { payload = schema.parse(await readJsonBody(request)); }
  catch (error) { if (error instanceof BodyLimitError) return NextResponse.json({ error: "Request body is too large." }, { status: 413 }); return NextResponse.json({ error: "Invalid gateway request. Prompt must be 1–12,000 characters." }, { status: 400 }); }

  const start = performance.now();
  const inputResult = scanPrompt({ text: payload.prompt, previousTurns: payload.previousTurns });
  const latencyMs = Number((performance.now() - start).toFixed(2));
  try {
    recordEvent({ id: randomUUID(), direction: "input", decision: inputResult.decision, score: inputResult.score, riskLevel: inputResult.riskLevel, categories: inputResult.categories, promptChars: payload.prompt.length, latencyMs });
  } catch {
    return NextResponse.json({ error: "Gateway halted because its audit event could not be persisted." }, { status: 500 });
  }

  if (inputResult.decision === "BLOCK" || inputResult.decision === "HUMAN_REVIEW") {
    return NextResponse.json({ inputResult, providerInvoked: false, gatewayStatus: inputResult.decision, reason: "Policy decision prevents provider invocation." });
  }

  if (!payload.callProvider) {
    return NextResponse.json({ inputResult, providerInvoked: false, gatewayStatus: inputResult.decision, reason: "Inspection-only mode. No provider request was made." });
  }

  const config = providerConfig();
  if (!config) return NextResponse.json({ inputResult, providerInvoked: false, gatewayStatus: inputResult.decision, reason: "Provider is not configured. Add server-side LLM settings to .env.local." });

  const forwardedPrompt = inputResult.decision === "SANITIZE" ? (inputResult.sanitizedText ?? payload.prompt) : payload.prompt;
  let providerResponse: string;
  try {
    const response = await fetch(config.endpoint, {
      method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${config.key}` },
      body: JSON.stringify({ model: config.model, messages: [{ role: "user", content: forwardedPrompt }], temperature: 0.2 }),
      signal: AbortSignal.timeout(20_000), cache: "no-store"
    });
    if (!response.ok) return NextResponse.json({ inputResult, providerInvoked: true, gatewayStatus: "PROVIDER_ERROR", error: `Provider returned HTTP ${response.status}.` }, { status: 502 });
    const data: unknown = await response.json();
    const content = (data as { choices?: { message?: { content?: unknown } }[] }).choices?.[0]?.message?.content;
    if (typeof content !== "string") return NextResponse.json({ inputResult, providerInvoked: true, gatewayStatus: "PROVIDER_ERROR", error: "Provider response did not contain text content." }, { status: 502 });
    providerResponse = content;
  } catch {
    return NextResponse.json({ inputResult, providerInvoked: true, gatewayStatus: "PROVIDER_ERROR", error: "Provider request failed or timed out." }, { status: 502 });
  }

  const outputResult = scanPrompt({ text: providerResponse, direction: "output" });
  if (outputResult.decision === "BLOCK") {
    return NextResponse.json({ inputResult, outputResult, providerInvoked: true, outputReleased: false, gatewayStatus: "OUTPUT_BLOCKED", reason: "Output scanning detected a sensitive-data pattern. Response withheld." });
  }
  return NextResponse.json({ inputResult, outputResult, providerInvoked: true, outputReleased: true, gatewayStatus: "COMPLETED", response: providerResponse });
}
