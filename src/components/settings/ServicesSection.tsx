"use client";

import { RefreshCw } from "lucide-react";
import { useId, useState } from "react";
import { Button } from "@/components/ui/Button";
import { StatusDot } from "@/components/ui/Chip";
import type { CachedServerStatus } from "@/lib/client/db";
import { saveSettings } from "@/lib/client/repo";
import { refreshServerStatus } from "@/lib/client/status";
import { Section } from "./Section";

const PROVIDER_NAMES: Record<string, string> = {
  deepgram: "Deepgram",
  groq: "Groq",
  anthropic: "Claude",
};

function describe(service: { provider: string; model: string | null }, kind: "stt" | "coach") {
  if (service.provider === "mock") {
    return { live: false, text: kind === "stt" ? "Not connected. Sample transcripts are shown." : "Not connected. Sample coaching is shown." };
  }
  if (service.provider === "rules") {
    return { live: false, text: "Built-in coach. It measures delivery but cannot judge the message or rewrite it." };
  }
  const name = PROVIDER_NAMES[service.provider] ?? service.provider;
  return { live: true, text: service.model ? `${name} · ${service.model}` : name };
}

interface ServicesSectionProps {
  status: CachedServerStatus | null | undefined;
  passcode: string;
}

/** Which AI services the server is connected to, and the access code if one is needed. */
export function ServicesSection({ status, passcode }: ServicesSectionProps) {
  const [checking, setChecking] = useState(false);
  const [code, setCode] = useState(passcode);
  const [saved, setSaved] = useState<"idle" | "accepted" | "rejected" | "unreachable">("idle");
  const codeId = useId();

  const check = async () => {
    setChecking(true);
    try {
      return await refreshServerStatus();
    } finally {
      setChecking(false);
    }
  };

  const saveCode = async () => {
    await saveSettings({ passcode: code.trim() });
    const fresh = await check();
    setSaved(fresh === null ? "unreachable" : fresh.authorized ? "accepted" : "rejected");
  };

  const stt = status ? describe(status.stt, "stt") : null;
  const coach = status ? describe(status.coach, "coach") : null;
  const needsCode = Boolean(status?.passcodeRequired) || passcode !== "";

  return (
    <Section id="services" title="AI services">
      {status === undefined ? (
        <p className="text-sm text-muted">Checking…</p>
      ) : status === null ? (
        <p className="text-sm leading-relaxed text-muted">
          The server could not be reached, so the connection status is unknown. You can still record.
        </p>
      ) : (
        <dl className="space-y-4">
          <div>
            <dt className="text-sm font-medium">Speech to text</dt>
            <dd className="mt-1 flex items-start gap-2 text-sm leading-relaxed text-muted">
              <StatusDot tone={stt!.live ? "good" : "mute"} className="mt-1.5" />
              <span>
                {stt!.live ? "Connected: " : ""}
                {stt!.text}
              </span>
            </dd>
          </div>
          <div>
            <dt className="text-sm font-medium">Coach</dt>
            <dd className="mt-1 flex items-start gap-2 text-sm leading-relaxed text-muted">
              <StatusDot tone={coach!.live ? "good" : "mute"} className="mt-1.5" />
              <span>
                {coach!.live ? "Connected: " : ""}
                {coach!.text}
              </span>
            </dd>
          </div>
        </dl>
      )}

      {status?.configError && (
        <p role="alert" className="rounded-2xl bg-bad-soft p-3.5 text-sm leading-relaxed">
          {status.configError}
        </p>
      )}

      {status && (status.demo || status.coach.provider === "rules") && (
        <div className="rounded-2xl bg-accent-soft p-4 text-sm leading-relaxed text-muted">
          <p className="font-semibold text-ink">How to connect</p>
          <p className="mt-1">
            The keys live on the server, never in this app. Whoever deploys it sets them as environment variables and
            redeploys:
          </p>
          <ul className="mt-2 list-disc space-y-1 pl-5">
            <li>
              <code className="text-ink">GROQ_API_KEY</code> alone turns on both transcripts and coaching, on a free plan.
            </li>
            <li>
              <code className="text-ink">DEEPGRAM_API_KEY</code> for transcripts that keep every “um”, and{" "}
              <code className="text-ink">ANTHROPIC_API_KEY</code> for coaching by Claude.
            </li>
          </ul>
          <p className="mt-2">The README in the repository has the full steps.</p>
        </div>
      )}

      {needsCode && (
        <form
          onSubmit={(event) => {
            event.preventDefault();
            void saveCode();
          }}
        >
          <label htmlFor={codeId} className="text-sm font-medium">
            Access code
          </label>
          <p className="mt-0.5 text-sm text-muted">
            This deployment asks for a code before it transcribes or coaches, so that strangers cannot run up its bill.
          </p>
          <div className="mt-2 flex gap-2">
            <input
              id={codeId}
              type="password"
              value={code}
              onChange={(event) => {
                setCode(event.target.value);
                setSaved("idle");
              }}
              autoComplete="off"
              className="h-11 min-w-0 flex-1 rounded-2xl border border-line bg-surface-2 px-4 text-ink focus:border-accent focus:outline-none"
            />
            <Button type="submit" disabled={checking}>
              Save
            </Button>
          </div>
          <p className="mt-2 flex min-h-5 items-center gap-2 text-sm text-muted" role="status">
            {saved === "accepted" && (
              <>
                <StatusDot tone="good" /> Code accepted.
              </>
            )}
            {saved === "rejected" && (
              <>
                <StatusDot tone="bad" /> The server did not accept this code.
              </>
            )}
            {saved === "unreachable" && (
              <>
                <StatusDot tone="warn" /> Saved, but the server could not be reached to check it.
              </>
            )}
            {saved === "idle" && status?.passcodeRequired && status.authorized && (
              <>
                <StatusDot tone="good" /> The saved code is accepted.
              </>
            )}
            {saved === "idle" && status?.passcodeRequired && !status.authorized && (
              <>
                <StatusDot tone="warn" />
                {passcode ? "The saved code is not accepted." : "Enter the code to turn on transcripts and coaching."}
              </>
            )}
          </p>
        </form>
      )}

      <Button variant="secondary" size="sm" disabled={checking} onClick={() => void check()}>
        <RefreshCw size={14} className={checking ? "animate-spin" : undefined} aria-hidden />
        Check the connection again
      </Button>
    </Section>
  );
}
