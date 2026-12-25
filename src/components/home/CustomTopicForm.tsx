"use client";

import { useId, useState } from "react";
import { Button } from "@/components/ui/Button";
import { FRAMEWORK_LIST } from "@/lib/frameworks";
import type { FrameworkId } from "@/lib/types";

interface CustomTopicFormProps {
  busy: boolean;
  onStart: (topic: string, framework: FrameworkId) => void;
  onCancel: () => void;
}

/** Lets the user practise something real from their own week. */
export function CustomTopicForm({ busy, onStart, onCancel }: CustomTopicFormProps) {
  const [topic, setTopic] = useState("");
  const [framework, setFramework] = useState<FrameworkId>("bluf");
  const topicId = useId();
  const frameworkId = useId();
  const clean = topic.trim();
  const chosen = FRAMEWORK_LIST.find((f) => f.id === framework);

  return (
    <form
      className="mt-4 animate-fade border-t border-line pt-4"
      onSubmit={(event) => {
        event.preventDefault();
        if (clean.length >= 4) onStart(clean, framework);
      }}
    >
      <label htmlFor={topicId} className="text-sm font-medium">
        What do you need to say?
      </label>
      <textarea
        id={topicId}
        value={topic}
        onChange={(event) => setTopic(event.target.value)}
        rows={2}
        maxLength={240}
        placeholder="For example: ask my manager for two more engineers for the launch"
        className="mt-2 w-full resize-none rounded-2xl border border-line bg-surface-2 px-4 py-3 leading-snug text-ink placeholder:text-faint focus:border-accent focus:outline-none"
      />

      <label htmlFor={frameworkId} className="mt-3 block text-sm font-medium">
        Structure
      </label>
      <select
        id={frameworkId}
        value={framework}
        onChange={(event) => setFramework(event.target.value as FrameworkId)}
        className="mt-2 h-12 w-full rounded-2xl border border-line bg-surface-2 px-3 text-ink focus:border-accent focus:outline-none"
      >
        {FRAMEWORK_LIST.map((f) => (
          <option key={f.id} value={f.id}>
            {f.name}
          </option>
        ))}
      </select>
      {chosen && <p className="mt-1.5 text-xs text-muted">Best for: {chosen.bestFor.toLowerCase()}.</p>}

      <div className="mt-4 flex gap-2">
        <Button type="submit" className="flex-1" disabled={busy || clean.length < 4}>
          Start with this topic
        </Button>
        <Button variant="ghost" onClick={onCancel}>
          Cancel
        </Button>
      </div>
    </form>
  );
}
