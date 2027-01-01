/** El duelo entre dos jugadores: los asaltos y el veredicto.
 *
 *  Cada asalto es una cifra que la web ya enseña en otros sitios. No se suman:
 *  ganar tres de cinco no quiere decir nada, porque los minutos y el rival ya
 *  van dentro de la proyección. El veredicto sale de dos preguntas, en este
 *  orden: quién puntúa más y cuánto cuesta de más.
 */
import type { CompareRow } from "@/components/compare/Comparator";

import { num, percent, positionLabel } from "./format";

/** Lo que ha pasado en las jornadas 2 a 20 con lo que publicó la web: por cada
 *  pareja del mismo puesto en la que jugaron los dos, cuántas veces acabó por
 *  delante el que más proyectaba, según la ventaja (69.646 parejas). Por debajo
 *  de un punto es cara o cruz. Se mide con `docs/auditoria/duelo.py`. */
export const MEASURED_ROUNDS = "2 a 20";
const ODDS: Array<{ from: number; wins: number }> = [
  { from: 7, wins: 0.77 },
  { from: 4, wins: 0.65 },
  { from: 2, wins: 0.59 },
  { from: 1, wins: 0.54 },
];
/** Con menos ventaja que esta, la proyección no distingue a dos jugadores. */
export const EVEN_POINTS = 1;

export function oddsFor(gap: number): number {
  return ODDS.find((step) => gap >= step.from)?.wins ?? 0.5;
}

export interface Round {
  key: string;
  label: string;
  /** Lo que se lee en cada lado. */
  shown: [string, string];
  /** Quién gana, o nadie si la diferencia no dice nada. */
  winner: 0 | 1 | null;
  /** Por cuánto, ya escrito. */
  margin: string | null;
  /** Parte de la franja que se lleva el primero, de 0 a 1. */
  share: number;
}

interface Bout {
  key: string;
  label: string;
  value: (row: CompareRow) => number | null;
  show: (row: CompareRow) => string;
  gap: (gap: number) => string;
  /** Diferencia a partir de la cual hay ganador. */
  even: number;
  lower?: boolean;
}

const points: Bout = {
  key: "puntos",
  label: "Puntos que proyecta",
  value: (row) => row.projectedFp,
  show: (row) => num(row.projectedFp),
  gap: (gap) => `+${num(gap)}`,
  even: EVEN_POINTS,
};
const value: Bout = {
  key: "credito",
  label: "Puntos por crédito",
  value: (row) => row.valueProjected,
  show: (row) => num(row.valueProjected, 2),
  gap: (gap) => `+${num(gap, 2)}`,
  even: 0.05,
};
const minutes: Bout = {
  key: "minutos",
  label: "Minutos esperados",
  value: (row) => (row.out ? null : row.expectedMinutes),
  show: (row) => num(row.expectedMinutes, 0),
  gap: (gap) => `+${num(gap, 0)}`,
  even: 1.5,
};
const winning: Bout = {
  key: "ganar",
  label: "Opciones de ganar",
  value: (row) => row.next?.winProb ?? null,
  show: (row) => percent(row.next?.winProb ?? null),
  gap: (gap) => `+${num(gap * 100, 0)}`,
  even: 0.03,
};
const calendar: Bout = {
  key: "calendario",
  label: "Calendario: dureza, de 0 a 100",
  value: (row) => row.difficulty,
  show: (row) => num(row.difficulty, 0),
  gap: (gap) => `−${num(gap, 0)}`,
  even: 8,
  lower: true,
};
const rise: Bout = {
  key: "precio",
  label: "Opciones de subir de precio",
  value: (row) => (row.out ? null : row.riseProb),
  show: (row) => (row.out ? "—" : percent(row.riseProb)),
  gap: (gap) => `+${num(gap * 100, 0)}`,
  even: 0.05,
};

/** Cinco asaltos. Un asalto sin dato en alguno de los dos no se disputa. */
export function rounds(a: CompareRow, b: CompareRow): Round[] {
  const coaches = a.isCoach && b.isCoach;
  const card = coaches
    ? [points, winning, value, calendar, rise]
    : a.isCoach || b.isCoach
      ? [points, value, calendar, rise]
      : [points, value, minutes, calendar, rise];
  return card.flatMap((bout) => {
    const [x, y] = [bout.value(a), bout.value(b)];
    if (x === null || y === null) return [];
    const gap = Math.abs(x - y);
    const shown: [string, string] = [bout.show(a), bout.show(b)];
    const even = gap < bout.even || shown[0] === shown[1];
    const first = bout.lower ? x < y : x > y;
    const [left, right] = bout.lower ? [y, x] : [x, y];
    const total = Math.max(left, 0) + Math.max(right, 0);
    return [
      {
        key: bout.key,
        label: bout.label,
        shown,
        winner: even ? null : first ? (0 as const) : (1 as const),
        margin: even ? null : bout.gap(gap),
        share: total > 0 ? Math.max(left, 0) / total : 0.5,
      },
    ];
  });
}

export interface Verdict {
  title: string;
  lines: string[];
  /** A quién lleva la acción principal; null si da igual. */
  pick: 0 | 1 | null;
}

const credit = (amount: number) => `${num(amount)} ${num(amount) === "1,0" ? "crédito" : "créditos"}`;
const point = (amount: number) => `${num(amount)} ${num(amount) === "1,0" ? "punto" : "puntos"}`;

