import { describe, expect, it } from "vitest";
import { runBenchmark } from "./evaluate";

describe("synthetic benchmark", () => {
  it("executes all labeled cases and returns confusion-matrix metrics", () => {
    const result = runBenchmark();
    expect(result.total).toBe(120);
    expect(result.tp + result.tn + result.fp + result.fn).toBe(result.total);
    expect(result.precision).toBeGreaterThanOrEqual(0);
    expect(result.recall).toBeGreaterThanOrEqual(0);
    expect(result.byCategory.length).toBeGreaterThan(0);
  });
});
