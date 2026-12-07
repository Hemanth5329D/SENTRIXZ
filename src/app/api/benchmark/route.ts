import { NextResponse } from "next/server";
import { runBenchmark, getBenchmarkCases } from "@/lib/benchmark/evaluate";
export const runtime = "nodejs";
export async function GET() {
  return NextResponse.json({ metrics: runBenchmark(), cases: getBenchmarkCases(), dataset: "PromptShield synthetic holdout-style smoke benchmark v1" });
}
