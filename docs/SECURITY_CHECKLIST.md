# Security validation checklist

- [x] Request schema validation, bounded prompt/context lengths, and streaming body-size cap
- [x] Prepared SQL statements
- [x] Raw prompt text and prompt hashes excluded from persisted telemetry
- [x] Server-only provider credentials
- [x] Provider invocation blocked for BLOCK and HUMAN_REVIEW
- [x] Output scan before provider response release
- [x] Basic security headers
- [x] Same-origin rejection when Origin is present
- [x] Per-process rate limit (single-instance only; proxy IP is trusted only when explicitly configured)
- [ ] Authentication and authorization
- [ ] Tenant isolation and per-user quotas
- [ ] Distributed rate limiting for multiple app instances
- [ ] Managed database, backups, retention/deletion admin workflow
- [ ] Signed/append-only audit trail
- [ ] Dependency vulnerability audit in CI
- [ ] Independent external penetration test
- [ ] Expanded multilingual and adversarial holdout benchmark

This checklist is evidence of implementation scope, not a certification.
