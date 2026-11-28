import { cn } from "@/lib/format";

/** A grey placeholder block with a soft pulse. */
export function Sk({ className }: { className?: string }) {
  return <div className={cn("animate-pulse rounded-lg bg-slate-200/70", className)} />;
}

/** Screen-reader text for a loading region. */
function Busy({ label }: { label: string }) {
  return (
    <span className="sr-only" role="status">
      {label}
    </span>
  );
}

export function HeaderSkeleton({ action = false }: { action?: boolean }) {
  return (
    <div className="mb-5 flex flex-wrap items-end justify-between gap-3 sm:mb-6">
      <div className="space-y-2">
        <Sk className="h-7 w-48" />
        <Sk className="h-4 w-72 max-w-[70vw]" />
      </div>
      {action && <Sk className="h-11 w-36 rounded-xl" />}
    </div>
  );
}

export function CardSkeleton({ className, lines = 3, title = true }: { className?: string; lines?: number; title?: boolean }) {
  return (
    <div className={cn("rounded-2xl border border-line bg-white p-4 sm:p-5", className)}>
      {title && <Sk className="mb-4 h-4 w-32" />}
      <div className="space-y-3">
        {Array.from({ length: lines }).map((_, i) => (
          <Sk key={i} className={cn("h-4", i % 3 === 0 ? "w-full" : i % 3 === 1 ? "w-5/6" : "w-2/3")} />
        ))}
      </div>
    </div>
  );
}

export function KpiSkeletons({ count = 4 }: { count?: number }) {
  return (
    <section className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
      {Array.from({ length: count }).map((_, i) => (
        <div key={i} className={cn("rounded-2xl border p-4 sm:p-5", i === 0 ? "border-brand/20 bg-brand-soft/30" : "border-line bg-white")}>
          <Sk className="h-3 w-24" />
          <Sk className="mt-3 h-7 w-40" />
          <Sk className="mt-2 h-3 w-32" />
        </div>
      ))}
    </section>
  );
}

export function ChartSkeleton({ className, height = "h-64 sm:h-72" }: { className?: string; height?: string }) {
  return (
    <div className={cn("rounded-2xl border border-line bg-white p-4 sm:p-5", className)}>
      <Sk className="mb-4 h-4 w-40" />
      <div className="mb-3 flex gap-1">
        {Array.from({ length: 5 }).map((_, i) => (
          <Sk key={i} className="h-8 w-10" />
        ))}
      </div>
      <div className={cn("relative overflow-hidden rounded-xl bg-slate-50", height)}>
        <div className="absolute inset-x-0 bottom-0 h-2/3 animate-pulse bg-gradient-to-t from-brand-soft/60 to-transparent" />
      </div>
    </div>
  );
}

export function DonutSkeleton({ className }: { className?: string }) {
  return (
    <div className={cn("rounded-2xl border border-line bg-white p-4 sm:p-5", className)}>
      <Sk className="mb-4 h-4 w-28" />
      <div className="flex flex-col items-center gap-4 sm:flex-row">
        <div className="size-44 shrink-0 animate-pulse rounded-full border-[18px] border-slate-200/70" />
        <div className="w-full space-y-3">
          {Array.from({ length: 4 }).map((_, i) => (
            <Sk key={i} className="h-4 w-full" />
          ))}
        </div>
      </div>
    </div>
  );
}

