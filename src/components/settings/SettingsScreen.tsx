"use client";

import { useEffect, useId, useRef, useState } from "react";
import { Segmented } from "@/components/ui/Segmented";
import { Switch } from "@/components/ui/Switch";
import { BRAND } from "@/lib/brand";
import { cn } from "@/lib/cn";
import { useServerStatus, useSettings } from "@/lib/client/hooks";
import { saveSettings } from "@/lib/client/repo";
import { CATEGORY_LABELS, CATEGORY_ORDER, sessionLengthSec } from "@/lib/scenarios";
import type { ScenarioCategory, Settings } from "@/lib/types";
import { DataSection } from "./DataSection";
import { InstallSection } from "./InstallSection";
import { Section } from "./Section";
import { ServicesSection } from "./ServicesSection";

const ROUND_OPTIONS: { value: Settings["roundSec"]; label: string }[] = [
  { value: 60, label: "1 min" },
  { value: 90, label: "1.5 min" },
  { value: 120, label: "2 min" },
];

const PREP_OPTIONS: { value: Settings["prepSec"]; label: string }[] = [
  { value: 30, label: "30 sec" },
  { value: 60, label: "1 min" },
];

export function SettingsScreen() {
  const settings = useSettings();
  const status = useServerStatus();

  if (settings === undefined) {
    return (
      <div className="space-y-4 pt-1" aria-busy="true" aria-label="Loading">
        <div className="h-8 w-32 rounded bg-surface-2" />
        <div className="h-72 rounded-card border border-line bg-surface" />
      </div>
    );
  }

  const minutes = Math.round(sessionLengthSec(settings.prepSec, settings.roundSec) / 60);
  const toggleCategory = (category: ScenarioCategory) => {
    const selected = settings.categories.includes(category);
    const next = selected ? settings.categories.filter((c) => c !== category) : [...settings.categories, category];
    void saveSettings({ categories: next });
  };

  return (
    <div className="space-y-7 pb-4 pt-1">
      <h1 className="text-[28px] font-semibold tracking-tight">Settings</h1>

      <Section id="session" title="Your session">
        <div>
          <Segmented
            label="Length of the first take"
            options={ROUND_OPTIONS}
            value={settings.roundSec}
            onChange={(roundSec) => void saveSettings({ roundSec })}
          />
          <p className="mt-2 text-sm text-muted">
            The second and third take are a little shorter. A whole session takes about {minutes} minutes.
          </p>
        </div>
        <Segmented
          label="Preparation time"
          options={PREP_OPTIONS}
          value={settings.prepSec}
          onChange={(prepSec) => void saveSettings({ prepSec })}
        />
        <Switch
          label="Sound cues"
          description="A short tone when a take starts and when it ends."
          checked={settings.soundCues}
          onChange={(soundCues) => void saveSettings({ soundCues })}
        />
      </Section>

      <Section id="practice" title="What you practise">
        <fieldset>
          <legend className="text-sm font-medium">Situations</legend>
          <p className="mt-0.5 text-sm text-muted">
            {settings.categories.length === 0
              ? "All kinds are included. Pick some to focus on them."
              : "Daily scenarios come from the kinds you picked."}
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            {CATEGORY_ORDER.map((category) => {
              const selected = settings.categories.includes(category);
              return (
                <button
                  key={category}
                  type="button"
                  aria-pressed={selected}
                  onClick={() => toggleCategory(category)}
                  className={cn(
                    "min-h-10 rounded-full border px-3.5 text-sm font-medium transition",
                    selected
                      ? "border-transparent bg-accent-solid text-white"
                      : "border-line bg-surface-2 text-muted hover:border-line-strong hover:text-ink",
                  )}
                >
                  {CATEGORY_LABELS[category]}
                </button>
              );
            })}
          </div>
        </fieldset>
        <ProfileField initial={settings.profile} />
      </Section>

      <ServicesSection status={status} passcode={settings.passcode} />

      <DataSection settings={settings} />

      <InstallSection />

      <Section id="privacy" title="Privacy">
        <div className="space-y-2.5 text-sm leading-relaxed text-muted">
          <p>
            To review a take, the app sends the recording to the speech-to-text service and the transcript to the AI
            coach. Both go through this app&apos;s own server, which passes them on and keeps no copy.
          </p>
          <p>
            Those services handle what they receive under their own terms. Avoid saying anything confidential in a
            take, such as real customer names or unreleased numbers.
          </p>
          <p>Everything else, including the recordings themselves, stays on this device.</p>
        </div>
      </Section>

      <p className="text-center text-xs text-faint">
        {BRAND.name} · {BRAND.tagline}
        {process.env.NEXT_PUBLIC_BUILD_ID ? ` · build ${process.env.NEXT_PUBLIC_BUILD_ID}` : ""}
      </p>
    </div>
  );
}

/** A note about the user's role. It is saved shortly after typing stops and when the field is left. */
function ProfileField({ initial }: { initial: string }) {
  const [text, setText] = useState(initial);
  const id = useId();
  const timer = useRef<number | null>(null);

  const save = (value: string) => {
    if (timer.current !== null) window.clearTimeout(timer.current);
    timer.current = null;
    void saveSettings({ profile: value.trim().slice(0, 400) });
  };

  useEffect(
    () => () => {
      if (timer.current !== null) window.clearTimeout(timer.current);
    },
    [],
  );

  return (
    <div>
      <label htmlFor={id} className="text-sm font-medium">
        About you <span className="font-normal text-muted">(optional)</span>
      </label>
      <p className="mt-0.5 text-sm text-muted">
        Your role and who you usually speak to. The coach uses it to make the rewrite sound like you.
      </p>
      <textarea
        id={id}
        value={text}
        rows={3}
        maxLength={400}
        placeholder="For example: engineering manager, I present to VPs and to customers"
        onChange={(event) => {
          const value = event.target.value;
          setText(value);
          if (timer.current !== null) window.clearTimeout(timer.current);
          timer.current = window.setTimeout(() => save(value), 700);
        }}
        onBlur={() => save(text)}
        className="mt-2 w-full resize-none rounded-2xl border border-line bg-surface-2 px-4 py-3 leading-snug text-ink placeholder:text-faint focus:border-accent focus:outline-none"
      />
    </div>
  );
}
