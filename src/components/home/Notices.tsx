import { FlaskConical, KeyRound, TriangleAlert, WifiOff } from "lucide-react";
import Link from "next/link";
import { Banner } from "@/components/ui/Banner";
import { buttonClass } from "@/components/ui/Button";
import type { CachedServerStatus } from "@/lib/client/db";

interface NoticesProps {
  status: CachedServerStatus | null | undefined;
  online: boolean;
}

/** Things the user should know before starting: offline, demo mode, a missing access code. */
export function Notices({ status, online }: NoticesProps) {
  const notices: React.ReactNode[] = [];

  if (!online) {
    notices.push(
      <Banner key="offline" tone="warn" icon={<WifiOff size={18} aria-hidden />} title="You are offline">
        You can still record. Your takes are reviewed as soon as you are back online.
      </Banner>,
    );
  }

  if (status?.configError) {
    notices.push(
      <Banner key="config" tone="bad" icon={<TriangleAlert size={18} aria-hidden />} title="The server settings need attention">
        {status.configError}
      </Banner>,
    );
  } else if (status?.passcodeRequired && !status.authorized) {
    notices.push(
      <Banner
        key="passcode"
        tone="warn"
        icon={<KeyRound size={18} aria-hidden />}
        title="Access code needed"
        action={
          <Link href="/settings#services" className={buttonClass("secondary", "sm")}>
            Enter the code
          </Link>
        }
      >
        This app is protected by an access code. Without it your takes are recorded but not reviewed.
      </Banner>,
    );
  } else if (status?.demo) {
    notices.push(
      <Banner key="demo" tone="info" icon={<FlaskConical size={18} aria-hidden />}>
        <span className="font-semibold text-ink">Demo mode.</span> Recording and your streak are real. The transcript
        and coaching are samples until the AI is connected.{" "}
        <Link href="/settings#services" className="font-medium text-accent-text underline underline-offset-2">
          How to connect
        </Link>
      </Banner>,
    );
  }

  if (notices.length === 0) return null;
  return <div className="space-y-3">{notices}</div>;
}
