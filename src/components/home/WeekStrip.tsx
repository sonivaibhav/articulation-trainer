import { Check } from "lucide-react";
import { cn } from "@/lib/cn";
import { parseDateKey, weekdayInitial } from "@/lib/dates";
import type { DayCell } from "@/lib/streaks";

/** The last seven days as a row of dots: practised or not, with today marked. */
export function WeekStrip({ days, className }: { days: DayCell[]; className?: string }) {
  return (
    <ol className={cn("flex justify-between gap-1", className)} aria-label="Practice in the last seven days">
      {days.map((day) => {
        const name = parseDateKey(day.dateKey).toLocaleDateString(undefined, { weekday: "long" });
        return (
          <li key={day.dateKey} className="flex flex-1 flex-col items-center gap-1.5">
            <span className={cn("text-[11px] font-medium", day.isToday ? "text-ink" : "text-faint")} aria-hidden>
              {weekdayInitial(day.dateKey)}
            </span>
            <span
              className={cn(
                "grid size-8 place-items-center rounded-full border",
                day.done
                  ? "border-transparent bg-accent-solid text-white"
                  : day.isToday
                    ? "border-accent bg-transparent"
                    : "border-line bg-surface-2",
              )}
            >
              {day.done ? <Check size={15} strokeWidth={3} aria-hidden /> : null}
              <span className="sr-only">
                {name}
                {day.isToday ? ", today" : ""}: {day.done ? "practised" : "no practice"}
              </span>
            </span>
          </li>
        );
      })}
    </ol>
  );
}
