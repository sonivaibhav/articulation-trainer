"use client";

import { ChartNoAxesCombined, House, Settings2 } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/cn";

const TABS = [
  { href: "/", label: "Today", icon: House },
  { href: "/history", label: "Progress", icon: ChartNoAxesCombined },
  { href: "/settings", label: "Settings", icon: Settings2 },
] as const;

/** The three main screens. Pinned to the bottom, above the phone's home indicator. */
export function BottomNav() {
  const pathname = usePathname();
  return (
    <nav
      aria-label="Main"
      className="safe-bottom fixed inset-x-0 bottom-0 z-20 border-t border-line bg-bg/85 backdrop-blur-lg"
    >
      <ul className="mx-auto flex max-w-xl px-3 pt-1.5">
        {TABS.map(({ href, label, icon: Icon }) => {
          const active = href === "/" ? pathname === "/" : pathname.startsWith(href);
          return (
            <li key={href} className="flex-1">
              <Link
                href={href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "flex h-12 flex-col items-center justify-center gap-0.5 rounded-xl text-[11px] font-medium transition",
                  active ? "text-ink" : "text-faint hover:text-muted",
                )}
              >
                <Icon size={21} strokeWidth={active ? 2.4 : 2} className={active ? "text-accent-text" : undefined} aria-hidden />
                {label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
