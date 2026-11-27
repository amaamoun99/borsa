import "server-only";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { db } from "./db";
import { SESSION_COOKIE, verifySession } from "./session";

export const getUserId = cache(async (): Promise<string | null> => {
  const jar = await cookies();
  return verifySession(jar.get(SESSION_COOKIE)?.value);
});

export async function requireUser() {
  const id = await getUserId();
  if (!id) redirect("/login");
  const user = await db.user.findUnique({ where: { id }, select: { id: true, email: true, name: true, baseCurrency: true, riskProfile: true, onboardedAt: true } });
  if (!user) redirect("/login");
  return user;
}
