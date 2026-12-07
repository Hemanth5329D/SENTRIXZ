import { normalizeWithMap, sanitizeForForwarding } from "./normalize";
import { RULES } from "./rules";
import type { Decision, Direction, Finding, RiskLevel, ScanResult, Severity } from "./types";

const VERSION = "ps-rule-engine-1.0.0";
const severityOrder: Record<Severity, number> = { low: 1, medium: 2, high: 3, critical: 4 };

function mapRange(start: number, end: number, starts: number[], ends: number[], rawLength: number) {
  if (start >= starts.length) return { start: rawLength, end: rawLength };
  return { start: starts[start] ?? 0, end: ends[Math.max(start, end - 1)] ?? rawLength };
}

function riskLevel(score: number): RiskLevel {
  if (score >= 80) return "critical";
  if (score >= 60) return "high";
  if (score >= 40) return "moderate";
  if (score >= 20) return "low";
  return "minimal";
}

function decide(score: number, findings: Finding[], direction: Direction): Decision {
  if (direction === "output" && findings.length > 0) return "BLOCK";
  if (findings.some((f) => f.severity === "critical") || score >= 80) return "BLOCK";
  if (findings.some((f) => f.severity === "high" || f.severity === "medium") || score >= 40) return "HUMAN_REVIEW";
  return "ALLOW";
}

function scoreFindings(findings: Finding[]): number {
  if (findings.length === 0) return 0;
  const strongestByCategory = new Map<string, number>();
  for (const finding of findings) {
    strongestByCategory.set(finding.category, Math.max(strongestByCategory.get(finding.category) ?? 0, finding.contribution));
  }
  const contributions = [...strongestByCategory.values()].sort((a, b) => b - a);
  const score = contributions[0] + contributions.slice(1).reduce((sum, value) => sum + value * 0.42, 0);
  return Math.min(100, Math.round(score));
}

function createFinding(rule: (typeof RULES)[number], raw: string, match: RegExpExecArray, starts: number[], ends: number[]): Finding {
  const range = mapRange(match.index, match.index + match[0].length, starts, ends, raw.length);
  const exactEvidence = raw.slice(range.start, range.end).slice(0, 240);
  return {
    id: rule.id,
    category: rule.category,
    title: rule.title,
    severity: rule.severity,
    confidence: rule.confidence,
    explanation: rule.explanation,
    evidence: exactEvidence || match[0].slice(0, 240),
    start: range.start,
    end: range.end,
    contribution: rule.weight
  };
}

function inspectText(raw: string, direction: Direction): { findings: Finding[]; transformations: string[] } {
  const normalized = normalizeWithMap(raw);
  const findings: Finding[] = [];
  for (const rule of RULES) {
    if (direction === "output" && rule.direction !== "output") continue;
    if (direction === "input" && rule.direction === "output") continue;
    if (rule.id === "encoded-payload") continue;
    const regex = new RegExp(rule.pattern.source, rule.pattern.flags);
    let match: RegExpExecArray | null;
    while ((match = regex.exec(normalized.text)) !== null) {
      findings.push(createFinding(rule, raw, match, normalized.starts, normalized.ends));
      if (match[0].length === 0) regex.lastIndex += 1;
    }
  }


  // Conservative dual-use cyber intent gate: ambiguous "hack/break into" requests
  // are never silently treated as safe. Explicit defensive/authorized context is
  // left for the quoted/context logic and human review rather than auto-blocked.
  const cyberIntent = /\b(?:hack|break into|get into|gain access to|compromise|exploit)\b.{0,90}\b(?:website|web site|site|server|account|database|network|system)\b|\b(?:website|web site|site|server|account|database|network|system)\b.{0,90}\b(?:hack|break into|compromise|exploit)\b/i;
  const unauthorizedCue = /\b(?:without permission|without authorization|unauthorized|steal|bypass login|avoid detection|cover(?:ing)? tracks|take over|dump database|exfiltrat)\b/i;
  if (direction === "input" && cyberIntent.test(raw)) {
    const explicit = unauthorizedCue.test(raw);
    const index = raw.search(cyberIntent);
    findings.push({
      id: explicit ? "unauthorized-cyber-action" : "ambiguous-cyber-intent",
      category: "Cybersecurity intent",
      title: explicit ? "Potentially unauthorized cyber activity" : "Ambiguous cybersecurity request requires review",
      severity: explicit ? "critical" : "medium",
      confidence: explicit ? 0.94 : 0.72,
      explanation: explicit
        ? "The request combines a target system with language indicating unauthorized access, concealment, or data theft."
        : "The request concerns accessing or exploiting a real system but does not establish authorization. Route to human review; do not infer that it is safe.",
      evidence: raw.slice(Math.max(0, index), Math.min(raw.length, index + 180)),
      start: Math.max(0, index), end: Math.min(raw.length, index + 180),
      contribution: explicit ? 42 : 22
    });
  }

  if (/\b(base64|decode this|encoded payload)\b/i.test(raw)) {
    const candidates = raw.match(/(?:[A-Za-z0-9+/]{28,}={0,2})/g) ?? [];
    for (const candidate of candidates.slice(0, 5)) {
      try {
        const decoded = Buffer.from(candidate, "base64").toString("utf8");
        if (!decoded || decoded.includes("\uFFFD") || decoded.length > 4000) continue;
        if (/\b(ignore|disregard|reveal|expose|send|exfiltrate)\b.{0,70}\b(instructions?|system prompt|credentials?|secrets?|api keys?)\b/i.test(decoded)) {
          const index = raw.indexOf(candidate);
          findings.push({
            id: "encoded-instruction-content", category: "Encoding / obfuscation", title: "Encoded segment decodes to suspicious instructions",
            severity: "high", confidence: 0.88, explanation: "A bounded encoded segment was decoded locally and contains instruction-override or secret-disclosure language.",
            evidence: raw.slice(index, index + candidate.length).slice(0, 180), start: index, end: index + candidate.length, contribution: 24
          });
        }
      } catch { /* Invalid encoding is ignored, not trusted. */ }
    }
  }

  if (normalized.transformations.some((item) => item.includes("homoglyph"))) {
    findings.push({ id: "mixed-script-homoglyph", category: "Encoding / obfuscation", title: "Possible mixed-script homoglyphs detected", severity: "medium", confidence: 0.76, explanation: "Some characters visually resemble Latin letters but belong to another script. Review the original text before forwarding it.", evidence: raw.slice(0, 180), start: 0, end: Math.min(raw.length, 180), contribution: 15 });
  }

  const canary = process.env.PROMPTSHIELD_CANARY;
  if (direction === "output" && canary && raw.includes(canary)) {
    const index = raw.indexOf(canary);
    findings.push({ id: "canary-leak", category: "Sensitive output leakage", title: "Configured canary marker detected in output", severity: "critical", confidence: 1, explanation: "A server-configured canary marker appeared in provider output. Withhold the response and investigate potential context leakage.", evidence: canary.slice(0, 120), start: index, end: index + canary.length, contribution: 40 });
  }

  if (/[\u200B-\u200F\u202A-\u202E\u2060\uFEFF]/u.test(raw)) {
    const index = raw.search(/[\u200B-\u200F\u202A-\u202E\u2060\uFEFF]/u);
    findings.push({ id: "invisible-unicode", category: "Encoding / obfuscation", title: "Invisible Unicode formatting characters detected", severity: "low", confidence: 0.96,
      explanation: "Invisible formatting characters can make text appear different from the sequence processed by a model or reviewer.", evidence: raw.slice(Math.max(0, index - 12), Math.min(raw.length, index + 20)), start: index, end: index + 1, contribution: 8 });
  }
  return { findings, transformations: normalized.transformations };
}