/** Table on desktop, stacked cards on phones — same as the real lists. */
export function ListSkeleton({ rows = 6, className }: { rows?: number; className?: string }) {
  return (
    <div className={cn("rounded-2xl border border-line bg-white", className)}>
      <div className="hidden border-b border-line px-5 py-3 lg:flex lg:gap-6">
        {Array.from({ length: 6 }).map((_, i) => (
          <Sk key={i} className={cn("h-3", i === 0 ? "w-40" : "w-20")} />
        ))}
      </div>
      <ul className="divide-y divide-line">
        {Array.from({ length: rows }).map((_, i) => (
          <li key={i} className="flex items-center justify-between gap-4 px-4 py-4 sm:px-5">
            <div className="min-w-0 flex-1 space-y-2">
              <div className="flex gap-2">
                <Sk className="h-4 w-16" />
                <Sk className="h-4 w-12 rounded-full" />
              </div>
              <Sk className="h-3 w-48 max-w-full" />
            </div>
            <div className="hidden gap-6 lg:flex">
              <Sk className="h-4 w-14" />
              <Sk className="h-4 w-14" />
              <Sk className="h-4 w-16" />
            </div>
            <div className="space-y-2 text-right">
              <Sk className="ml-auto h-4 w-24" />
              <Sk className="ml-auto h-3 w-16" />
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}

/* ---------- Page-level skeletons ---------- */

export function DashboardSkeleton() {
  return (
    <div>
      <Busy label="Loading your portfolio…" />
      <HeaderSkeleton />
      <KpiSkeletons />
      <section className="mt-4 grid grid-cols-1 gap-4 xl:grid-cols-3">
        <ChartSkeleton className="xl:col-span-2" />
        <DonutSkeleton />
      </section>
      <section className="mt-4 grid grid-cols-1 gap-4 xl:grid-cols-3">
        <ChartSkeleton className="xl:col-span-2" height="h-56" />
        <CardSkeleton lines={6} />
      </section>
    </div>
  );
}

export function ListPageSkeleton({ label, filters = 0, summary = false }: { label: string; filters?: number; summary?: boolean }) {
  return (
    <div>
      <Busy label={label} />
      <HeaderSkeleton action />
      {filters > 0 && (
        <div className="mb-4 flex gap-2">
          {Array.from({ length: filters }).map((_, i) => (
            <Sk key={i} className="h-10 w-24 rounded-xl" />
          ))}
        </div>
      )}
      {summary && (
        <div className="mb-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <CardSkeleton key={i} lines={1} />
          ))}
        </div>
      )}
      <ListSkeleton />
    </div>
  );
}

export function AllocationSkeleton() {
  return (
    <div>
      <Busy label="Loading your allocation…" />
      <HeaderSkeleton action />
      <Sk className="mb-4 h-14 w-full rounded-2xl" />
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
        <div className="rounded-2xl border border-line bg-white p-4 sm:p-5 xl:col-span-2">
          <Sk className="mb-5 h-4 w-32" />
          <div className="space-y-5">
            {Array.from({ length: 4 }).map((_, i) => (
              <div key={i} className="space-y-2">
                <div className="flex justify-between">
                  <Sk className="h-4 w-32" />
                  <Sk className="h-4 w-24" />
                </div>
                <Sk className="h-2.5 w-full rounded-full" />
              </div>
            ))}
          </div>
        </div>
        <DonutSkeleton />
      </div>
      <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-2">
        <CardSkeleton lines={5} />
        <CardSkeleton lines={5} />
      </div>
    </div>
  );
}

export function FormPageSkeleton({ label }: { label: string }) {
  return (
    <div className="mx-auto max-w-2xl">
      <Busy label={label} />
      <HeaderSkeleton />
      <div className="space-y-5 rounded-2xl border border-line bg-white p-4 sm:p-5">
        <div className="grid grid-cols-3 gap-2 sm:grid-cols-7">
          {Array.from({ length: 7 }).map((_, i) => (
            <Sk key={i} className="h-11 rounded-xl" />
          ))}
        </div>
        {Array.from({ length: 4 }).map((_, i) => (
          <div key={i} className="space-y-2">
            <Sk className="h-3 w-24" />
            <Sk className="h-11 w-full rounded-xl" />
          </div>
        ))}
        <Sk className="ml-auto h-11 w-40 rounded-xl" />
      </div>
    </div>
  );
}

export function GridPageSkeleton({ label }: { label: string }) {
  return (
    <div>
      <Busy label={label} />
      <HeaderSkeleton action />
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <ListSkeleton rows={5} className="lg:col-span-2" />
        <CardSkeleton lines={6} />
      </div>
    </div>
  );
}
