import { summarizeSession } from "../analysis/score";
import { DATA_VERSION } from "../brand";
import { dateKeyOf } from "../dates";
import type { RoundPlan, Scenario, SessionRecord, Settings, TakeRecord } from "../types";
import { DEFAULT_SETTINGS, KV, getDb } from "./db";

/* ------------------------------------------------------------------ */
/* Ids                                                                 */
/* ------------------------------------------------------------------ */

export function newId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") return crypto.randomUUID();
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;
}

/* ------------------------------------------------------------------ */
/* Settings and small values                                           */
/* ------------------------------------------------------------------ */

export async function getValue<T>(key: string, fallback: T): Promise<T> {
  const row = await getDb().kv.get(key);
  return row === undefined ? fallback : (row.value as T);
}

export async function setValue(key: string, value: unknown): Promise<void> {
  await getDb().kv.put({ key, value });
}

export function normalizeSettings(stored: Partial<Settings> | undefined): Settings {
  const merged = { ...DEFAULT_SETTINGS, ...(stored ?? {}) };
  return {
    profile: typeof merged.profile === "string" ? merged.profile.slice(0, 600) : "",
    roundSec: [60, 90, 120].includes(merged.roundSec) ? merged.roundSec : DEFAULT_SETTINGS.roundSec,
    prepSec: [30, 60].includes(merged.prepSec) ? merged.prepSec : DEFAULT_SETTINGS.prepSec,
    categories: Array.isArray(merged.categories) ? merged.categories : [],
    soundCues: merged.soundCues !== false,
    audioRetentionDays: [0, 7, 30, 90].includes(merged.audioRetentionDays)
      ? merged.audioRetentionDays
      : DEFAULT_SETTINGS.audioRetentionDays,
    passcode: typeof merged.passcode === "string" ? merged.passcode : "",
  };
}

export async function getSettings(): Promise<Settings> {
  return normalizeSettings(await getValue<Partial<Settings> | undefined>(KV.settings, undefined));
}

export async function saveSettings(patch: Partial<Settings>): Promise<Settings> {
  const next = normalizeSettings({ ...(await getSettings()), ...patch });
  await setValue(KV.settings, next);
  return next;
}

/* ------------------------------------------------------------------ */
/* Sessions                                                            */
/* ------------------------------------------------------------------ */

export async function createSession(input: {
  scenario: Scenario;
  plan: RoundPlan[];
  demo: boolean;
  id?: string;
}): Promise<SessionRecord> {
  const now = new Date();
  const session: SessionRecord = {
    id: input.id ?? newId(),
    dateKey: dateKeyOf(now),
    startedAt: now.getTime(),
    completedAt: null,
    scenario: input.scenario,
    plan: input.plan,
    summary: null,
    focusForNext: null,
    ...(input.demo ? { demo: true } : {}),
  };
  await getDb().sessions.put(session);
  return session;
}

export function getSession(id: string): Promise<SessionRecord | undefined> {
  return getDb().sessions.get(id);
}

export async function updateSession(id: string, patch: Partial<SessionRecord>): Promise<void> {
  await getDb().sessions.update(id, patch);
}

/** Newest first. */
export async function listSessions(): Promise<SessionRecord[]> {
  return getDb().sessions.orderBy("startedAt").reverse().toArray();
}

/** Marks the session as completed the first time it is called for it. */
export async function completeSession(id: string): Promise<void> {
  const db = getDb();
  await db.transaction("rw", db.sessions, async () => {
    const session = await db.sessions.get(id);
    if (session && session.completedAt === null) {
      await db.sessions.update(id, { completedAt: Date.now() });
    }
  });
}

export async function deleteSession(id: string): Promise<void> {
  const db = getDb();
  await db.transaction("rw", db.sessions, db.takes, db.audio, async () => {
    const takeIds = await db.takes.where("sessionId").equals(id).primaryKeys();
    await db.audio.bulkDelete(takeIds);
    await db.takes.bulkDelete(takeIds);
    await db.sessions.delete(id);
  });
}

/** Removes sessions that were started but never recorded anything, except the one in progress. */
export async function deleteEmptySessions(exceptId?: string): Promise<void> {
  const db = getDb();
  const open = await db.sessions.filter((s) => s.completedAt === null && s.id !== exceptId).toArray();
  for (const session of open) {
    const count = await db.takes.where("sessionId").equals(session.id).count();
    if (count === 0) await db.sessions.delete(session.id);
  }
}

/* ------------------------------------------------------------------ */
/* Takes and recordings                                                */
/* ------------------------------------------------------------------ */

export async function saveTake(take: TakeRecord, audio: ArrayBuffer): Promise<void> {
  const db = getDb();
  await db.transaction("rw", db.takes, db.audio, async () => {
    await db.takes.put(take);
    await db.audio.put({ takeId: take.id, data: audio, mimeType: take.mimeType, createdAt: take.createdAt });
  });
}

export function getTake(id: string): Promise<TakeRecord | undefined> {
  return getDb().takes.get(id);
}

export async function updateTake(id: string, patch: Partial<TakeRecord>): Promise<void> {
  await getDb().takes.update(id, patch);
}

/** Takes of a session in round order. */
export async function listTakes(sessionId: string): Promise<TakeRecord[]> {
  const takes = await getDb().takes.where("sessionId").equals(sessionId).toArray();
  return takes.sort((a, b) => a.roundIndex - b.roundIndex || a.createdAt - b.createdAt);
}

export async function getAudio(takeId: string): Promise<{ data: ArrayBuffer; mimeType: string } | undefined> {
  const row = await getDb().audio.get(takeId);
  return row ? { data: row.data, mimeType: row.mimeType } : undefined;
}

