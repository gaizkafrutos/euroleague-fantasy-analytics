/** La cancha con el quinteto en su sitio: los pívots junto al aro, los aleros a
 *  los lados y los bases abajo, por fuera. */
import type { ReactNode } from "react";

import { QUOTA, STARTERS } from "@/lib/squad";
import type { Player } from "@/lib/types";

import type { SlotPosition } from "./Token";

export interface Spot {
  player: Player | null;
  position: SlotPosition | null;
}

const ORDER: Record<string, number> = { C: 0, F: 1, G: 2 };
type Position = keyof typeof QUOTA;

/** Los puestos que faltan, repartidos: primero los que piden los cinco. */
export function holes(squad: Player[], starters: Player[]): { court: Array<Position | null>; rest: Array<Position | null> } {
  const left = { ...QUOTA } as Record<Position, number>;
  for (const player of squad) if (player.position && player.position in left) left[player.position as Position] -= 1;
  const take = (wanted: Position[]) => {
    const found = wanted.find((position) => left[position] > 0) ?? null;
    if (found) left[found] -= 1;
    return found;
  };
  const five = { C: 1, F: 2, G: 2 } as Record<Position, number>;
  for (const player of starters) if (player.position && player.position in five) five[player.position as Position] -= 1;
  const court = Array.from({ length: STARTERS - starters.length }, () => {
    const found = take([...(["C", "F", "G"] as const).filter((position) => five[position] > 0), "G", "F", "C"]);
    if (found) five[found] -= 1;
    return found;
  });
  const rest = Array.from({ length: 10 - squad.length - court.length }, () => take(["G", "F", "C"]));
  return { court, rest };
}

/** Dos filas. Con dos pívots o tres bases, dos arriba y tres abajo. */
function rows(spots: Spot[]): Spot[][] {
  const sorted = [...spots].sort((a, b) => (ORDER[a.position ?? ""] ?? 1) - (ORDER[b.position ?? ""] ?? 1));
  const count = (position: string) => sorted.filter((spot) => spot.position === position).length;
  if (count("C") >= 2 || count("G") >= 3) {
    const [a, b, ...low] = sorted;
    return [[a, b], count("G") === 1 ? [low[0], low[2], low[1]] : low];
  }
  const [center, left, right, ...low] = sorted;
  return [[left, center, right], low];
}

export default function Court({ spots, children }: { spots: Spot[]; children: (spot: Spot, index: number) => ReactNode }) {
  return (
    <div className="court">
      <svg className="court-lines" viewBox="0 0 400 400" preserveAspectRatio="none" aria-hidden>
        {/* La media pista vista desde la grada: se abre hacia quien mira. */}
        <path d="M46 40H354L440 400H-40Z" />
        <path d="M166 40L140 176H260L234 40" />
        <ellipse cx="200" cy="176" rx="60" ry="26" />
        <path d="M82 40L68 92C66 300 334 300 332 92L318 40" />
        <ellipse cx="200" cy="400" rx="84" ry="36" />
      </svg>
      {rows(spots).map((row, y) => (
        <div key={y} className={`court-row of-${row.length}`}>
          {row.map((spot, x) => children(spot, y * 3 + x))}
        </div>
      ))}
    </div>
  );
}
