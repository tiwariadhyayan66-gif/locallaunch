import { cn } from "@/lib/utils";
import type { ReactNode } from "react";

export function Wordmark({ className, compact = false }: { className?: string; compact?: boolean }) {
  return (
    <span className={cn("inline-flex items-baseline gap-2", className)}>
      <span
        aria-hidden
        className="inline-flex h-6 w-6 translate-y-0.5 items-center justify-center rounded-[3px] bg-clay text-paper"
      >
        <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.6">
          <path d="M5 10h11v4a5 5 0 0 1-5 5H10a5 5 0 0 1-5-5v-4Z" />
          <path d="M16 11h2.2a2.3 2.3 0 0 1 0 4.6H16" />
          <path d="M8 6.5c.6-.6.6-1.4 0-2M11.5 6.5c.6-.6.6-1.4 0-2" strokeLinecap="round" />
        </svg>
      </span>
      <span className="font-display text-[1.35rem] leading-none tracking-tight">
        <span className="text-ink">local</span>
        <span className="text-clay">launch</span>
      </span>
      {!compact && (
        <span className="hidden text-[0.625rem] font-semibold uppercase tracking-[0.2em] text-ink-faint sm:inline">
          for cafés
        </span>
      )}
    </span>
  );
}

const TONES = {
  neutral: "bg-paper-3 text-ink-soft border-line-strong",
  success: "bg-sage-soft text-sage border-sage/30",
  warning: "bg-gold-soft text-gold border-gold/30",
  danger: "bg-rust-soft text-rust border-rust/30",
  info: "bg-clay-soft text-clay-dark border-clay/25",
} as const;

export type Tone = keyof typeof TONES;

export function StatusPill({
  tone = "neutral",
  children,
  dot = true,
  className,
}: {
  tone?: Tone;
  children: ReactNode;
  dot?: boolean;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[0.6875rem] font-semibold tracking-wide",
        TONES[tone],
        className,
      )}
    >
      {dot && <span className="h-1.5 w-1.5 rounded-full bg-current" />}
      {children}
    </span>
  );
}

export function Eyebrow({ children, className }: { children: ReactNode; className?: string }) {
  return <p className={cn("eyebrow", className)}>{children}</p>;
}

export function RuleTick({ className }: { className?: string }) {
  return <div className={cn("rule-tick", className)} aria-hidden />;
}

export function EmptyState({
  title,
  description,
  action,
}: {
  title: string;
  description: string;
  action?: ReactNode;
}) {
  return (
    <div className="card-paper flex flex-col items-start gap-3 px-6 py-8">
      <h3 className="display-md text-[1.15rem]">{title}</h3>
      <p className="max-w-md text-sm leading-relaxed text-ink-soft">{description}</p>
      {action}
    </div>
  );
}

export function Field({
  label,
  hint,
  error,
  children,
  required,
}: {
  label: string;
  hint?: string;
  error?: string;
  required?: boolean;
  children: ReactNode;
}) {
  return (
    <label className="flex flex-col gap-1.5">
      <span className="flex items-baseline justify-between gap-3">
        <span className="text-[0.8125rem] font-semibold text-ink">
          {label}
          {required && <span className="ml-0.5 text-clay">*</span>}
        </span>
        {hint && <span className="text-[0.6875rem] text-ink-faint">{hint}</span>}
      </span>
      {children}
      {error && <span className="text-[0.75rem] font-medium text-rust">{error}</span>}
    </label>
  );
}

export function Spinner({ className }: { className?: string }) {
  return (
    <span
      className={cn("inline-block h-3.5 w-3.5 animate-spin rounded-full border-[1.5px] border-current border-t-transparent", className)}
      aria-hidden
    />
  );
}
