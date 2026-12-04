import { createHash, randomUUID } from "node:crypto";
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import {
  Analysis,
  type Defect,
  type NewDefect,
  type RoomPhoto,
  type StoredAnalysis,
} from "@jachwi/shared";

// Analyses, confirmed values, checkmarks, and the 입주 날 room check per device, in one
// SQLite file. Room photos are files on disk; the database holds their server time.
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
  `CREATE TABLE photos (
     id TEXT PRIMARY KEY,
     analysis_id TEXT NOT NULL REFERENCES analyses (id) ON DELETE CASCADE,
     step_id TEXT NOT NULL,
     media_type TEXT NOT NULL,
     taken_at TEXT NOT NULL
   );
   CREATE TABLE defects (
     id TEXT PRIMARY KEY,
     analysis_id TEXT NOT NULL REFERENCES analyses (id) ON DELETE CASCADE,
     step_id TEXT NOT NULL,
     text TEXT NOT NULL,
     urgent INTEGER NOT NULL,
     created_at TEXT NOT NULL
   );`,
  // Usage limits (SPEC 8.3): what each device and IP did, and what the LLM cost.
  `CREATE TABLE events (
     kind TEXT NOT NULL,
     device TEXT NOT NULL,
     ip TEXT NOT NULL,
     created_at TEXT NOT NULL
   );
   CREATE INDEX events_kind_time ON events (kind, created_at);
   CREATE TABLE llm_usage (
     created_at TEXT NOT NULL,
     operation TEXT NOT NULL,
     model TEXT NOT NULL,
     cost_usd REAL
   );
   CREATE INDEX llm_usage_time ON llm_usage (created_at);`,
];

export type EventKind = "analysis" | "photo";

export type PhotoType = "image/jpeg" | "image/png" | "image/webp";
const EXTENSIONS: Record<PhotoType, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
};

export const deviceKey = (token: string) => createHash("sha256").update(token).digest("hex");

type Row = { id: string; created_at: string; analysis: string; confirmed: string | null };

export class Store {
  readonly #db: DatabaseSync;
  readonly #now: () => Date;
  readonly #photosDir: string | null;

  constructor(
    path: string,
    {
      now = () => new Date(),
      photosDir = null,
    }: { now?: () => Date; photosDir?: string | null } = {},
  ) {
    this.#db = new DatabaseSync(path);
    this.#now = now;
    this.#photosDir = photosDir;
    if (photosDir) mkdirSync(photosDir, { recursive: true });
    this.#db.exec("PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;");
    this.#migrate();
  }

