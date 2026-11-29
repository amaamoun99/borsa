"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { LinkPending } from "@/components/pending";
import { cn } from "@/lib/format";

type Item = { href: string; label: string; icon: string };

export const NAV: Item[] = [
  { href: "/", label: "Dashboard", icon: "M3 12l9-8 9 8M5 10v10h14V10" },
  { href: "/holdings", label: "Holdings", icon: "M4 6h16M4 12h16M4 18h10" },
  { href: "/ipo", label: "IPOs", icon: "M12 3l2.5 5.5L20 9l-4 4 1 6-5-3-5 3 1-6-4-4 5.5-.5z" },
  { href: "/gold", label: "Gold", icon: "M7 8h10l3 9H4l3-9zM10 8l1-3h2l1 3" },
  { href: "/currency", label: "Currency", icon: "M12 3v18M16 7H10a2.5 2.5 0 000 5h4a2.5 2.5 0 010 5H8" },
  { href: "/allocation", label: "Allocation", icon: "M12 3v9l7 4M21 12a9 9 0 11-9-9" },
  { href: "/transactions", label: "Transactions", icon: "M7 7h13l-3-3M17 17H4l3 3" },
  { href: "/prices", label: "Prices", icon: "M3 17l6-6 4 4 8-8M14 7h7v7" },
  { href: "/accounts", label: "Brokers", icon: "M3 21h18M5 21V10l7-5 7 5v11M9 21v-6h6v6" },
  { href: "/assets", label: "Assets", icon: "M12 3l9 5-9 5-9-5 9-5zM3 13l9 5 9-5" },
  { href: "/onboarding", label: "Setup guide", icon: "M9 11l3 3 8-8M20 12v7a2 2 0 01-2 2H6a2 2 0 01-2-2V5a2 2 0 012-2h9" },
];
const MOBILE_MAIN = ["/", "/holdings", "/allocation", "/transactions"];

function Icon({ d, className }: { d: string; className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={cn("size-5 shrink-0", className)} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <path d={d} />
    </svg>
  );
}

const isActive = (path: string, href: string) => (href === "/" ? path === "/" : path.startsWith(href));

export function SidebarNav() {
  const path = usePathname();
  return (
    <nav className="space-y-1">
      {NAV.map((n) => (
        <Link
          key={n.href}
          href={n.href}
          className={cn(
            "flex min-h-11 items-center gap-3 rounded-xl px-3 text-sm font-medium transition-colors",
            isActive(path, n.href) ? "bg-brand-soft text-brand-dark" : "text-muted hover:bg-surface hover:text-ink",
          )}
        >
          <Icon d={n.icon} />
          {n.label}
          <LinkPending />
        </Link>
      ))}
    </nav>
  );
}

export function BottomNav() {
  const path = usePathname();
  const [open, setOpen] = useState(false);
  useEffect(() => setOpen(false), [path]);
  const main = NAV.filter((n) => MOBILE_MAIN.includes(n.href));
  const more = NAV.filter((n) => !MOBILE_MAIN.includes(n.href));
  const moreActive = more.some((n) => isActive(path, n.href));
  return (
    <>
      {open && (
        <div className="fixed inset-0 z-40 bg-ink/20 lg:hidden" onClick={() => setOpen(false)}>
          <div className="pb-safe absolute inset-x-3 bottom-20 rounded-2xl border border-line bg-white p-2 shadow-xl" onClick={(e) => e.stopPropagation()}>
            {more.map((n) => (
              <Link key={n.href} href={n.href} className="flex min-h-12 items-center gap-3 rounded-xl px-3 text-sm font-medium text-ink hover:bg-surface">
                <Icon d={n.icon} className="text-muted" />
                {n.label}
                <LinkPending />
              </Link>
            ))}
          </div>
        </div>
      )}
      <nav className="pb-safe fixed inset-x-0 bottom-0 z-40 border-t border-line bg-white/95 backdrop-blur lg:hidden">
        <div className="grid grid-cols-5">
          {main.map((n) => (
            <Link
              key={n.href}
              href={n.href}
              className={cn("relative flex min-h-16 flex-col items-center justify-center gap-1 text-[11px] font-medium", isActive(path, n.href) ? "text-brand" : "text-muted")}
            >
              <Icon d={n.icon} />
              {n.label}
              <LinkPending className="absolute top-2 right-3 ml-0 size-3.5" />
            </Link>
          ))}
          <button
            onClick={() => setOpen((o) => !o)}
            className={cn("flex min-h-16 flex-col items-center justify-center gap-1 text-[11px] font-medium", moreActive || open ? "text-brand" : "text-muted")}
            aria-expanded={open}
          >
            <Icon d="M5 12h.01M12 12h.01M19 12h.01" className="stroke-[3]" />
            More
          </button>
        </div>
      </nav>
    </>
  );
}

export function PrivacyToggle({ className }: { className?: string }) {
  const [on, setOn] = useState(false);
  useEffect(() => setOn(document.documentElement.dataset.private === "true"), []);
  const toggle = () => {
    const next = !on;
    setOn(next);
    document.documentElement.dataset.private = next ? "true" : "false";
    try {
      localStorage.setItem("borsa:private", next ? "1" : "0");
    } catch {}
  };
  return (
    <button
      onClick={toggle}
      title={on ? "Show amounts" : "Hide amounts"}
      aria-pressed={on}
      className={cn("grid size-11 place-items-center rounded-xl text-muted hover:bg-surface hover:text-ink", className)}
    >
      <Icon
        d={
          on
            ? "M3 3l18 18M10.6 10.6a2 2 0 002.8 2.8M9.9 5.1A9.8 9.8 0 0112 5c5 0 9 4.5 10 7-.4 1-1.2 2.3-2.4 3.6M6.1 6.1C4 7.5 2.6 9.6 2 12c1 2.5 5 7 10 7 1.7 0 3.3-.5 4.6-1.3"
            : "M2 12c1-2.5 5-7 10-7s9 4.5 10 7c-1 2.5-5 7-10 7S3 14.5 2 12zM12 15a3 3 0 100-6 3 3 0 000 6z"
        }
      />
    </button>
  );
}
