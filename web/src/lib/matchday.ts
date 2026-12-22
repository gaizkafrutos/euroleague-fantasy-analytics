/** El próximo partido de cada club: contra quién, con qué probabilidad de ganar
 *  y con qué entrenador.
 *
 *  El pronóstico viaja en el registro de cada jugador (`schedule.next`), que es
 *  donde lo necesita la ficha. Aquí se reúne por club para poder elegir
 *  entrenador sin abrir una ficha de jugador. */
import { players } from "./data";
import type { NextGame, Player } from "./types";

export interface ClubMatch {
  club: string;
  next: NextGame;
  /** Su entrenador en el Fantasy, si está en el mercado. */
  coach: Player | null;
}

const byClub = new Map<string, ClubMatch>();
for (const player of players) {
  const next = player.schedule?.next;
  if (!player.club || !next) continue;
  const known = byClub.get(player.club);
  if (!known) byClub.set(player.club, { club: player.club, next, coach: player.isCoach ? player : null });
  else if (player.isCoach) known.coach = player;
}

export function clubMatch(code: string): ClubMatch | null {
  return byClub.get(code) ?? null;
}
