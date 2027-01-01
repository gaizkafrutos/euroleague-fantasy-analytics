/** Un jugador con lo justo para enseñarlo en grande (de cerca) o como cromo (de
 *  lejos). Ver «Cómo se enseña a un jugador» en DESIGN.md. Se calcula en el
 *  navegador a partir de la fila de la tabla: así los datos viajan una vez. */
import { clubColor } from "@/lib/club-colors";
import { displayName, prettyName } from "@/lib/format";
import { photo } from "@/lib/photos";
import { absenceNote, fixtureName } from "@/lib/projection";
import { isSignable } from "@/lib/squad";
import type { Player } from "@/lib/types";

export interface Ficha {
  id: number;
  isCoach: boolean;
  /** «G», «F» o «C»; vacío en los entrenadores. */
  position: string;
  surname: string;
  name: string;
  club: string;
  /** Club, puesto y próximo rival, en una línea. */
  line: string;
  price: number;
  points: number;
  /** Puntos por encima de lo normal a su precio. */
  extra: number | null;
  /** Probabilidad de subir de precio; en un entrenador, de ganar. */
  chance: number | null;
  minutes: number | null;
  moreMinutes: number | null;
  poster: string | null;
  card: string | null;
  crest: string | null;
  color: string;
  ink: string;
  /** Se puede recomendar: ni duda, ni baja, ni casi sin jugar. */
  fit: boolean;
  /** Por qué quizá no juegue, en una o dos palabras. */
  warning: string | null;
}

const POSITION: Record<string, string> = { G: "Base", F: "Alero", C: "Pívot" };

/** «Rogkavopoulos»: lo que cabe en un cromo. */
export function surnameOf(player: Player): string {
  return prettyName((player.name ?? displayName(player)).split(",")[0]);
}

function warning(player: Player): string | null {
  if (player.isCoach) return null;
  if (player.availability?.level === "out") return "Baja";
  if (player.availability?.level === "doubt") return "Duda";
  if (player.registered === false) return "Sin inscribir";
  const absent = absenceNote(player, true);
  return absent ? absent[0].toUpperCase() + absent.slice(1) : null;
}

export function toFicha(player: Player, minGames: number): Ficha {
  const { bg, ink } = clubColor(player.club);
  const name = displayName(player);
  const club = player.clubShort ?? player.club ?? "";
  const { perf } = player;
  const gain =
    perf.minutesTrend ??
    // Las primeras jornadas no hay tendencia: se compara con el año pasado.
    (typeof perf.minutesPrior === "number" && typeof perf.minutesAvg === "number" ? perf.minutesAvg - perf.minutesPrior : null);
  return {
    id: player.id,
    isCoach: player.isCoach,
    position: player.isCoach ? "" : (player.position ?? ""),
    surname: surnameOf(player),
    name,
    club,
    line: [club, player.isCoach ? "Entrenador" : POSITION[player.position ?? ""], player.schedule.next ? fixtureName(player.schedule.next) : null]
      .filter(Boolean)
      .join(" · "),
    price: player.price ?? 0,
    points: player.projectedFp ?? 0,
    extra: player.valueOverPrice ?? null,
    chance: (player.isCoach ? player.schedule.next?.winProb : player.outlook?.riseProb) ?? null,
    minutes: perf.minutesRecent ?? perf.minutesAvg ?? null,
    moreMinutes: gain,
    poster: photo(player.thumb, "carteles"),
    card: photo(player.thumb, "cromos"),
    crest: player.clubCrestThumb ?? null,
    color: bg,
    ink,
    fit: player.isCoach || (isSignable(player) && player.availability?.level !== "doubt" && (perf.gamesPlayed ?? 0) >= minGames),
    warning: warning(player),
  };
}
