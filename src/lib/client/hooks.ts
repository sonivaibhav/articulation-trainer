"use client";

import { useLiveQuery } from "dexie-react-hooks";
import { useEffect, useState, useSyncExternalStore } from "react";
import { dateKeyOf, greeting } from "../dates";
import type { SessionRecord, Settings, TakeRecord } from "../types";
import { KV, getDb, type CachedServerStatus } from "./db";
import { getAudio, normalizeSettings } from "./repo";
import { refreshServerStatus } from "./status";

/**
 * Live views of the on-device data. Each hook returns `undefined` while the
 * first read is in flight, so screens can tell "loading" from "empty".
 */

export function useSettings(): Settings | undefined {
  return useLiveQuery(async () => {
    const row = await getDb().kv.get(KV.settings);
    return normalizeSettings(row?.value as Partial<Settings> | undefined);
  }, []);
}

/** All sessions, newest first. */
export function useSessions(): SessionRecord[] | undefined {
  return useLiveQuery(() => getDb().sessions.orderBy("startedAt").reverse().toArray(), []);
}

/** One session: `undefined` while loading, `null` when it does not exist. */
export function useSession(id: string | null): SessionRecord | null | undefined {
  return useLiveQuery(async () => {
    if (!id) return null;
    return (await getDb().sessions.get(id)) ?? null;
  }, [id]);
}

/** Takes of a session in round order. */
export function useTakes(sessionId: string | null): TakeRecord[] | undefined {
  return useLiveQuery(async () => {
    if (!sessionId) return [];
    const takes = await getDb().takes.where("sessionId").equals(sessionId).toArray();
    return takes.sort((a, b) => a.roundIndex - b.roundIndex || a.createdAt - b.createdAt);
  }, [sessionId]);
}

/** Ids of the sessions that have at least one take. `undefined` while loading. */
export function useSessionIdsWithTakes(): Set<string> | undefined {
  return useLiveQuery(async () => {
    const ids = await getDb().takes.orderBy("sessionId").uniqueKeys();
    return new Set(ids.map(String));
  }, []);
}

/** One take: `undefined` while loading, `null` when it does not exist. */
export function useTake(id: string | null): TakeRecord | null | undefined {
  return useLiveQuery(async () => {
    if (!id) return null;
    return (await getDb().takes.get(id)) ?? null;
  }, [id]);
}

/** A value from the small key-value store: `undefined` while loading, then the value or the fallback. */
export function useStored<T>(key: string, fallback: T): T | undefined {
  return useLiveQuery(async () => {
    const row = await getDb().kv.get(key);
    return row ? (row.value as T) : fallback;
  }, [key]);
}

export interface Resumable {
  session: SessionRecord;
  /** How many rounds already have a take. */
  rounds: number;
}

/**
 * Today's session that was started and has at least one take but never
 * reached its review. `undefined` while loading, `null` when there is none.
 */
export function useResumable(todayKey: string): Resumable | null | undefined {
  return useLiveQuery(async () => {
    if (!todayKey) return null;
    const db = getDb();
    const open = await db.sessions
      .where("dateKey")
      .equals(todayKey)
      .filter((s) => s.completedAt === null)
      .toArray();
    open.sort((a, b) => b.startedAt - a.startedAt);
    for (const session of open) {
      const takes = await db.takes.where("sessionId").equals(session.id).toArray();
      if (takes.length > 0) return { session, rounds: new Set(takes.map((t) => t.roundIndex)).size };
    }
    return null;
  }, [todayKey]);
}

/**
 * What the server can do. Reads the stored answer at once and asks the server
 * again in the background. `undefined` while loading, `null` when unknown.
 */
export function useServerStatus(): CachedServerStatus | null | undefined {
  const stored = useLiveQuery(async () => {
    const row = await getDb().kv.get(KV.serverStatus);
    return (row?.value as CachedServerStatus | undefined) ?? null;
  }, []);
  useEffect(() => {
    void refreshServerStatus();
  }, []);
  return stored;
}

/** A playable URL for a stored recording. `missing` is true when it has been removed. */
export function useAudioUrl(takeId: string | null): { url: string | null; missing: boolean } {
  const [state, setState] = useState<{ takeId: string | null; url: string | null; missing: boolean }>({
    takeId: null,
    url: null,
    missing: false,
  });

  useEffect(() => {
    if (!takeId) return;
    let cancelled = false;
    let created: string | null = null;
    void getAudio(takeId).then((audio) => {
      if (cancelled) return;
      if (!audio) {
        setState({ takeId, url: null, missing: true });
        return;
      }
      created = URL.createObjectURL(new Blob([audio.data], { type: audio.mimeType.split(";")[0] }));
      setState({ takeId, url: created, missing: false });
    });
    return () => {
      cancelled = true;
      if (created) URL.revokeObjectURL(created);
    };
  }, [takeId]);

  // Ignore a result that belongs to a previous take.
  return state.takeId === takeId ? { url: state.url, missing: state.missing } : { url: null, missing: false };
}

function subscribeToClock(onChange: () => void): () => void {
  const timer = window.setInterval(onChange, 30_000);
  document.addEventListener("visibilitychange", onChange);
  window.addEventListener("focus", onChange);
  return () => {
    window.clearInterval(timer);
    document.removeEventListener("visibilitychange", onChange);
    window.removeEventListener("focus", onChange);
  };
}

/** Today's date key, kept current across midnight. Empty during server rendering. */
export function useTodayKey(): string {
  return useSyncExternalStore(
    subscribeToClock,
    () => dateKeyOf(),
    () => "",
  );
}

/** A greeting that fits the time of day. Empty during server rendering. */
export function useGreeting(): string {
  return useSyncExternalStore(
    subscribeToClock,
    () => greeting(),
    () => "",
  );
}

function subscribeToConnection(onChange: () => void): () => void {
  window.addEventListener("online", onChange);
  window.addEventListener("offline", onChange);
  return () => {
    window.removeEventListener("online", onChange);
    window.removeEventListener("offline", onChange);
  };
}

export function useOnline(): boolean {
  return useSyncExternalStore(
    subscribeToConnection,
    () => navigator.onLine,
    () => true,
  );
}

function subscribeToDisplayMode(onChange: () => void): () => void {
  const query = window.matchMedia("(display-mode: standalone)");
  query.addEventListener("change", onChange);
  return () => query.removeEventListener("change", onChange);
}

/** True when the app runs installed, from the home screen or as a desktop app. */
export function useStandalone(): boolean {
  return useSyncExternalStore(
    subscribeToDisplayMode,
    () =>
      window.matchMedia("(display-mode: standalone)").matches ||
      (navigator as Navigator & { standalone?: boolean }).standalone === true,
    () => false,
  );
}

/** True after the component has mounted in the browser. */
export function useHydrated(): boolean {
  return useSyncExternalStore(
    () => () => {},
    () => true,
    () => false,
  );
}
