"use client";

import { Download, Trash2, Upload } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/Button";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { Segmented } from "@/components/ui/Segmented";
import { BRAND } from "@/lib/brand";
import { BackupError, deleteEverything, exportBackup, importBackup, pruneAudio, saveSettings, storageEstimate } from "@/lib/client/repo";
import { dateKeyOf } from "@/lib/dates";
import type { Settings } from "@/lib/types";
import { Section } from "./Section";

type Retention = Settings["audioRetentionDays"];

const RETENTION: { value: Retention; label: string }[] = [
  { value: 7, label: "7 days" },
  { value: 30, label: "30 days" },
  { value: 90, label: "90 days" },
  { value: 0, label: "Always" },
];

function megabytes(bytes: number): string {
  const mb = bytes / (1024 * 1024);
  return mb < 10 ? mb.toFixed(1) : String(Math.round(mb));
}

/** Hands a file to the user: the share sheet where the browser offers one for files, a download otherwise. */
async function deliverFile(file: File): Promise<void> {
  const shareable = typeof navigator.canShare === "function" && navigator.canShare({ files: [file] });
  const touchDevice = navigator.maxTouchPoints > 1;
  if (shareable && touchDevice) {
    try {
      await navigator.share({ files: [file], title: file.name });
      return;
    } catch (error) {
      // Closing the share sheet is not a failure.
      if (error instanceof DOMException && error.name === "AbortError") return;
    }
  }
  const url = URL.createObjectURL(file);
  const link = document.createElement("a");
  link.href = url;
  link.download = file.name;
  document.body.append(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 2000);
}

/** Where the data lives, how long recordings are kept, and backup. */
export function DataSection({ settings }: { settings: Settings }) {
  const [used, setUsed] = useState<number | null>(null);
  const [message, setMessage] = useState<{ tone: "good" | "bad"; text: string } | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);

  useEffect(() => {
    let cancelled = false;
    void storageEstimate().then((estimate) => {
      if (!cancelled && estimate) setUsed(estimate.usedBytes);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const onExport = async () => {
    try {
      const backup = await exportBackup();
      const name = `${BRAND.name.toLowerCase()}-backup-${dateKeyOf()}.json`;
      await deliverFile(new File([JSON.stringify(backup, null, 2)], name, { type: "application/json" }));
      setMessage({ tone: "good", text: `Backup created with ${backup.sessions.length} sessions. Recordings are not included.` });
    } catch {
      setMessage({ tone: "bad", text: "The backup could not be created." });
    }
  };

  const onImport = async (file: File | undefined) => {
    if (!file) return;
    try {
      const result = await importBackup(JSON.parse(await file.text()));
      setMessage({
        tone: "good",
        text:
          result.sessions === 0
            ? "Everything in this backup is already on this device."
            : `Added ${result.sessions} ${result.sessions === 1 ? "session" : "sessions"} from the backup.`,
      });
    } catch (error) {
      setMessage({
        tone: "bad",
        text: error instanceof BackupError ? error.message : "This file could not be read as a backup.",
      });
    } finally {
      if (fileInput.current) fileInput.current.value = "";
    }
  };

  return (
    <Section id="data" title="Your data">
      <p className="text-sm leading-relaxed text-muted">
        Your recordings, transcripts, scores and streak are stored in this browser, on this device. There is no
        account, and this app&apos;s server keeps nothing.
        {used !== null ? ` Storage used: ${megabytes(used)} MB.` : ""}
      </p>

      <div>
        <Segmented
          label="Keep recordings for"
          options={RETENTION}
          value={settings.audioRetentionDays}
          onChange={(days) => {
            void saveSettings({ audioRetentionDays: days }).then(() => pruneAudio(days));
          }}
        />
        <p className="mt-2 text-sm text-muted">
          Older recordings are removed to save space. Transcripts, scores and coaching are always kept.
        </p>
      </div>

      <div>
        <p className="text-sm font-medium">Backup</p>
        <p className="mt-0.5 text-sm text-muted">
          Save your history as a file, or bring it to a new phone or browser. Recordings are not part of the backup.
        </p>
        <div className="mt-3 flex flex-wrap gap-2">
          <Button variant="secondary" onClick={() => void onExport()}>
            <Download size={16} aria-hidden />
            Export
          </Button>
          <Button variant="secondary" onClick={() => fileInput.current?.click()}>
            <Upload size={16} aria-hidden />
            Import
          </Button>
          <input
            ref={fileInput}
            type="file"
            accept="application/json,.json"
            className="sr-only"
            tabIndex={-1}
            aria-label="Backup file to import"
            onChange={(event) => void onImport(event.target.files?.[0])}
          />
        </div>
      </div>

      {message && (
        <p role="status" className={`rounded-2xl p-3.5 text-sm leading-relaxed ${message.tone === "good" ? "bg-good-soft" : "bg-bad-soft"}`}>
          {message.text}
        </p>
      )}

      <div className="border-t border-line pt-5">
        <Button variant="danger" onClick={() => setConfirmDelete(true)}>
          <Trash2 size={16} aria-hidden />
          Delete everything on this device
        </Button>
      </div>

      <ConfirmDialog
        open={confirmDelete}
        title="Delete everything?"
        confirmLabel="Delete everything"
        danger
        onCancel={() => setConfirmDelete(false)}
        onConfirm={() => {
          setConfirmDelete(false);
          void deleteEverything().then(() => setMessage({ tone: "good", text: "Everything was deleted from this device." }));
        }}
      >
        All sessions, recordings, your streak and your settings are removed from this device. This cannot be undone.
        Export a backup first if you want to keep your history.
      </ConfirmDialog>
    </Section>
  );
}
