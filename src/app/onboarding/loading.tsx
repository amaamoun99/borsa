import { Logo } from "@/components/logo";
import { Sk } from "@/components/skeleton";

export default function Loading() {
  return (
    <div className="min-h-dvh bg-surface">
      <header className="border-b border-line bg-white">
        <div className="mx-auto flex h-16 max-w-3xl items-center px-4">
          <Logo />
        </div>
      </header>
      <main className="mx-auto max-w-3xl px-4 py-6 sm:py-10">
        <span className="sr-only" role="status">
          Loading the setup guide…
        </span>
        <div className="mb-6 flex gap-1.5">
          {Array.from({ length: 6 }).map((_, i) => (
            <Sk key={i} className="h-1.5 flex-1 rounded-full" />
          ))}
        </div>
        <Sk className="h-8 w-3/4" />
        <Sk className="mt-3 h-4 w-full" />
        <Sk className="mt-2 h-4 w-2/3" />
        <div className="mt-8 grid gap-3 sm:grid-cols-3">
          {Array.from({ length: 3 }).map((_, i) => (
            <Sk key={i} className="h-32 rounded-2xl" />
          ))}
        </div>
      </main>
    </div>
  );
}
