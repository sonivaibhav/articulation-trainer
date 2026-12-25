import type { ReactNode } from "react";
import { Card } from "@/components/ui/Card";

interface SectionProps {
  id: string;
  title: string;
  children: ReactNode;
}

/** A titled group of settings. The id lets other screens link straight to it. */
export function Section({ id, title, children }: SectionProps) {
  return (
    <section id={id} aria-labelledby={`${id}-title`} className="scroll-mt-6">
      <h2 id={`${id}-title`} className="text-sm font-semibold text-muted">
        {title}
      </h2>
      <Card className="mt-3 space-y-5">{children}</Card>
    </section>
  );
}
