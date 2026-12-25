/**
 * Keeps the screen on during a session. The browser drops the lock whenever
 * the page is hidden, so it is requested again each time the page comes back.
 * Where the Wake Lock API is missing this quietly does nothing.
 */
export interface ScreenLock {
  acquire(): void;
  release(): void;
}

export function createScreenLock(): ScreenLock {
  let sentinel: WakeLockSentinel | null = null;
  let wanted = false;

  const request = async () => {
    if (!wanted || sentinel || typeof navigator === "undefined" || !("wakeLock" in navigator)) return;
    if (document.visibilityState !== "visible") return;
    try {
      const lock = await navigator.wakeLock.request("screen");
      if (!wanted) {
        void lock.release().catch(() => {});
        return;
      }
      sentinel = lock;
      lock.addEventListener("release", () => {
        if (sentinel === lock) sentinel = null;
      });
    } catch {
      // Refused, for example in low-power mode. The session still works.
    }
  };

  const onVisibility = () => {
    if (document.visibilityState === "visible") void request();
  };

  return {
    acquire() {
      if (wanted) return;
      wanted = true;
      document.addEventListener("visibilitychange", onVisibility);
      void request();
    },
    release() {
      wanted = false;
      document.removeEventListener("visibilitychange", onVisibility);
      const lock = sentinel;
      sentinel = null;
      if (lock) void lock.release().catch(() => {});
    },
  };
}
