import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { currentUser } from "@/lib/auth";
import { LoginForm } from "./LoginForm";

export const metadata: Metadata = { title: "Log in" };

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const { next } = await searchParams;
  const target = next?.startsWith("/") && !next.startsWith("//") ? next : "/trips";
  if (await currentUser()) redirect(target);
  return (
    <div className="mx-auto max-w-md px-4 pt-8 sm:px-6">
      <h1 className="text-2xl font-extrabold text-brand-900">Log in with your mobile</h1>
      <p className="mb-5 mt-1 text-slate-600">No password needed. See all your trips and book faster next time.</p>
      <LoginForm next={target} />
    </div>
  );
}
