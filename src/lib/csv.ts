/** Quote a CSV cell. A leading = + - @ is neutralised so spreadsheets don't run it as a formula. */
export function csvCell(v: unknown) {
  let s = v === null || v === undefined ? "" : String(v);
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export const istStamp = (d: Date | null) =>
  d ? d.toLocaleString("en-GB", { timeZone: "Asia/Kolkata", hour12: false }).replace(",", "") : "";

export const rupees = (p: number | null) => (p == null ? "" : (p / 100).toFixed(2));

/** A CSV download that opens cleanly in Excel (UTF-8 BOM, CRLF). */
export function csvResponse(rows: unknown[][], filename: string) {
  const body = "﻿" + rows.map((r) => r.map(csvCell).join(",")).join("\r\n") + "\r\n";
  return new Response(body, {
    headers: {
      "content-type": "text/csv; charset=utf-8",
      "content-disposition": `attachment; filename="${filename}"`,
      "cache-control": "no-store",
    },
  });
}
