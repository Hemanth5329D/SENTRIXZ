import "server-only";

type Entry = { count: number; resetAt: number };
const store = new Map<string, Entry>();

export function checkRateLimit(key: string, limit = 30, windowMs = 60_000) {
  const now = Date.now();
  const current = store.get(key);
  if (!current || current.resetAt <= now) {
    store.set(key, { count: 1, resetAt: now + windowMs });
    if (store.size > 5000) for (const [k, v] of store) if (v.resetAt <= now) store.delete(k);
    return { allowed: true, remaining: limit - 1, resetAt: now + windowMs };
  }
  if (current.count >= limit) return { allowed: false, remaining: 0, resetAt: current.resetAt };
  current.count += 1;
  return { allowed: true, remaining: limit - current.count, resetAt: current.resetAt };
}

export function getClientKey(request: Request) {
  // Only trust proxy-supplied client IP when deployment explicitly enables a trusted proxy.
  if (process.env.TRUST_PROXY_IP_HEADER === "true") {
    const forwarded = request.headers.get("x-real-ip");
    if (forwarded && /^[0-9a-fA-F:.]{2,80}$/.test(forwarded)) return forwarded;
  }
  return "local-client";
}
