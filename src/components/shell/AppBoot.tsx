"use client";

import { useEffect } from "react";
// Imported for its side effect: it catches the browser's install offer, which fires once, early.
import "@/lib/client/install";
import { resumePending } from "@/lib/client/pipeline";
import { getSettings, pruneAudio } from "@/lib/client/repo";
import { refreshServerStatus } from "@/lib/client/status";

/**
 * Work that happens once when the app opens: pick up takes that still need a
 * review, clear out recordings past their keep-by date, find out what the
 * server can do, and register the offline support.
 */
export function AppBoot() {
  useEffect(() => {
    void refreshServerStatus().catch(() => {});
    void resumePending().catch(() => {});
    void getSettings()
      .then((settings) => pruneAudio(settings.audioRetentionDays))
      .catch(() => {});

    // The service worker only runs on a production build. In development it
    // would serve stale files while you edit.
    if (process.env.NODE_ENV === "production" && "serviceWorker" in navigator) {
      const version = process.env.NEXT_PUBLIC_BUILD_ID ?? "dev";
      void navigator.serviceWorker
        .register(`/sw.js?v=${encodeURIComponent(version)}`, { scope: "/", updateViaCache: "none" })
        .catch(() => {});
    }
  }, []);

  return null;
}
