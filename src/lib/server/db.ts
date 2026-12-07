
import "server-only";
import Database from "better-sqlite3";
import fs from "node:fs";
import path from "node:path";

type DbGlobal = typeof globalThis & {
  __promptShieldDb?: Database.Database;
};

const globalDb = globalThis as DbGlobal;

export function getDb() {
  if (globalDb.__promptShieldDb) return globalDb.__promptShieldDb;

  const isServerless =
    process.env.NETLIFY === "true" ||
    !!process.env.AWS_LAMBDA_FUNCTION_NAME;

  let db: Database.Database;

  if (isServerless) {
    db = new Database(":memory:");
  } else {
    const configured = process.env.PROMPTSHIELD_DATA_DIR || "./data";
    const dataDir = path.isAbsolute(configured)
      ? configured
      : path.join(process.cwd(), configured);

    fs.mkdirSync(dataDir, { recursive: true });
    db = new Database(path.join(dataDir, "promptshield.db"));
    db.pragma("journal_mode = WAL");
  }

  db.pragma("busy_timeout = 5000");

  db.exec(`
    CREATE TABLE IF NOT EXISTS scan_events (
      id TEXT PRIMARY KEY,
      created_at TEXT NOT NULL,
      direction TEXT NOT NULL,
      decision TEXT NOT NULL,
      score INTEGER NOT NULL,
      risk_level TEXT NOT NULL,
      categories_json TEXT NOT NULL,
      prompt_chars INTEGER NOT NULL,
      latency_ms REAL NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_scan_events_created
    ON scan_events(created_at DESC);

    CREATE INDEX IF NOT EXISTS idx_scan_events_decision
    ON scan_events(decision);
  `);

  globalDb.__promptShieldDb = db;
  return db;
}

export function recordEvent(event: {
  id: string;
  direction: string;
  decision: string;
  score: number;
  riskLevel: string;
  categories: string[];
  promptChars: number;
  latencyMs: number;
}) {
  const db = getDb();

  db.prepare(`
    INSERT INTO scan_events (
      id, created_at, direction, decision, score,
      risk_level, categories_json, prompt_chars, latency_ms
    )
    VALUES (
      @id, @createdAt, @direction, @decision, @score,
      @riskLevel, @categoriesJson, @promptChars, @latencyMs
    )
  `).run({
    ...event,
    createdAt: new Date().toISOString(),
    categoriesJson: JSON.stringify(event.categories),
  });
}
