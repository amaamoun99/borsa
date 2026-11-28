"use client";

import { useLinkStatus } from "next/link";
import { useFormStatus } from "react-dom";
import { cn } from "@/lib/format";

export function Spinner({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={cn("size-4 animate-spin", className)} fill="none" aria-hidden="true">
      <circle cx="12" cy="12" r="9" stroke="currentColor" strokeOpacity="0.25" strokeWidth="3" />
      <path d="M21 12a9 9 0 00-9-9" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
    </svg>
  );
}

/** Put inside a <Link>: shows a spinner while that link's page is loading. */
export function LinkPending({ className }: { className?: string }) {
  const { pending } = useLinkStatus();
  return pending ? <Spinner className={cn("ml-auto text-brand", className)} /> : null;
}

/** Put inside a <form>: shows "Saving…" while its server action runs. */
export function FormPending({ className, label = "Saving…" }: { className?: string; label?: string }) {
  const { pending } = useFormStatus();
  if (!pending) return null;
  return (
    <span className={cn("inline-flex items-center gap-1.5 text-xs text-muted", className)} role="status">
      <Spinner className="size-3.5" />
      {label}
    </span>
  );
}

/** Dims its children while the surrounding form submits. */
export function PendingDim({ children }: { children: React.ReactNode }) {
  const { pending } = useFormStatus();
  return <div className={cn("transition-opacity", pending && "pointer-events-none opacity-50")}>{children}</div>;
}
