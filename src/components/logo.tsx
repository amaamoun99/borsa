export function Logo({ compact = false }: { compact?: boolean }) {
  return (
    <div className="flex items-center gap-2">
      <div className="grid size-9 place-items-center rounded-xl bg-brand text-white">
        <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
          <path d="M4 18V11M10 18V6M16 18v-4M22 18V9" transform="translate(-1 0)" />
        </svg>
      </div>
      {!compact && <span className="text-lg font-semibold tracking-tight text-ink">Borsa</span>}
    </div>
  );
}
