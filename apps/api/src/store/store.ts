import { createHash, randomUUID } from "node:crypto";
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { Analysis, type StoredAnalysis } from "@jachwi/shared";

// Analyses, confirmed values, and checkmarks per device, in one SQLite file.
// Devices are known only by the SHA-256 of their token, so a copy of the database
// does not hand out anyone's "내 기록 링크".

const MIGRATIONS = [
  `CREATE TABLE analyses (
     id TEXT PRIMARY KEY,
     device TEXT NOT NULL,
     created_at TEXT NOT NULL,
     analysis TEXT NOT NULL,
     confirmed TEXT
   );
   CREATE INDEX analyses_device ON analyses (device, created_at);
   CREATE TABLE checks (
     analysis_id TEXT NOT NULL REFERENCES analyses (id) ON DELETE CASCADE,
     item_id TEXT NOT NULL,
     done_at TEXT NOT NULL,
     PRIMARY KEY (analysis_id, item_id)
   );`,
];

export const deviceKey = (token: string) => createHash("sha256").update(token).digest("hex");

type Row = { id: string; created_at: string; analysis: string; confirmed: string | null };

export class Store {
  readonly #db: DatabaseSync;
  readonly #now: () => Date;

  constructor(path: string, now: () => Date = () => new Date()) {
    this.#db = new DatabaseSync(path);
    this.#now = now;
    this.#db.exec("PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;");
    this.#migrate();
  }

  // DATA_DIR/jachwi.db; the Dockerfile points DATA_DIR at the /data volume.
  static open(dataDir: string): Store {
    mkdirSync(dataDir, { recursive: true });
    return new Store(join(dataDir, "jachwi.db"));
  }

  #migrate() {
    const { user_version } = this.#db.prepare("PRAGMA user_version").get() as {
      user_version: number;
    };
    MIGRATIONS.slice(user_version).forEach((sql, i) => {
      this.#db.exec(`BEGIN; ${sql} PRAGMA user_version = ${user_version + i + 1}; COMMIT;`);
    });
  }

  addAnalysis(device: string, analysis: Analysis): StoredAnalysis {
    const id = randomUUID();
    const createdAt = this.#now().toISOString();
    this.#db
      .prepare("INSERT INTO analyses (id, device, created_at, analysis) VALUES (?, ?, ?, ?)")
      .run(id, device, createdAt, JSON.stringify(analysis));
    return { id, createdAt, analysis, confirmed: null, done: {} };
  }

  // Newest first.
  list(device: string): StoredAnalysis[] {
    const rows = this.#db
      .prepare(
        "SELECT id, created_at, analysis, confirmed FROM analyses WHERE device = ? ORDER BY created_at DESC",
      )
      .all(device) as Row[];
    return rows.map((r) => this.#hydrate(r));
  }

  get(device: string, id: string): StoredAnalysis | null {
    const row = this.#db
      .prepare(
        "SELECT id, created_at, analysis, confirmed FROM analyses WHERE device = ? AND id = ?",
      )
      .get(device, id) as Row | undefined;
    return row ? this.#hydrate(row) : null;
  }

  // False when the analysis is not this device's.
  setConfirmed(device: string, id: string, values: Record<string, string>): boolean {
    const { changes } = this.#db
      .prepare("UPDATE analyses SET confirmed = ? WHERE device = ? AND id = ?")
      .run(JSON.stringify(values), device, id);
    return changes > 0;
  }

  // The time it was checked off, null when unchecked, or undefined when the analysis
  // is not this device's. Checking an already checked item keeps the first time.
  setDone(device: string, id: string, itemId: string, done: boolean): string | null | undefined {
    if (!this.get(device, id)) return undefined;
    if (!done) {
      this.#db.prepare("DELETE FROM checks WHERE analysis_id = ? AND item_id = ?").run(id, itemId);
      return null;
    }
    this.#db
      .prepare("INSERT OR IGNORE INTO checks (analysis_id, item_id, done_at) VALUES (?, ?, ?)")
      .run(id, itemId, this.#now().toISOString());
    const row = this.#db
      .prepare("SELECT done_at FROM checks WHERE analysis_id = ? AND item_id = ?")
      .get(id, itemId) as { done_at: string };
    return row.done_at;
  }

  close() {
    this.#db.close();
  }

  #hydrate(row: Row): StoredAnalysis {
    const checks = this.#db
      .prepare("SELECT item_id, done_at FROM checks WHERE analysis_id = ?")
      .all(row.id) as { item_id: string; done_at: string }[];
    return {
      id: row.id,
      createdAt: row.created_at,
      analysis: Analysis.parse(JSON.parse(row.analysis)),
      confirmed: row.confirmed ? JSON.parse(row.confirmed) : null,
      done: Object.fromEntries(checks.map((c) => [c.item_id, c.done_at])),
    };
  }
}
