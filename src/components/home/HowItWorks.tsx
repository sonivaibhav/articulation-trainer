import { ClipboardCheck, Mic, Timer } from "lucide-react";

const STEPS = [
  {
    icon: Timer,
    title: "One minute to prepare",
    text: "You get a realistic work situation and a structure to answer it with.",
  },
  {
    icon: Mic,
    title: "Three timed takes, out loud",
    text: "Say it, then say it tighter, then handle a pushback question.",
  },
  {
    icon: ClipboardCheck,
    title: "Three minutes of review",
    text: "Pace, filler words, whether your point came first, and how an executive would have said it.",
  },
];

/** Shown before the first session, in place of the statistics. */
export function HowItWorks() {
  return (
    <section aria-labelledby="how-it-works">
      <h2 id="how-it-works" className="text-sm font-semibold text-muted">
        How a session works
      </h2>
      <ol className="mt-3 space-y-3">
        {STEPS.map(({ icon: Icon, title, text }) => (
          <li key={title} className="flex gap-4 rounded-2xl border border-line bg-surface p-4">
            <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-accent-soft">
              <Icon size={19} className="text-accent-text" aria-hidden />
            </span>
            <div>
              <p className="font-semibold leading-snug">{title}</p>
              <p className="mt-0.5 text-sm leading-relaxed text-muted">{text}</p>
            </div>
          </li>
        ))}
      </ol>
    </section>
  );
}
