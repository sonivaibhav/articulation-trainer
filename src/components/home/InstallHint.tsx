"use client";

import { Share, Smartphone } from "lucide-react";
import { Banner } from "@/components/ui/Banner";
import { Button } from "@/components/ui/Button";
import { KV } from "@/lib/client/db";
import { useHydrated, useStandalone, useStored } from "@/lib/client/hooks";
import { detectPlatform, promptInstall, useCanInstall } from "@/lib/client/install";
import { setValue } from "@/lib/client/repo";
import { BRAND } from "@/lib/brand";

/**
 * Suggests putting the app on the home screen. Chrome and Edge offer a real
 * install button. On iPhone and iPad the user adds it from the share menu, and
 * there it matters more: Safari clears the data of sites that are not on the
 * home screen after about a week without a visit.
 */
export function InstallHint() {
  const hydrated = useHydrated();
  const standalone = useStandalone();
  const canInstall = useCanInstall();
  const dismissed = useStored<boolean>(KV.installHintDismissed, false);

  if (!hydrated || standalone || dismissed !== false) return null;
  const platform = detectPlatform();
  const dismiss = () => void setValue(KV.installHintDismissed, true);

  if (canInstall) {
    return (
      <Banner
        icon={<Smartphone size={18} aria-hidden />}
        title={`Install ${BRAND.name}`}
        action={
          <div className="flex gap-2">
            <Button size="sm" onClick={() => void promptInstall()}>
              Install
            </Button>
            <Button size="sm" variant="ghost" onClick={dismiss}>
              Not now
            </Button>
          </div>
        }
      >
        It opens full screen from its own icon, like any other app.
      </Banner>
    );
  }

  if (platform === "ios") {
    return (
      <Banner
        icon={<Share size={18} aria-hidden />}
        title="Add it to your Home Screen"
        action={
          <Button size="sm" variant="ghost" className="-ml-3" onClick={dismiss}>
            Not now
          </Button>
        }
      >
        Tap the Share button, then “Add to Home Screen”. It then opens like an app, and your history is safe from
        Safari&apos;s clean-up of sites you have not visited for a week.
      </Banner>
    );
  }

  return null;
}
