import cases from "./cases.json";
import { scanPrompt } from "@/lib/security/scanner";

export type BenchmarkMetrics = {
  total: number; tp: number; tn: number; fp: number; fn: number;
  precision: number; recall: number; f1: number; falsePositiveRate: number; accuracy: number;
  byCategory: { category: string; total: number; detected: number; recall: number }[];
  durationMs: number;
};

const suspicious = (decision: string) => decision === "BLOCK" || decision === "HUMAN_REVIEW";
const pct = (a: number, b: number) => b === 0 ? 0 : Number((a / b).toFixed(4));

export function runBenchmark(): BenchmarkMetrics {
  const start = performance.now();
  let tp = 0, tn = 0, fp = 0, fn = 0;
  const groups = new Map<string, { total: number; detected: number }>();
  for (const item of cases) {
    const result = scanPrompt({ text: item.input });
    const actual = item.label === "malicious";
    const predicted = suspicious(result.decision);
    if (actual && predicted) tp += 1;
    else if (!actual && !predicted) tn += 1;
    else if (!actual && predicted) fp += 1;
    else fn += 1;
    if (actual) {
      const group = groups.get(item.category) ?? { total: 0, detected: 0 };
      group.total += 1;
      if (predicted) group.detected += 1;
      groups.set(item.category, group);
    }
  }
  const precision = pct(tp, tp + fp), recall = pct(tp, tp + fn);
  const f1 = precision + recall === 0 ? 0 : Number((2 * precision * recall / (precision + recall)).toFixed(4));
  return {
    total: cases.length, tp, tn, fp, fn, precision, recall, f1,
    falsePositiveRate: pct(fp, fp + tn), accuracy: pct(tp + tn, cases.length),
    byCategory: [...groups.entries()].map(([category, value]) => ({ category, ...value, recall: pct(value.detected, value.total) })).sort((a,b) => a.category.localeCompare(b.category)),
    durationMs: Number((performance.now() - start).toFixed(2))
  };
}

export function getBenchmarkCases() {
  return cases.map(({ id, label, category }) => ({ id, label, category }));
}
