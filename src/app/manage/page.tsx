import type { Metadata } from "next";
import { ManageForm } from "./ManageForm";

export const metadata: Metadata = { title: "Manage booking" };

export default function ManagePage() {
  return (
    <div className="mx-auto max-w-md px-4 pt-8 sm:px-6">
      <h1 className="text-2xl font-extrabold text-brand-900">Manage your booking</h1>
      <p className="mt-1 mb-5 text-slate-600">View your ticket, download it again, or cancel.</p>
      <ManageForm />
    </div>
  );
}
