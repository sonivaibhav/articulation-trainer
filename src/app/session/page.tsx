import type { Metadata } from "next";
import { Suspense } from "react";
import { SessionScreen } from "@/components/session/SessionScreen";

export const metadata: Metadata = { title: "Session" };

export default function SessionPage() {
  return (
    <Suspense fallback={<div className="min-h-dvh" />}>
      <SessionScreen />
    </Suspense>
  );
}
