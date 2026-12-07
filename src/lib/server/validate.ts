import "server-only";

export function validateSameOrigin(request: Request): boolean {
  const origin = request.headers.get("origin");
  if (!origin) return true; // Stateless API clients may omit Origin; no cookie auth is used.
  try { return new URL(origin).host === new URL(request.url).host; }
  catch { return false; }
}

export class BodyLimitError extends Error {
  constructor() { super("Request body too large"); this.name = "BodyLimitError"; }
}

export async function readJsonBody(request: Request, maxBytes = 100_000): Promise<unknown> {
  const length = Number(request.headers.get("content-length") ?? 0);
  if (Number.isFinite(length) && length > maxBytes) throw new BodyLimitError();
  if (!request.body) throw new Error("Missing request body");
  const reader = request.body.getReader();
  const decoder = new TextDecoder();
  let text = "";
  let bytes = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      bytes += value.byteLength;
      if (bytes > maxBytes) { await reader.cancel(); throw new BodyLimitError(); }
      text += decoder.decode(value, { stream: true });
    }
    text += decoder.decode();
  } finally {
    reader.releaseLock();
  }
  return JSON.parse(text) as unknown;
}
