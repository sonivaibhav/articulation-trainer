import type { Metadata } from "next";
import { Suspense } from "react";
import { HistoryScreen } from "@/components/history/HistoryScreen";

export const metadata: Metadata = { title: "Progress" };

export default function HistoryPage() {
  return (
    <Suspense fallback={<div className="h-72" />}>
      <HistoryScreen />
    </Suspense>
  );
}