export function verdict(a: CompareRow, b: CompareRow): Verdict {
  const pair = [a, b] as const;
  if (a.isCoach !== b.isCoach) {
    return {
      title: "No compiten por la misma plaza",
      lines: ["Uno es entrenador y el otro jugador: en tu equipo caben los dos."],
      pick: null,
    };
  }
  const out = pair.map((row) => row.out || !(row.projectedFp ?? 0));
  if (out[0] && out[1]) {
    return { title: "Ninguno de los dos", lines: ["Ahora mismo no se espera que jueguen la próxima jornada."], pick: null };
  }
  if (out[0] !== out[1]) {
    const [missing, pick] = out[0] ? ([0, 1] as const) : ([1, 0] as const);
    return {
      title: `Ficha a ${pair[pick].surname}`,
      lines: [`No se espera que ${pair[missing].surname} juegue la próxima jornada${pair[missing].availability ? `: ${lower(pair[missing].availability)}` : ""}.`],
      pick,
    };
  }

  const lead: 0 | 1 = (a.projectedFp ?? 0) >= (b.projectedFp ?? 0) ? 0 : 1;
  const [top, rest] = [pair[lead], pair[1 - lead]];
  const gap = (top.projectedFp ?? 0) - (rest.projectedFp ?? 0);
  const dearer = (top.price ?? 0) - (rest.price ?? 0);
  const notes: string[] = [];
  for (const row of pair) if (row.availability) notes.push(`Ojo con ${row.surname}: ${lower(row.availability)}.`);
  if (!a.isCoach && a.position !== b.position) {
    notes.push(`No ocupan la misma plaza: ${a.surname} es ${lower(positionLabel(a.position))} y ${b.surname}, ${lower(positionLabel(b.position))}.`);
  }

  if (gap < EVEN_POINTS) {
    const even = a.isCoach
      ? "Proyectan casi lo mismo."
      : "Proyectan casi lo mismo. Con menos de un punto de diferencia, el que va por delante acierta la mitad de las veces: cara o cruz.";
    if (Math.abs(dearer) >= 0.5) {
      const cheap = (dearer > 0 ? 1 - lead : lead) as 0 | 1;
      return {
        title: `Igualados: ficha a ${pair[cheap].surname}`,
        lines: [even, `${pair[cheap].surname} cuesta ${credit(Math.abs(dearer))} menos, y eso sí es seguro.`, ...notes],
        pick: cheap,
      };
    }
    const ease = (b.difficulty ?? 0) - (a.difficulty ?? 0);
    if (a.difficulty !== null && b.difficulty !== null && Math.abs(ease) >= 15) {
      const softer = ease > 0 ? 0 : 1;
      return {
        title: `Igualados: desempata el calendario`,
        lines: [even, `Cuestan parecido, pero a ${pair[softer].surname} le vienen tres rivales más fáciles.`, ...notes],
        pick: softer,
      };
    }
    return { title: "Igualados", lines: [even, "Tampoco los separan el precio ni el calendario. Quédate con el que más te guste.", ...notes], pick: null };
  }

  const odds = a.isCoach
    ? null
    : `Con una ventaja así, el que más proyectaba acabó por delante ${num(oddsFor(gap) * 100, 0)} de cada 100 veces (jornadas ${MEASURED_ROUNDS}).`;
  if (dearer < 0.1) {
    return {
      title: `Ficha a ${top.surname}`,
      lines: [
        `Proyecta ${point(gap)} más${dearer <= -0.1 ? ` y encima cuesta ${credit(-dearer)} menos` : " y cuesta lo mismo"}.`,
        ...(odds ? [odds] : []),
        ...notes,
      ],
      pick: lead,
    };
  }
  // El más caro puntúa más. Si aun así rinde más de lo normal a su precio que
  // el otro, el crédito de más está bien gastado.
  const worth = (top.extra ?? 0) - (rest.extra ?? 0);
  const lean =
    Math.abs(worth) < 1
      ? null
      : worth > 0
        ? `Para lo que cuesta cada uno, también rinde más ${top.surname}.`
        : `Para lo que cuesta cada uno, rinde más ${rest.surname}.`;
  return {
    title: `${top.surname} si buscas puntos, ${rest.surname} si te faltan créditos`,
    lines: [
      `${top.surname} proyecta ${point(gap)} más. ${rest.surname} te ahorra ${credit(dearer)}.`,
      ...(lean ? [lean] : []),
      ...(odds ? [odds] : []),
      ...notes,
    ],
    pick: worth <= -1 ? ((1 - lead) as 0 | 1) : lead,
  };
}

/** Con quién tiene sentido compararlo: los seis del mismo puesto más cercanos en
 *  precio, primero los que más proyectan. */
export function rivals(row: CompareRow, all: Iterable<CompareRow>, limit = 6): CompareRow[] {
  const apart = (other: CompareRow) => Math.abs((other.price ?? 0) - (row.price ?? 0));
  return [...all]
    .filter((other) => other.id !== row.id && other.isCoach === row.isCoach && other.position === row.position && other.fit)
    .sort((x, y) => apart(x) - apart(y) || (y.projectedFp ?? 0) - (x.projectedFp ?? 0))
    .slice(0, limit)
    .sort((x, y) => (y.projectedFp ?? 0) - (x.projectedFp ?? 0));
}

function lower(text: string): string {
  return text.charAt(0).toLowerCase() + text.slice(1);
}
