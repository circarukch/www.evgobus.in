"use client";

import { useState } from "react";
import { input, label } from "@/components/admin/ui";

type Option = { id: string; name: string };

const ROLES = [
  { value: "CUSTOMER", text: "Customer", help: "Books and manages their own trips" },
  { value: "OPERATOR", text: "Operator", help: "Runs a bus company's dashboard" },
  { value: "AGENT", text: "Agent", help: "Sells tickets from a prepaid wallet" },
] as const;

/** Role choice plus the details each role needs. Field names are read by createUserAction / changeRoleAction. */
export function RoleFields({
  operators,
  agents,
  initialRole = "CUSTOMER",
  initialOperatorId,
  initialAgentId,
}: {
  operators: Option[];
  agents: Option[];
  initialRole?: string;
  initialOperatorId?: string | null;
  initialAgentId?: string | null;
}) {
  const [role, setRole] = useState(initialRole);
  const [op, setOp] = useState(initialOperatorId ?? (operators.length ? "" : "new"));
  const [ag, setAg] = useState(initialAgentId ?? "new");

  return (
    <div className="grid gap-3">
      <fieldset>
        <legend className="mb-1 text-xs font-semibold text-slate-600">Assign role</legend>
        <div className="grid gap-2 sm:grid-cols-3">
          {ROLES.map((r) => (
            <label
              key={r.value}
              className="flex cursor-pointer flex-col rounded-xl bg-white px-3 py-2 ring-1 ring-slate-300 has-checked:bg-brand-50 has-checked:ring-2 has-checked:ring-brand-700"
            >
              <span className="flex items-center gap-2 text-sm font-bold text-brand-950">
                <input
                  type="radio"
                  name="role"
                  value={r.value}
                  checked={role === r.value}
                  onChange={() => setRole(r.value)}
                  className="size-4"
                />
                {r.text}
              </span>
              <span className="text-xs text-slate-500">{r.help}</span>
            </label>
          ))}
        </div>
      </fieldset>

      {role === "OPERATOR" && (
        <div className="grid gap-3 rounded-xl bg-slate-50 p-3 ring-1 ring-slate-200 sm:grid-cols-2">
          <label className={`${label} sm:col-span-2`}>
            Operator company
            <select name="operatorId" value={op} onChange={(e) => setOp(e.target.value)} className={input} required>
              <option value="" disabled>
                Choose a company…
              </option>
              <option value="new">+ New operator company</option>
              {operators.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.name}
                </option>
              ))}
            </select>
          </label>
          {op === "new" && (
            <>
              <label className={label}>
                Company / brand name
                <input name="operatorName" required className={input} placeholder="e.g. Sri Krishna Travels" />
              </label>
              <label className={label}>
                City
                <input name="city" className={input} />
              </label>
              <label className={label}>
                GSTIN (optional)
                <input name="gstin" className={`${input} uppercase`} />
              </label>
              <label className="flex items-center gap-2 self-end text-sm font-semibold text-slate-700">
                <input type="checkbox" name="operatorApprove" className="size-5" /> Approve now (buses go on sale)
              </label>
            </>
          )}
        </div>
      )}

      {role === "AGENT" && (
        <div className="grid gap-3 rounded-xl bg-slate-50 p-3 ring-1 ring-slate-200 sm:grid-cols-2">
          <label className={`${label} sm:col-span-2`}>
            Agent account
            <select name="agentId" value={ag} onChange={(e) => setAg(e.target.value)} className={input}>
              <option value="new">+ New agent account</option>
              {agents.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name} (add as another login)
                </option>
              ))}
            </select>
          </label>
          {ag === "new" && (
            <>
              <label className={label}>
                Agency name
                <input name="agentName" className={input} placeholder="Defaults to the person's name" />
              </label>
              <label className={label}>
                Commission %
                <input name="commission" defaultValue="5" inputMode="decimal" className={input} />
              </label>
              <label className={label}>
                Opening wallet ₹
                <input name="openingWallet" defaultValue="0" inputMode="decimal" className={input} />
              </label>
              <label className={label}>
                Credit limit ₹
                <input name="creditLimit" defaultValue="0" inputMode="decimal" className={input} />
              </label>
              <label className={`${label} sm:col-span-2`}>
                Wallet note (e.g. bank transfer reference)
                <input name="walletNote" className={input} />
              </label>
            </>
          )}
        </div>
      )}
    </div>
  );
}