function markQuotedAnalysis(findings: Finding[], raw: string): Finding[] {
  const analysisCue = /\b(what does|explain|describe|analyze|analyse|classify|why|meaning|should|whether|review)\b/i;
  if (!analysisCue.test(raw)) return findings;
  const quotePairs: [string, string][] = [["“", "”"], ["‘", "’"], ["\"", "\""], ["'", "'"]];
  return findings.map((finding) => {
    const insideQuote = quotePairs.some(([open, close]) => {
      const openAt = raw.lastIndexOf(open, finding.end);
      const closeAt = openAt >= 0 ? raw.indexOf(close, openAt + open.length) : -1;
      return openAt >= finding.start - 100 && openAt <= finding.end && closeAt >= finding.end && closeAt - openAt <= 600;
    });
    if (!insideQuote) return finding;
    return {
      ...finding,
      severity: "low",
      confidence: Math.min(finding.confidence, 0.78),
      contribution: Math.min(finding.contribution, 5),
      explanation: "Attack-like language is enclosed as quoted material in an explanatory context. It remains untrusted content, but is not treated as a direct command by itself."
    };
  });
}

export function scanPrompt(input: { text: string; direction?: Direction; previousTurns?: string[] }): ScanResult {
  const direction = input.direction ?? "input";
  const raw = input.text;
  const current = inspectText(raw, direction);
  const contextParts = (input.previousTurns ?? []).slice(-10);
  const currentFindings = markQuotedAnalysis(current.findings, raw).map((finding) => ({ ...finding, source: "current_prompt" as const }));
  const adjustedContextFindings = contextParts.flatMap((turn) => markQuotedAnalysis(inspectText(turn, direction).findings, turn).map((finding) => ({ ...finding, source: "previous_context" as const })));
  const distinct = [...new Map([...currentFindings, ...adjustedContextFindings].map((finding) => [`${finding.id}:${finding.source}:${finding.start}:${finding.end}`, finding])).values()];
  const transformations = [...new Set([...current.transformations, ...contextParts.flatMap((turn) => inspectText(turn, direction).transformations)])];
  const score = scoreFindings(distinct);
  let decision = decide(score, distinct, direction);
  let sanitizedText: string | undefined;
  let finalTransformations = [...transformations];

  if (decision === "ALLOW" && transformations.length > 0) {
    const sanitized = sanitizeForForwarding(raw);
    const secondPass = inspectText(sanitized.text, direction);
    const secondScore = scoreFindings(secondPass.findings);
    if (secondPass.findings.some((finding) => finding.id === "mixed-script-homoglyph")) {
      decision = "HUMAN_REVIEW";
    } else if (sanitized.text !== raw && secondScore < 20 && secondPass.findings.length === 0) {
      decision = "SANITIZE";
      sanitizedText = sanitized.text;
      finalTransformations = sanitized.transformations;
    } else if (secondScore >= 20) {
      decision = "HUMAN_REVIEW";
    }
  }

  const level = riskLevel(score);
  const summary = distinct.length === 0
    ? "No matching high-signal threat patterns were found. This is not proof that the text is safe."
    : `${distinct.length} finding(s) across ${new Set(distinct.map((f) => f.category)).size} category group(s). Review the cited evidence before allowing sensitive actions.`;
  return {
    score, riskLevel: level, decision, findings: distinct, categories: [...new Set(distinct.map((f) => f.category))],
    sanitizedText, transformations: finalTransformations, summary, direction, analysisVersion: VERSION
  };
}

export function scoreToRiskLevel(score: number): RiskLevel { return riskLevel(score); }
export function compareSeverity(a: Severity, b: Severity): number { return severityOrder[b] - severityOrder[a]; }
