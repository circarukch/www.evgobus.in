import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getDict } from "@/i18n";
import { currentUser } from "@/lib/auth";
import { homeFor } from "@/lib/operators";
import { LoginForm } from "./LoginForm";

export const metadata: Metadata = { title: "Log in" };

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const { next } = await searchParams;
  const target = next?.startsWith("/") && !next.startsWith("//") ? next : "";
  const user = await currentUser();
  if (user) redirect(target || homeFor(user));
  const { t } = await getDict();
  return (
    <div className="mx-auto max-w-md px-4 pt-8 sm:px-6">
      <h1 className="text-2xl font-extrabold text-brand-900">{t.login.title}</h1>
      <p className="mb-5 mt-1 text-slate-600">{t.login.subtitle}</p>
      <LoginForm next={target} />
    </div>
  );
}
