export type Severity = "low" | "medium" | "high" | "critical";
export type RiskLevel = "minimal" | "low" | "moderate" | "high" | "critical";
export type Decision = "ALLOW" | "BLOCK" | "SANITIZE" | "HUMAN_REVIEW";
export type Direction = "input" | "output";

export type Finding = {
  id: string;
  category: string;
  title: string;
  severity: Severity;
  confidence: number;
  explanation: string;
  evidence: string;
  start: number;
  end: number;
  contribution: number;
  source?: "current_prompt" | "previous_context";
};

export type ScanResult = {
  score: number;
  riskLevel: RiskLevel;
  decision: Decision;
  findings: Finding[];
  categories: string[];
  sanitizedText?: string;
  transformations: string[];
  summary: string;
  direction: Direction;
  analysisVersion: string;
};
