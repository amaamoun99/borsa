"use client";

import { useEffect } from "react";

/** Shown instead of a blank page when something on a screen fails. */
export default function ErrorPage({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);
  return (
    <main className="flex min-h-[60dvh] items-center justify-center px-4 py-16">
      <div className="max-w-md text-center">
        <div className="mx-auto mb-4 grid size-12 place-items-center rounded-full bg-red-50 text-2xl text-down">!</div>
        <h1 className="text-lg font-semibold">Something went wrong</h1>
        <p className="mt-2 text-sm text-muted">
          This page hit an error. If the app was just updated, reloading usually fixes it. Your saved data is safe.
        </p>
        <div className="mt-6 flex flex-col justify-center gap-2 sm:flex-row">
          <button onClick={() => window.location.reload()} className="min-h-11 rounded-xl bg-brand px-4 text-sm font-medium text-white hover:bg-brand-dark">
            Reload page
          </button>
          <button onClick={() => reset()} className="min-h-11 rounded-xl border border-line px-4 text-sm font-medium hover:bg-surface">
            Try again
          </button>
          {/* A full page load on purpose: after an update the old client code may be what failed. */}
          {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
          <a href="/" className="inline-flex min-h-11 items-center justify-center rounded-xl px-4 text-sm font-medium text-muted hover:bg-surface">
            Go to dashboard
          </a>
        </div>
      </div>
    </main>
  );
}
