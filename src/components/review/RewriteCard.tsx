"use client";

import { Check, Copy, Square, Volume2 } from "lucide-react";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/Button";
import { countWords } from "@/lib/analysis/text";

interface RewriteCardProps {
  rewrite: string;
}

/** Splits text into plain runs and [placeholders], so the placeholders can be marked. */
function splitPlaceholders(text: string): { text: string; placeholder: boolean }[] {
  return text
    .split(/(\[[^\]\n]{1,60}\])/g)
    .filter(Boolean)
    .map((part) => ({ text: part, placeholder: /^\[.*\]$/.test(part) }));
}

/**
 * The executive rewrite: the same message, said the way a well-prepared
 * senior speaker would say it. It can be copied or read aloud by the device.
 */
export function RewriteCard({ rewrite }: RewriteCardProps) {
  const [copied, setCopied] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const words = countWords(rewrite);
  const seconds = Math.max(1, Math.round((words / 150) * 60));
  const hasPlaceholders = /\[[^\]]+\]/.test(rewrite);
  const canSpeak = typeof window !== "undefined" && "speechSynthesis" in window;

  // Stop reading when the card goes away.
  useEffect(() => {
    return () => {
      if (typeof window !== "undefined" && "speechSynthesis" in window) window.speechSynthesis.cancel();
    };
  }, []);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(rewrite);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard access can be refused. Nothing is lost: the text stays selectable.
    }
  };

  const toggleSpeech = () => {
    const synth = window.speechSynthesis;
    if (speaking) {
      synth.cancel();
      setSpeaking(false);
      return;
    }
    const utterance = new SpeechSynthesisUtterance(rewrite.replace(/[[\]]/g, ""));
    utterance.rate = 0.98;
    utterance.onend = () => setSpeaking(false);
    utterance.onerror = () => setSpeaking(false);
    synth.cancel();
    synth.speak(utterance);
    setSpeaking(true);
  };

  return (
    <div>
      <blockquote className="select-text rounded-2xl border border-line bg-surface-2 p-4 text-[15px] leading-7 text-ink">
        {splitPlaceholders(rewrite).map((part, index) =>
          part.placeholder ? (
            <span key={index} className="rounded-md bg-accent-soft px-1 font-medium text-accent-text">
              {part.text}
            </span>
          ) : (
            <span key={index}>{part.text}</span>
          ),
        )}
      </blockquote>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <Button size="sm" variant="secondary" onClick={copy}>
          {copied ? <Check size={14} aria-hidden /> : <Copy size={14} aria-hidden />}
          {copied ? "Copied" : "Copy"}
        </Button>
        {canSpeak && (
          <Button size="sm" variant="secondary" onClick={toggleSpeech} aria-pressed={speaking}>
            {speaking ? <Square size={13} fill="currentColor" aria-hidden /> : <Volume2 size={14} aria-hidden />}
            {speaking ? "Stop" : "Listen"}
          </Button>
        )}
        <span className="tnum ml-auto text-xs text-muted">
          {words} words, about {seconds} seconds
        </span>
      </div>
      {hasPlaceholders && (
        <p className="mt-3 text-xs leading-relaxed text-muted">
          Words in [brackets] are details you did not say. Have them ready next time.
        </p>
      )}
    </div>
  );
}
