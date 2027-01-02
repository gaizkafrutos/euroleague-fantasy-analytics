/** Cómo juega un equipo y qué significa para fichar. Solo cuentas: la página las
 *  pinta. Cada dato se da como puesto entre los veinte clubes, que se entiende
 *  sin explicar; los percentiles no se entendían. */
import { num } from "./format";
import type { Player, Team, TeamBox } from "./types";

export type Position = "G" | "F" | "C";

/** Puesto de un valor en una lista: 1 es el más alto (o el más bajo). */
export function rankOf(value: number, pool: number[], lowFirst = false): number {
  return 1 + pool.filter((other) => (lowFirst ? other < value : other > value)).length;
}

type BoxKey = "pace" | "efg" | "tovRate" | "orbRate" | "ftRate" | "threeRate" | "astPerGame" | "offRating" | "defRating" | "ppg" | "papg";

export interface Trait {
  name: string;
  effect: string;
  /** Si les viene bien (1) o mal (-1) a los suyos; 0, ni una cosa ni otra. */
  good: -1 | 0 | 1;
}

const trait = (name: string, effect: string, good: Trait["good"]): Trait => ({ name, effect, good });

interface Stat {
  key: BoxKey;
  /** Nombre para la lista completa. */
  label: string;
  note: string;
  unit?: string;
  /** El 1.º es el que menos. */
  lowFirst?: boolean;
  /** Cómo se dice si está entre los primeros o entre los últimos, y qué le hace a
   *  los puntos Fantasy de los suyos. Sin esto, solo sale en la lista completa. */
  high?: Trait;
  low?: Trait;
}

/** El orden es el de la lista completa. */
export const STATS: Stat[] = [
  { key: "offRating", label: "Ataque", note: "puntos por 100 posesiones" },
  { key: "defRating", label: "Defensa", note: "puntos recibidos por 100 posesiones", lowFirst: true },
  {
    key: "pace", label: "Ritmo", note: "posesiones por partido",
    high: trait("Juega rápido", "Más ocasiones de puntuar", 1), low: trait("Juega lento", "Menos ocasiones de puntuar", -1),
  },
  {
    key: "efg", label: "Acierto en el tiro", note: "contando que el triple vale más", unit: "%",
    high: trait("Tira muy bien", "Menos fallos que restan", 1), low: trait("Falla mucho", "Más fallos que restan", -1),
  },
  {
    key: "tovRate", label: "Balones perdidos", note: "de cada 100 posesiones", unit: "%", lowFirst: true,
    high: trait("Cuida el balón", "Menos pérdidas que restan", 1), low: trait("Pierde muchos balones", "Más pérdidas que restan", -1),
  },
  {
    key: "orbRate", label: "Rebote de ataque", note: "de los rebotes posibles", unit: "%",
    high: trait("Va al rebote de ataque", "Más rebotes que suman", 1), low: trait("No va al rebote de ataque", "Menos rebotes que suman", -1),
  },
  {
    key: "ftRate", label: "Tiros libres", note: "por cada 100 tiros de campo",
    high: trait("Saca muchas faltas", "Más faltas que suman", 1), low: trait("Saca pocas faltas", "Menos faltas que suman", -1),
  },
  {
    key: "astPerGame", label: "Asistencias", note: "por partido",
    high: trait("Reparte juego", "Más asistencias que suman", 1), low: trait("Da pocas asistencias", "Menos asistencias que suman", -1),
  },
  {
    key: "threeRate", label: "Triples", note: "de sus tiros", unit: "%",
    high: trait("Vive del triple", "Suma más, pero falla más", 0), low: trait("Tira poco de tres", "Falla menos, pero suma menos", 0),
  },
  { key: "ppg", label: "Puntos a favor", note: "por partido" },
  { key: "papg", label: "Puntos en contra", note: "por partido", lowFirst: true },
];

export interface Standing {
  key: string;
  label: string;
  note: string;
  value: string;
  rank: number;
  of: number;
  /** El rasgo del lado de la tabla en que está. */
  trait?: Trait;
}

/** Todas las estadísticas del equipo con su puesto. */
export function standings(box: TeamBox, boxes: TeamBox[]): Standing[] {
  return STATS.flatMap((stat) => {
    const value = box[stat.key];
    const pool = boxes.map((other) => other[stat.key]).filter((v): v is number => typeof v === "number");
    if (typeof value !== "number" || pool.length < 6) return [];
    const rank = rankOf(value, pool, stat.lowFirst);
    return [
      {
        key: stat.key,
        label: stat.label,
        note: stat.note,
        value: `${num(value)}${stat.unit ? ` ${stat.unit}` : ""}`,
        rank,
        of: pool.length,
        trait: rank <= pool.length / 2 ? stat.high : stat.low,
      },
    ];
  });
}

/** En qué se distingue: los tres rasgos más alejados de la mitad de la tabla.
 *  Un equipo del montón en todo puede no tener ninguno. */
export function traits(all: Standing[], limit = 3): Standing[] {
  const edge = (item: Standing) => Math.min(item.rank - 1, item.of - item.rank);
  return all
    .filter((item) => item.trait && edge(item) < item.of / 4)
    .sort((a, b) => edge(a) - edge(b))
    .slice(0, limit);
}

export interface Output {
  /** Puntos fantasy por partido que suman los jugadores que tiene ahora. */
  total: number;
  rank: number;
  of: number;
  /** Parte que se lleva cada puesto y la media de la liga, de 0 a 1. */
  share: Record<Position, { own: number; league: number }>;
  /** El puesto que más se sale de lo normal hacia arriba. */
  best: Position;
  /** Quien más puntos fantasy pone, y qué parte. */
  star: { player: Player; share: number } | null;
}

const POSITIONS: Position[] = ["G", "F", "C"];

/** Qué se saca de fichar a sus jugadores: cuánto puntúan y quién se lo lleva. */
export function output(team: Team, teams: Team[], players: Player[]): Output | null {
  const made = (player: Player) => (player.perf.fpAvg ?? 0) * (player.perf.gamesPlayed ?? 0);
  const byClub = new Map<string, Record<Position, number>>();
  for (const player of players) {
    if (player.isCoach || !player.club || !player.position || !(player.position in { G: 1, F: 1, C: 1 })) continue;
    const row = byClub.get(player.club) ?? { G: 0, F: 0, C: 0 };
    row[player.position as Position] += made(player);
    byClub.set(player.club, row);
  }
  const sum = (row: Record<Position, number>) => row.G + row.F + row.C;
  const perGame = (code: string) => {
    const games = teams.find((other) => other.code === code)?.box?.games;
    const row = byClub.get(code);
    return games && row ? sum(row) / games : null;
  };
  const own = byClub.get(team.code);
  const total = perGame(team.code);
  if (!own || !total) return null;
  const pool = teams.map((other) => perGame(other.code)).filter((v): v is number => v !== null);
  const league = { G: 0, F: 0, C: 0 };
  for (const row of byClub.values()) for (const pos of POSITIONS) league[pos] += row[pos];
  const share = Object.fromEntries(
    POSITIONS.map((pos) => [pos, { own: own[pos] / sum(own), league: league[pos] / sum(league) }]),
  ) as Output["share"];
  const star = players.filter((player) => player.club === team.code && !player.isCoach).sort((a, b) => made(b) - made(a))[0];
  return {
    total,
    rank: rankOf(total, pool),
    of: pool.length,
    share,
    best: [...POSITIONS].sort((a, b) => share[b].own / share[b].league - share[a].own / share[a].league)[0],
    star: star && made(star) > 0 ? { player: star, share: made(star) / sum(own) } : null,
  };
}
