import { BRAND } from "@/lib/brand";
import { cn } from "@/lib/cn";

/**
 * The mark is an inverted pyramid: three bars, longest first. It is the idea
 * of the product in one shape: the biggest thing comes first.
 */
export function LogoMark({ size = 28, className }: { size?: number; className?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden className={className}>
      <rect width="32" height="32" rx="9" fill="var(--accent-solid)" />
      <rect x="6" y="8.5" width="20" height="3.6" rx="1.8" fill="#fff" />
      <rect x="6" y="14.2" width="13.5" height="3.6" rx="1.8" fill="#fff" opacity="0.82" />
      <rect x="6" y="19.9" width="7.5" height="3.6" rx="1.8" fill="#fff" opacity="0.62" />
    </svg>
  );
}

export function Logo({ className }: { className?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-2.5", className)}>
      <LogoMark />
      <span className="text-[17px] font-semibold tracking-tight">{BRAND.name}</span>
    </span>
  );
}
