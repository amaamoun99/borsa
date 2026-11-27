"use client";

import { useState, type ReactNode } from "react";
import { cn } from "@/lib/format";

export function DonutTabs({ tabs }: { tabs: { key: string; label: string; node: ReactNode }[] }) {
  const [active, setActive] = useState(tabs[0]?.key);
  return (
    <div>
      <div className="mb-4 inline-flex rounded-xl bg-surface p-1">
        {tabs.map((t) => (
          <button
            key={t.key}
            onClick={() => setActive(t.key)}
            className={cn("min-h-9 rounded-lg px-3 text-xs font-medium", active === t.key ? "bg-white text-ink shadow-sm" : "text-muted")}
          >
            {t.label}
          </button>
        ))}
      </div>
      {tabs.find((t) => t.key === active)?.node}
    </div>
  );
}
