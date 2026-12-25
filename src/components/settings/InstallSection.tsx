"use client";

import { Button } from "@/components/ui/Button";
import { StatusDot } from "@/components/ui/Chip";
import { BRAND } from "@/lib/brand";
import { useHydrated, useStandalone } from "@/lib/client/hooks";
import { detectPlatform, promptInstall, useCanInstall } from "@/lib/client/install";
import { Section } from "./Section";

/** How to put the app on the home screen, for the device in hand. */
export function InstallSection() {
  const hydrated = useHydrated();
  const standalone = useStandalone();
  const canInstall = useCanInstall();
  const platform = hydrated ? detectPlatform() : "desktop";

  return (
    <Section id="install" title="Install the app">
      {standalone ? (
        <p className="flex items-center gap-2 text-sm text-muted">
          <StatusDot tone="good" /> Installed. You are using {BRAND.name} as an app.
        </p>
      ) : canInstall ? (
        <div>
          <p className="text-sm leading-relaxed text-muted">
            Install {BRAND.name} to open it full screen from its own icon. It is the same app, with nothing to download
            from a store.
          </p>
          <Button className="mt-3" onClick={() => void promptInstall()}>
            Install {BRAND.name}
          </Button>
        </div>
      ) : platform === "ios" ? (
        <div className="text-sm leading-relaxed text-muted">
          <p>On iPhone and iPad:</p>
          <ol className="mt-2 list-decimal space-y-1 pl-5">
            <li>Tap the Share button in the browser toolbar.</li>
            <li>Choose “Add to Home Screen”.</li>
            <li>Open {BRAND.name} from its new icon.</li>
          </ol>
          <p className="mt-2">
            This also protects your history. Safari clears the data of websites you have not opened for about a week,
            but not of apps on the Home Screen.
          </p>
        </div>
      ) : platform === "android" ? (
        <p className="text-sm leading-relaxed text-muted">
          On Android, open the browser menu and choose “Install app” or “Add to Home screen”.
        </p>
      ) : (
        <p className="text-sm leading-relaxed text-muted">
          In Chrome or Edge, use the install icon at the right end of the address bar. In Safari on a Mac, choose File,
          then “Add to Dock”.
        </p>
      )}
    </Section>
  );
}
