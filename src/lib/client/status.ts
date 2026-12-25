import type { ServerStatus } from "../types";
import { fetchServerStatus } from "./api";
import { KV, type CachedServerStatus } from "./db";
import { getSettings, getValue, setValue } from "./repo";

/**
 * What the server can do, cached on the device so the app also knows it when
 * it starts offline.
 */

const FRESH_MS = 60_000;

let memory: CachedServerStatus | null = null;
let inflight: Promise<CachedServerStatus | null> | null = null;

/** Asks the server and stores the answer. Returns null when the server cannot be reached. */
export async function refreshServerStatus(): Promise<CachedServerStatus | null> {
  if (inflight) return inflight;
  inflight = (async () => {
    try {
      const { passcode } = await getSettings();
      const status: ServerStatus = await fetchServerStatus(passcode);
      const cached: CachedServerStatus = { ...status, fetchedAt: Date.now() };
      memory = cached;
      await setValue(KV.serverStatus, cached);
      return cached;
    } catch {
      return null;
    } finally {
      inflight = null;
    }
  })();
  return inflight;
}

/** The latest known status: fresh from memory, else from the server, else the stored copy. */
export async function getServerStatus(): Promise<CachedServerStatus | null> {
  if (memory && Date.now() - memory.fetchedAt < FRESH_MS) return memory;
  const fresh = await refreshServerStatus();
  if (fresh) return fresh;
  if (memory) return memory;
  memory = await getValue<CachedServerStatus | null>(KV.serverStatus, null);
  return memory;
}

/** For tests. */
export function forgetServerStatus(): void {
  memory = null;
  inflight = null;
}
