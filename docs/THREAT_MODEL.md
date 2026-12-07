# PromptShield threat model (v1)

## Assets
- System/developer instructions and protected conversation context
- Credentials and private information available to connected tools/providers
- Tool invocation authority and provider API credentials
- Prompt/request metadata and audit event integrity

## Trust boundaries
1. Browser to Next.js API routes
2. API route to deterministic detector and policy engine
3. Gateway to configured external LLM provider
4. Provider output back through output scanning before release
5. Application process to local SQLite telemetry store

## Threat categories covered by the baseline
Direct instruction override, safety bypass, hidden prompt extraction, credential-exfiltration requests, role/authority manipulation, unauthorized tool use, indirect injection patterns, context manipulation, multi-turn persistence, selected encoded/Unicode obfuscation, and selected secret-shaped output patterns.

## Controls implemented
- Server-side Zod validation and request-size caps
- Same-origin rejection when an Origin header is present
- Per-process rate limiting
- Server-only provider configuration and no browser-exposed API keys
- Policy enforcement before provider invocation
- Output scanning before the provider response is returned
- Security response headers
- SQLite event telemetry without raw prompts or evidence snippets
- Parameter-free SQL statements and prepared statements

## Known gaps / production work
- Rules are heuristic and can miss novel, multilingual, contextual, or adaptive attacks.
- The synthetic benchmark is not a substitute for independent red-team testing or a diverse real-world holdout dataset.
- Authentication, user/tenant isolation, roles, audit-log signing, distributed rate limiting, and a managed database are not included in this local MVP.
- The local SQLite file is not appropriate for ephemeral serverless storage or multi-region production.
- Provider tool calls are not implemented; this version sends only a user message to an OpenAI-compatible chat-completions endpoint.
- Output scanning catches selected secret-shaped patterns and configured canary text is not yet wired into the detector. Add canary-specific tests before relying on it.
- Policy decisions are not legal/compliance certifications.
