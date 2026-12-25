import Dexie, { type EntityTable } from "dexie";
import type { AudioRecord, ServerStatus, SessionRecord, Settings, TakeRecord } from "../types";

/**
 * Everything the user produces stays in the browser's IndexedDB: sessions,
 * takes, transcripts, coaching and the recordings themselves. Nothing is
 * stored on a server.
 *
 * The rest of the app goes through `repo.ts`, so replacing this with a synced
 * backend later means changing one layer.
 */

export interface KeyValue {
  key: string;
  value: unknown;
}

export type AppDatabase = Dexie & {
  sessions: EntityTable<SessionRecord, "id">;
  takes: EntityTable<TakeRecord, "id">;
  audio: EntityTable<AudioRecord, "takeId">;
  kv: EntityTable<KeyValue, "key">;
};

export const DB_NAME = "upfront";

let instance: AppDatabase | null = null;

export function getDb(): AppDatabase {
  if (typeof indexedDB === "undefined") {
    throw new Error("Local storage is not available in this browser.");
  }
  if (!instance) {
    const db = new Dexie(DB_NAME) as AppDatabase;
    db.version(1).stores({
      sessions: "id, dateKey, startedAt, completedAt",
      takes: "id, sessionId, status, createdAt",
      audio: "takeId, createdAt",
      kv: "key",
    });
    instance = db;
  }
  return instance;
}

/** For tests: closes and forgets the database handle. */
export async function resetDbForTests(): Promise<void> {
  if (instance) {
    instance.close();
    await Dexie.delete(DB_NAME);
    instance = null;
  }
}

export const DEFAULT_SETTINGS: Settings = {
  profile: "",
  roundSec: 120,
  prepSec: 60,
  categories: [],
  soundCues: true,
  audioRetentionDays: 30,
  passcode: "",
};

export const KV = {
  settings: "settings",
  serverStatus: "serverStatus",
  installHintDismissed: "installHintDismissed",
  shuffle: "shuffle",
} as const;

export type CachedServerStatus = ServerStatus & { fetchedAt: number };
