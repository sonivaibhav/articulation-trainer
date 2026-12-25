import { X } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "@/lib/cn";

const STEPS = ["Prepare", "Take 1", "Take 2", "Take 3", "Review"];

interface SessionChromeProps {
  /** 0 is preparation, 1 to 3 are the takes, 4 is the review. Null hides the progress bar. */
  step: number | null;
  onClose: () => void;
  closeLabel?: string;
  children: ReactNode;
  /** Pinned to the bottom of the screen, above the home indicator. */
  footer?: ReactNode;
}

/** The frame around every stage of a session: close button, progress and a pinned action area. */
export function SessionChrome({ step, onClose, closeLabel = "End session", children, footer }: SessionChromeProps) {
  return (
    <div className="relative z-10 mx-auto flex min-h-dvh w-full max-w-xl flex-col px-5">
      <header className="safe-top flex items-center gap-4 pb-3">
        <button
          type="button"
          onClick={onClose}
          aria-label={closeLabel}
          className="-ml-2 grid size-11 shrink-0 place-items-center rounded-full text-muted transition hover:bg-surface-2 hover:text-ink"
        >
          <X size={22} aria-hidden />
        </button>
        {step !== null && (
          <ol className="flex flex-1 items-center gap-1.5" aria-label="Session progress">
            {STEPS.map((label, index) => (
              <li
                key={label}
                aria-current={index === step ? "step" : undefined}
                className={cn(
                  "h-1.5 flex-1 rounded-full transition-colors duration-500",
                  index < step ? "bg-accent" : index === step ? "bg-accent" : "bg-surface-2",
                  index === step && "opacity-100",
                  index < step && "opacity-45",
                )}
              >
                <span className="sr-only">
                  {label}
                  {index < step ? ", done" : index === step ? ", current" : ""}
                </span>
              </li>
            ))}
          </ol>
        )}
        <span className="w-9 shrink-0" aria-hidden />
      </header>
      <main className="flex flex-1 flex-col pb-6">{children}</main>
      {footer ? (
        <div className="safe-bottom sticky bottom-0 -mx-5 border-t border-line bg-bg/90 px-5 pt-3 backdrop-blur-md">
          {footer}
        </div>
      ) : null}
    </div>
  );
}
