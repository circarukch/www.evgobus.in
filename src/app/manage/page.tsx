import type { Metadata } from "next";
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
    </div>
  );
}
