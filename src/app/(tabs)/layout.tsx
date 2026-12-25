import type { ReactNode } from "react";
import { BottomNav } from "@/components/shell/BottomNav";

/** The frame shared by the three main screens. */
export default function TabsLayout({ children }: { children: ReactNode }) {
  return (
    <>
      <div className="relative z-10 mx-auto w-full max-w-xl px-5 pb-28">
        <div className="safe-top">{children}</div>
      </div>
      <BottomNav />
    </>
  );
}
