import type { Metadata } from "next";
import Link from "next/link";
import { getDict } from "@/i18n";
import { ManageForm } from "./ManageForm";

export const metadata: Metadata = { title: "Manage booking" };

export default async function ManagePage() {
  const { t } = await getDict();
  return (
    <div className="mx-auto max-w-md px-4 pt-8 sm:px-6">
      <h1 className="text-2xl font-extrabold text-brand-900">{t.manage.title}</h1>
      <p className="mt-1 mb-5 text-slate-600">{t.manage.subtitle}</p>
      <ManageForm />
      <p className="mt-5 text-center text-sm text-slate-600">
        Don&apos;t have your PNR?{" "}
        <Link href="/login?next=/trips" className="font-semibold text-brand-800 underline underline-offset-2">
          Log in with your mobile
        </Link>{" "}
        to see all your trips.
      </p>
    </div>
  );
}
