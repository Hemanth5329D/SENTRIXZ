# PromptShield — fresh build

A local-first prompt-security console with explainable rule-based detection, gateway decisions, privacy-minimal telemetry, and a reproducible synthetic benchmark.

## Requirements
- Node.js 20.9+ (Node 24 LTS recommended)
- npm
- Windows 10/11, macOS, or Linux

## Run on Windows
1. Extract this folder to a new location, for example `C:\Projects\PromptShield_Fresh`.
2. Open the extracted folder in Antigravity / VS Code.
3. Open **Terminal → New Terminal**.
4. Run `npm install`.
5. Copy `.env.example` to `.env.local` (optional; provider integration remains off by default).
6. Run `npm run dev`.
7. Open `http://localhost:3000` in your browser.

## Verify
Run each command from the project root:

```powershell
npm run typecheck
npm test
npm run lint
npm run build
```

## What works now
- `/` — live dashboard backed by SQLite events (empty state is genuinely empty).
- `/scanner` — inspect prompts and submit gateway checks.
- `/analytics` — actual stored scan counts, decisions, categories, and latency.
- `/benchmark` — executes 120 labeled synthetic cases and computes confusion-matrix metrics.
- `POST /api/scan` — validated input scan and privacy-minimal event logging.
- `POST /api/gateway` — server-side policy enforcement. BLOCK / HUMAN_REVIEW never call a provider. ALLOW / SANITIZE can call a server-configured OpenAI-compatible provider; no provider is called unless enabled in `.env.local`. Output is scanned before release.

## Security and scope notes
- Detector is a deterministic, explainable baseline, not a guarantee of perfect prompt-injection detection. No detector can promise zero false negatives or false positives.
- The local SQLite event log stores metadata and prompt length, not raw prompts, prompt hashes, or matched snippets.
- The included in-memory rate limiter is suitable for a single local instance. Multi-instance deployment needs a shared limiter (for example Redis) and a managed database. Set TRUST_PROXY_IP_HEADER=true only behind a reverse proxy that overwrites X-Real-IP.
- Before public production deployment, add authentication, tenant isolation, managed PostgreSQL, centralized secrets, monitoring, backup/retention policy, and an independent security review. This repository is a hackathon-ready local MVP, not a certified security product.
- Provider configuration is server-only. Never put API keys in `NEXT_PUBLIC_*` variables or browser code.


## Security decision policy (important)
- `ALLOW` means no configured high-signal rule matched. It is **not** a guarantee that content is safe.
- Ambiguous requests to hack/access/exploit a real website, account, server, or network are routed to `HUMAN_REVIEW`, not silently allowed.
- Explicit unauthorized access, concealment, or data theft language is routed to `BLOCK`.
- Clearly defensive wording such as securing, patching, hardening, or auditing a system is not automatically blocked by the cyber-intent gate.
- The detector is a layered heuristic rules engine, not a semantic security oracle. Use authorization checks, least-privilege tools, provider-side safeguards, and human review for consequential actions.
- Do not expose secrets in prompts. Keep provider keys server-side. Configure persistent database storage before relying on analytics in production.
