"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { buttonClass } from "@/components/ui/Button";
import { SessionRunner } from "./SessionRunner";

/** Reads which session to run from the address and hands it to the runner. */
export function SessionScreen() {
  const run = useSearchParams().get("run");

  if (!run) {
    return (
      <div className="relative z-10 mx-auto flex min-h-dvh max-w-sm flex-col items-center justify-center px-6 text-center">
        <h1 className="text-xl font-semibold">No session selected</h1>
        <p className="mt-2 text-[15px] leading-relaxed text-muted">Start today&apos;s session from the home screen.</p>
        <Link href="/" replace className={buttonClass("primary", "lg", "mt-6 w-full")}>
          Go to today
        </Link>
      </div>
    );
  }

  return <SessionRunner key={run} sessionId={run} />;
}