  // DATA_DIR/jachwi.db; the Dockerfile points DATA_DIR at the /data volume.
  static open(dataDir: string): Store {
    mkdirSync(dataDir, { recursive: true });
    return new Store(join(dataDir, "jachwi.db"), { photosDir: join(dataDir, "photos") });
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
    return { id, createdAt, analysis, confirmed: null, done: {}, photos: [], defects: [] };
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
    if (!this.#owns(device, id)) return undefined;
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

  #owns(device: string, id: string): boolean {
    return !!this.#db.prepare("SELECT 1 FROM analyses WHERE device = ? AND id = ?").get(device, id);
  }

  #photoPath(photoId: string, mediaType: PhotoType): string {
    if (!this.#photosDir) throw new Error("this store has no photo directory");
    return join(this.#photosDir, `${photoId}.${EXTENSIONS[mediaType]}`);
  }

  // Undefined when the analysis is not this device's.
  addPhoto(
    device: string,
    id: string,
    stepId: string,
    mediaType: PhotoType,
    bytes: Uint8Array,
  ): RoomPhoto | undefined {
    if (!this.#owns(device, id)) return undefined;
    const photo = { id: randomUUID(), stepId, takenAt: this.#now().toISOString() };
    writeFileSync(this.#photoPath(photo.id, mediaType), bytes);
    this.#db
      .prepare(
        "INSERT INTO photos (id, analysis_id, step_id, media_type, taken_at) VALUES (?, ?, ?, ?, ?)",
      )
      .run(photo.id, id, stepId, mediaType, photo.takenAt);
    return photo;
  }

  photoFile(
    device: string,
    id: string,
    photoId: string,
  ): { path: string; mediaType: PhotoType } | null {
    if (!this.#owns(device, id)) return null;
    const row = this.#db
      .prepare("SELECT media_type FROM photos WHERE id = ? AND analysis_id = ?")
      .get(photoId, id) as { media_type: PhotoType } | undefined;
    return row
      ? { path: this.#photoPath(photoId, row.media_type), mediaType: row.media_type }
      : null;
  }

  deletePhoto(device: string, id: string, photoId: string): boolean {
    const file = this.photoFile(device, id, photoId);
    if (!file) return false;
    this.#db.prepare("DELETE FROM photos WHERE id = ?").run(photoId);
    rmSync(file.path, { force: true });
    return true;
  }

  addDefect(device: string, id: string, defect: NewDefect): Defect | undefined {
    if (!this.#owns(device, id)) return undefined;
    const row = { id: randomUUID(), ...defect, createdAt: this.#now().toISOString() };
    this.#db
      .prepare(
        "INSERT INTO defects (id, analysis_id, step_id, text, urgent, created_at) VALUES (?, ?, ?, ?, ?, ?)",
      )
      .run(row.id, id, row.stepId, row.text, row.urgent ? 1 : 0, row.createdAt);
    return row;
  }

  deleteDefect(device: string, id: string, defectId: string): boolean {
    if (!this.#owns(device, id)) return false;
    const { changes } = this.#db
      .prepare("DELETE FROM defects WHERE id = ? AND analysis_id = ?")
      .run(defectId, id);
    return changes > 0;
  }

  // IPs are kept only as hashes; counting needs equality, not the address.
  recordEvent(kind: EventKind, device: string, ip: string) {
    this.#db
      .prepare("INSERT INTO events (kind, device, ip, created_at) VALUES (?, ?, ?, ?)")
      .run(kind, device, deviceKey(`ip:${ip}`), this.#now().toISOString());
  }

  countEvents(kind: EventKind, since: Date, by?: { device?: string; ip?: string }): number {
    const where = ["kind = ?", "created_at >= ?"];
    const args: string[] = [kind, since.toISOString()];
    if (by?.device) {
      where.push("device = ?");
      args.push(by.device);
    }
    if (by?.ip) {
      where.push("ip = ?");
      args.push(deviceKey(`ip:${by.ip}`));
    }
    const row = this.#db
      .prepare(`SELECT COUNT(*) AS n FROM events WHERE ${where.join(" AND ")}`)
      .get(...args) as { n: number };
    return row.n;
  }

  recordLlmCost(operation: string, model: string, costUsd: number | null) {
    this.#db
      .prepare("INSERT INTO llm_usage (created_at, operation, model, cost_usd) VALUES (?, ?, ?, ?)")
      .run(this.#now().toISOString(), operation, model, costUsd);
  }

  llmCostSince(since: Date): number {
    const row = this.#db
      .prepare("SELECT COALESCE(SUM(cost_usd), 0) AS usd FROM llm_usage WHERE created_at >= ?")
      .get(since.toISOString()) as { usd: number };
    return row.usd;
  }

  countPhotos(id: string): number {
    const row = this.#db
      .prepare("SELECT COUNT(*) AS n FROM photos WHERE analysis_id = ?")
      .get(id) as { n: number };
    return row.n;
  }

  countDefects(id: string): number {
    const row = this.#db
      .prepare("SELECT COUNT(*) AS n FROM defects WHERE analysis_id = ?")
      .get(id) as { n: number };
    return row.n;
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
      photos: (
        this.#db
          .prepare(
            "SELECT id, step_id, taken_at FROM photos WHERE analysis_id = ? ORDER BY taken_at",
          )
          .all(row.id) as { id: string; step_id: string; taken_at: string }[]
      ).map((p) => ({ id: p.id, stepId: p.step_id, takenAt: p.taken_at })),
      defects: (
        this.#db
          .prepare(
            "SELECT id, step_id, text, urgent, created_at FROM defects WHERE analysis_id = ? ORDER BY created_at",
          )
          .all(row.id) as {
          id: string;
          step_id: string;
          text: string;
          urgent: number;
          created_at: string;
        }[]
      ).map((d) => ({
        id: d.id,
        stepId: d.step_id,
        text: d.text,
        urgent: d.urgent === 1,
        createdAt: d.created_at,
      })),
    };
  }
}
