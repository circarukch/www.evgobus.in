/**
 * Seat layout builder. Pure functions, used both in the browser (live preview)
 * and on the server (validation before saving).
 */
import type { Seat, SeatMap } from "@/lib/trips";

export type LayoutKind = "seater" | "sleeper" | "seater-sleeper";

export type LayoutSpec = {
  kind: LayoutKind;
  /** Rows of seats (or berths) on the lower deck. */
  rows: number;
  /** Seats left of the aisle and right of the aisle in each row. */
  left: number;
  right: number;
  /** Seater: fill the aisle in the last row with a seat (a 5-seat back bench on a 2+2). */
  backBench: boolean;
  /** Sleeper decks: berths left and right of the aisle. */
  berthLeft: number;
  berthRight: number;
  berthRows: number;
};

export const DEFAULT_SPEC: LayoutSpec = {
  kind: "seater",
  rows: 10,
  left: 2,
  right: 2,
  backBench: false,
  berthLeft: 1,
  berthRight: 2,
  berthRows: 6,
};

export const MAX_SEATS = 80;
const LETTERS = "ABCDEFGH";

function seaterDeck(rows: number, left: number, right: number, backBench: boolean) {
  const out: (Seat | null)[][] = [];
  const width = left + 1 + right;
  for (let r = 1; r <= rows; r++) {
    const bench = backBench && r === rows;
    const row: (Seat | null)[] = [];
    let n = 0;
    for (let c = 0; c < width; c++) {
      const isAisle = c === left;
      if (isAisle && !bench) {
        row.push(null);
        continue;
      }
      const edge = c === 0 || c === width - 1;
      const besideAisle = c === left - 1 || c === left + 1;
      row.push({
        code: `${r}${LETTERS[n++]}`,
        type: edge ? "window" : besideAisle && !bench ? "aisle" : "middle",
        class: "STANDARD",
      });
    }
    out.push(row);
  }
  return out;
}

function sleeperDeck(prefix: string, rows: number, left: number, right: number) {
  const out: (Seat | null)[][] = [];
  let n = 1;
  for (let r = 0; r < rows; r++) {
    const row: (Seat | null)[] = [];
    for (let c = 0; c < left; c++) row.push({ code: `${prefix}${n++}`, type: "sleeper", class: "STANDARD" });
    row.push(null);
    for (let c = 0; c < right; c++) row.push({ code: `${prefix}${n++}`, type: "sleeper", class: "STANDARD" });
    out.push(row);
  }
  return out;
}

export function buildLayout(spec: LayoutSpec): SeatMap {
  if (spec.kind === "seater") {
    return { decks: [{ name: "Main", rows: seaterDeck(spec.rows, spec.left, spec.right, spec.backBench) }] };
  }
  if (spec.kind === "sleeper") {
    return {
      decks: [
        { name: "Lower", rows: sleeperDeck("L", spec.berthRows, spec.berthLeft, spec.berthRight) },
        { name: "Upper", rows: sleeperDeck("U", spec.berthRows, spec.berthLeft, spec.berthRight) },
      ],
    };
  }
  return {
    decks: [
      { name: "Lower · seats", rows: seaterDeck(spec.rows, spec.left, spec.right, spec.backBench) },
      { name: "Upper · sleeper", rows: sleeperDeck("U", spec.berthRows, spec.berthLeft, spec.berthRight) },
    ],
  };
}

export function countSeats(map: SeatMap) {
  return map.decks.reduce((n, d) => n + d.rows.flat().filter(Boolean).length, 0);
}

/** Check a layout posted from the builder. Returns the cleaned map, or an error to show. */
export function validateLayout(raw: unknown): { map: SeatMap; seats: number } | { error: string } {
  const m = raw as SeatMap;
  if (!m || !Array.isArray(m.decks) || m.decks.length < 1 || m.decks.length > 2) return { error: "Layout is empty" };
  const codes = new Set<string>();
  const clean: SeatMap = { decks: [] };
  for (const d of m.decks) {
    if (!Array.isArray(d.rows) || d.rows.length > 25) return { error: "Too many rows" };
    const rows: (Seat | null)[][] = [];
    for (const row of d.rows) {
      if (!Array.isArray(row) || row.length > 8) return { error: "Too many seats in a row" };
      rows.push(
        row.map((cell) => {
          if (!cell) return null;
          const code = String(cell.code ?? "")
            .trim()
            .toUpperCase()
            .slice(0, 8);
          return {
            code,
            type: ["window", "aisle", "middle", "sleeper"].includes(cell.type) ? cell.type : "middle",
            class: "STANDARD",
          };
        }),
      );
    }
    // Drop empty rows at the back so the preview stays tidy.
    while (rows.length && rows[rows.length - 1].every((c) => c === null)) rows.pop();
    clean.decks.push({ name: String(d.name ?? "Main").slice(0, 30), rows });
  }
  for (const s of clean.decks.flatMap((d) => d.rows.flat())) {
    if (!s) continue;
    if (!/^[A-Z0-9]{1,8}$/.test(s.code)) return { error: `Seat number "${s.code}" should be letters and digits only` };
    if (codes.has(s.code)) return { error: `Seat ${s.code} appears twice` };
    codes.add(s.code);
  }
  if (codes.size < 4) return { error: "A bus needs at least 4 seats" };
  if (codes.size > MAX_SEATS) return { error: `Up to ${MAX_SEATS} seats per bus` };
  return { map: clean, seats: codes.size };
}