/**
 * Recomputes the numbers shown for a session in lists and trends, and the cue
 * carried into the next session. Called whenever one of its takes changes.
 */
export async function refreshSessionSummary(sessionId: string): Promise<void> {
  const takes = await listTakes(sessionId);
  const summary = summarizeSession(takes);
  // The cue after the second take is the one that survived a retry, so it is
  // the best thing to carry forward. Fall back to the latest one available.
  const withCue = takes.filter((t) => t.coaching?.nextFocus);
  const carried = withCue.find((t) => t.kind === "sharpen") ?? withCue[withCue.length - 1];
  const patch: Partial<SessionRecord> = { summary, focusForNext: carried?.coaching?.nextFocus ?? null };
  // Sample transcripts and sample coaching must not count as the user's own results.
  const reviewed = takes.filter((t) => t.transcript);
  if (reviewed.length > 0) patch.demo = reviewed.some((t) => t.transcript?.demo || t.coaching?.demo);
  await updateSession(sessionId, patch);
}

/**
 * Deletes recordings older than the retention period. Transcripts, scores and
 * coaching are kept. Returns the number of recordings removed.
 */
export async function pruneAudio(retentionDays: number, now: number = Date.now()): Promise<number> {
  if (retentionDays <= 0) return 0;
  const db = getDb();
  const cutoff = now - retentionDays * 86_400_000;
  const oldIds = await db.audio.where("createdAt").below(cutoff).primaryKeys();
  if (oldIds.length === 0) return 0;
  await db.transaction("rw", db.takes, db.audio, async () => {
    await db.audio.bulkDelete(oldIds);
    for (const id of oldIds) await db.takes.update(id, { hasAudio: false });
  });
  return oldIds.length;
}

/* ------------------------------------------------------------------ */
/* Backup                                                              */
/* ------------------------------------------------------------------ */

export interface BackupFile {
  app: "upfront";
  version: number;
  exportedAt: string;
  settings: Omit<Settings, "passcode">;
  sessions: SessionRecord[];
  takes: TakeRecord[];
}

/** Everything except the recordings and the access code, as plain JSON. */
export async function exportBackup(): Promise<BackupFile> {
  const db = getDb();
  const [settings, sessions, takes] = await Promise.all([getSettings(), db.sessions.toArray(), db.takes.toArray()]);
  const { passcode: _passcode, ...shareable } = settings;
  void _passcode;
  return {
    app: "upfront",
    version: DATA_VERSION,
    exportedAt: new Date().toISOString(),
    settings: shareable,
    sessions,
    takes: takes.map((t) => ({ ...t, hasAudio: false })),
  };
}

export class BackupError extends Error {}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/**
 * Merges a backup into this device. Sessions that already exist here are left
 * untouched, so importing the same file twice is harmless.
 */
export async function importBackup(raw: unknown): Promise<{ sessions: number; takes: number }> {
  if (!isRecord(raw) || raw.app !== "upfront" || !Array.isArray(raw.sessions) || !Array.isArray(raw.takes)) {
    throw new BackupError("This file is not a backup from this app.");
  }
  if (typeof raw.version !== "number" || raw.version > DATA_VERSION) {
    throw new BackupError("This backup was made by a newer version of the app.");
  }
  const sessions = raw.sessions.filter(
    (s): s is SessionRecord =>
      isRecord(s) && typeof s.id === "string" && typeof s.dateKey === "string" && isRecord(s.scenario) && Array.isArray(s.plan),
  );
  const takes = raw.takes.filter(
    (t): t is TakeRecord => isRecord(t) && typeof t.id === "string" && typeof t.sessionId === "string",
  );

  const db = getDb();
  let addedSessions = 0;
  let addedTakes = 0;
  await db.transaction("rw", db.sessions, db.takes, async () => {
    const known = new Set(await db.sessions.toCollection().primaryKeys());
    const fresh = sessions.filter((s) => !known.has(s.id));
    const freshIds = new Set(fresh.map((s) => s.id));
    const freshTakes = takes.filter((t) => freshIds.has(t.sessionId)).map((t) => ({ ...t, hasAudio: false }));
    await db.sessions.bulkPut(fresh);
    await db.takes.bulkPut(freshTakes);
    addedSessions = fresh.length;
    addedTakes = freshTakes.length;
  });

  if (isRecord(raw.settings)) {
    const current = await getSettings();
    // Keep this device's access code; take the rest from the backup.
    await saveSettings({ ...(raw.settings as Partial<Settings>), passcode: current.passcode });
  }
  return { sessions: addedSessions, takes: addedTakes };
}

export async function deleteEverything(): Promise<void> {
  const db = getDb();
  await db.transaction("rw", db.sessions, db.takes, db.audio, db.kv, async () => {
    await Promise.all([db.sessions.clear(), db.takes.clear(), db.audio.clear(), db.kv.clear()]);
  });
}

/** Asks the browser not to evict this app's data when storage runs low. */
export async function requestPersistentStorage(): Promise<boolean> {
  try {
    if (typeof navigator === "undefined" || !navigator.storage?.persist) return false;
    if (await navigator.storage.persisted()) return true;
    return await navigator.storage.persist();
  } catch {
    return false;
  }
}

export async function storageEstimate(): Promise<{ usedBytes: number; quotaBytes: number } | null> {
  try {
    if (typeof navigator === "undefined" || !navigator.storage?.estimate) return null;
    const { usage, quota } = await navigator.storage.estimate();
    return { usedBytes: usage ?? 0, quotaBytes: quota ?? 0 };
  } catch {
    return null;
  }
}
