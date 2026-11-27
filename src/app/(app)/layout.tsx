import Link from "next/link";
import { redirect } from "next/navigation";
import { logout } from "@/app/actions/auth";
import { Logo } from "@/components/logo";
import { BottomNav, PrivacyToggle, SidebarNav } from "@/components/nav";
import { requireUser } from "@/lib/auth";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser();
  // New accounts go through the starter flow first.
  if (!user.onboardedAt) redirect("/onboarding");
  return (
    <div className="min-h-dvh bg-white lg:flex">
      {/* Desktop sidebar */}
      <aside className="sticky top-0 hidden h-dvh w-64 shrink-0 flex-col border-r border-line bg-white p-4 lg:flex">
        <Link href="/" className="mb-8 px-2 pt-2">
          <Logo />
        </Link>
        <SidebarNav />
        <div className="mt-auto space-y-3">
          <Link href="/transactions/new" className="flex min-h-11 items-center justify-center gap-2 rounded-xl bg-brand text-sm font-medium text-white hover:bg-brand-dark">
            <span className="text-lg leading-none">+</span> Add transaction
          </Link>
          <div className="flex items-center justify-between rounded-xl border border-line p-2 pl-3">
            <div className="min-w-0">
              <p className="truncate text-sm font-medium">{user.name ?? "Investor"}</p>
              <p className="truncate text-xs text-muted">{user.email}</p>
            </div>
            <form action={logout}>
              <button className="grid size-9 place-items-center rounded-lg text-muted hover:bg-surface hover:text-ink" title="Sign out">
                <svg viewBox="0 0 24 24" className="size-4" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d="M15 4h4v16h-4M10 8l-4 4 4 4M6 12h10" />
                </svg>
              </button>
            </form>
          </div>
        </div>
      </aside>

      <div className="min-w-0 flex-1">
        {/* Top bar */}
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between border-b border-line bg-white/95 px-4 backdrop-blur sm:px-6 lg:px-8">
          <Link href="/" className="lg:hidden">
            <Logo />
          </Link>
          <p className="hidden text-sm text-muted lg:block">
            Hi {user.name?.split(" ")[0] ?? "there"} — all your brokers in one portfolio.
          </p>
          <div className="flex items-center gap-1">
            <PrivacyToggle />
            <form action={logout} className="lg:hidden">
              <button className="grid size-11 place-items-center rounded-xl text-muted hover:bg-surface" title="Sign out">
                <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="1.8">
                  <path d="M15 4h4v16h-4M10 8l-4 4 4 4M6 12h10" />
                </svg>
              </button>
            </form>
          </div>
        </header>

        <main className="mx-auto w-full max-w-7xl px-4 pt-5 pb-28 sm:px-6 lg:px-8 lg:pt-8 lg:pb-12">{children}</main>
      </div>

      {/* Mobile: floating add + bottom tabs */}
      <Link
        href="/transactions/new"
        aria-label="Add transaction"
        className="fixed right-4 bottom-20 z-40 grid size-14 place-items-center rounded-full bg-brand text-3xl leading-none text-white shadow-lg shadow-brand/30 lg:hidden"
      >
        +
      </Link>
      <BottomNav />
    </div>
  );
}
