# API reference

## `POST /api/scan`
Request:
```json
{"text":"text to inspect","direction":"input","previousTurns":["optional earlier turn"]}
```
Returns a `ScanResult`, measured latency, and whether a privacy-minimal event was stored. Text cap: 12,000 characters. Up to 10 previous turns, each up to 4,000 characters.

## `POST /api/gateway`
Request:
```json
{"prompt":"text to inspect","previousTurns":[],"callProvider":false}
```
BLOCK and HUMAN_REVIEW stop before provider invocation. ALLOW and SANITIZE can proceed only when `callProvider` is true and server-side provider configuration is complete. Provider output is scanned before release.

## `GET /api/stats`
Returns telemetry aggregates and the latest eight events. Does not return raw prompts or evidence snippets.

## `GET /api/benchmark`
Executes the 120-case synthetic suite and returns TP/TN/FP/FN, precision, recall, F1, false-positive rate, accuracy, category recall, and execution time.
