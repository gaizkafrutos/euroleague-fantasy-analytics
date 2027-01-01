/** La baraja: cada jugador con lo justo para enseñarlo en grande (escenario),
 *  en cromo o en la portada. Ver «Cómo se enseña a un jugador» en DESIGN.md. */
import { clubColor } from "@/lib/club-colors";
import { meta, players, pricedPlayers } from "@/lib/data";
import { displayName, prettyName } from "@/lib/format";
import { photo } from "@/lib/photos";
import { fixtureName } from "@/lib/projection";
import { isSignable } from "@/lib/squad";
import type { Player } from "@/lib/types";

export interface Ficha {
  id: number;
  apellido: string;
  completo: string;
  club: string;
  puesto: string;
  rival: string;
  precio: number;
  puntos: number;
  /** Puntos por encima de lo normal a su precio. */
  mas: number | null;
  /** Probabilidad de subir de precio, o de ganar si es entrenador. */
  prob: number | null;
  minutos: number | null;
  masMinutos: number | null;
  cartel: string | null;
  cromo: string | null;
  escudo: string | null;
  color: string;
  tinta: string;
  /** Se puede recomendar: ni duda ni baja, y con cinco partidos jugados. */
  ok: boolean;
  duda: boolean;
}

function ficha(p: Player): Ficha {
  const { bg, ink } = clubColor(p.club);
  const completo = displayName(p);
  return {
    id: p.id,
    apellido: prettyName((p.name ?? completo).split(",")[0]),
    completo,
    club: p.clubShort ?? p.club ?? "",
    puesto: p.isCoach ? "Entrenador" : ((({ G: "Base", F: "Alero", C: "Pívot" }) as Record<string, string>)[p.position ?? ""] ?? ""),
    rival: fixtureName(p.schedule.next),
    precio: p.price ?? 0,
    puntos: p.projectedFp ?? 0,
    mas: p.valueOverPrice ?? null,
    prob: (p.isCoach ? p.schedule.next?.winProb : p.outlook?.riseProb) ?? null,
    minutos: p.perf.minutesRecent ?? p.perf.minutesAvg ?? null,
    masMinutos: p.perf.minutesTrend ?? null,
    cartel: photo(p.thumb, "carteles"),
    cromo: photo(p.thumb, "cromos"),
    escudo: p.clubCrestThumb ?? null,
    color: bg,
    tinta: ink,
    ok: p.isCoach || (isSignable(p) && p.availability?.level !== "doubt" && (p.perf.gamesPlayed ?? 0) >= 5),
    duda: p.availability?.level === "doubt" || p.availability?.level === "out",
  };
}

export const jugadores: Ficha[] = pricedPlayers.map(ficha);
export const entrenadores: Ficha[] = players.filter((p) => p.isCoach && (p.price ?? 0) > 0 && p.schedule.next).map(ficha);
export const jornada = meta.currentRound;

/** Los tres nombres del día. Mismo orden que las listas de Mercado: quien más
 *  puntos saca por encima de lo normal a su precio, quien más proyecta y el
 *  entrenador que más proyecta. */
function primero(lista: Ficha[], valor: (f: Ficha) => number | null): Ficha | null {
  return lista.filter((f) => f.ok && valor(f) !== null).sort((a, b) => (valor(b) ?? 0) - (valor(a) ?? 0))[0] ?? null;
}

export const delDia = {
  fichaje: primero(jugadores, (f) => f.mas),
  capitan: primero(jugadores, (f) => f.puntos),
  entrenador: primero(entrenadores, (f) => f.puntos),
};
