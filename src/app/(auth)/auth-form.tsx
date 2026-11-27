"use client";

import Link from "next/link";
import { useActionState } from "react";
import { login, register, type AuthState } from "@/app/actions/auth";
import { Button, Field, Input } from "@/components/ui";
import { Logo } from "@/components/logo";

export function AuthForm({ mode }: { mode: "login" | "register" }) {
  const [state, action, pending] = useActionState<AuthState, FormData>(mode === "login" ? login : register, undefined);
  const isLogin = mode === "login";
  return (
    <main className="flex min-h-dvh items-center justify-center bg-surface px-4 py-10">
      <div className="w-full max-w-sm">
        <div className="mb-8 flex justify-center">
          <Logo />
        </div>
        <div className="rounded-2xl border border-line bg-white p-6 shadow-sm">
          <h1 className="text-lg font-semibold">{isLogin ? "Welcome back" : "Create your account"}</h1>
          <p className="mt-1 text-sm text-muted">
            {isLogin ? "Sign in to see your whole portfolio." : "All your brokers, one portfolio."}
          </p>
          <form action={action} className="mt-6 space-y-4">
            {!isLogin && (
              <Field label="Name">
                <Input name="name" autoComplete="name" required />
              </Field>
            )}
            <Field label="Email">
              <Input name="email" type="email" autoComplete="email" required />
            </Field>
            <Field label="Password">
              <Input name="password" type="password" autoComplete={isLogin ? "current-password" : "new-password"} minLength={isLogin ? undefined : 8} required />
            </Field>
            {state?.error && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-down">{state.error}</p>}
            <Button type="submit" className="w-full" disabled={pending}>
              {pending ? "Please wait…" : isLogin ? "Sign in" : "Create account"}
            </Button>
          </form>
        </div>
        <p className="mt-6 text-center text-sm text-muted">
          {isLogin ? "New here? " : "Already have an account? "}
          <Link href={isLogin ? "/register" : "/login"} className="font-medium text-brand hover:underline">
            {isLogin ? "Create an account" : "Sign in"}
          </Link>
        </p>
      </div>
    </main>
  );
}
