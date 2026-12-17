import { cn } from "@/lib/utils";
import type { SemanticTone } from "@/lib/formatters";

const TONE_CLASSES: Record<SemanticTone, string> = {
  success:
    "border-emerald-500/25 bg-emerald-500/10 text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-500/15 dark:text-emerald-400",
  warning:
    "border-amber-500/30 bg-amber-500/10 text-amber-700 dark:border-amber-500/30 dark:bg-amber-500/15 dark:text-amber-400",
  danger:
    "border-rose-500/30 bg-rose-500/10 text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/15 dark:text-rose-400",
  info:
    "border-sky-500/25 bg-sky-500/10 text-sky-700 dark:border-sky-500/30 dark:bg-sky-500/15 dark:text-sky-400",
  neutral:
    "border-zinc-400/30 bg-zinc-500/10 text-zinc-700 dark:border-zinc-500/30 dark:bg-zinc-500/15 dark:text-zinc-300",
};

const DOT_CLASSES: Record<SemanticTone, string> = {
  success: "bg-emerald-500",
  warning: "bg-amber-500",
  danger: "bg-rose-500",
  info: "bg-sky-500",
  neutral: "bg-zinc-400",
};

export function StatusBadge({
  label,
  tone,
  showDot = true,
  className,
}: {
  label: string;
  tone: SemanticTone;
  showDot?: boolean;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 text-xs font-medium whitespace-nowrap",
        TONE_CLASSES[tone],
        className
      )}
    >
      {showDot && <span className={cn("size-1.5 rounded-full shrink-0", DOT_CLASSES[tone])} />}
      {label}
    </span>
  );
}

export function StatusDot({ tone, className }: { tone: SemanticTone; className?: string }) {
  return <span className={cn("inline-block size-2 rounded-full shrink-0", DOT_CLASSES[tone], className)} />;
}
