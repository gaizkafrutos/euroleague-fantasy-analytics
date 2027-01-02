/** Índice de búsqueda para el buscador de la cabecera. SOLO servidor.
 *
 *  Lo construye el layout y se lo pasa al buscador como prop, así que viaja en
 *  el HTML de cada página con lo mínimo, en vez de todo `players.json` en el JS.
 *  Las cadenas normalizadas se calculan en el navegador la primera vez que se
 *  busca: repetían nombre y club en el HTML de todas las páginas.
 */
import { credits, displayName, positionLabel, prettyName } from "./format";
import type { SearchEntry } from "./search";
import { players, pricedPlayers, rosterPlayers, teams } from "./data";

const source = pricedPlayers.length ? pricedPlayers : rosterPlayers;
const coaches = players.filter((player) => player.isCoach && (player.price ?? 0) > 0);

// Equipos primero: escribir "real" llevaba a siete jugadores y no al club.
const teamEntries: SearchEntry[] = teams.map((team, index) => ({
  id: -1 - index,
  name: team.name ?? team.code,
  href: `/equipos/${team.code}`,
  meta: "Equipo",
  club: [team.short, team.code].filter(Boolean).join(" "),
}));

// Por proyección y no por orden alfabético: entre los que casan, arriba el que
// más importa fichar. Con los entrenadores, que también se fichan.
const playerEntries: SearchEntry[] = [...source, ...coaches]
  .sort((a, b) => (b.projectedFp ?? 0) - (a.projectedFp ?? 0))
  .map((player) => {
    // `displayName` y no `prettyName(player.name)`: los que no cruzan con el
    // censo tienen `name` a null, salían como "—" arriba del todo y no se
    // encontraban por su apellido.
    const name = displayName(player);
    const alias = player.marketName ? prettyName(player.marketName) : "";
    const club = player.clubShort ?? player.club ?? "";
    return {
      id: player.id,
      name,
      meta: [
        club,
        player.isCoach ? "Entrenador" : positionLabel(player.position),
        player.price ? credits(player.price) : null,
      ]
        .filter(Boolean)
        .join(" · "),
      ...(alias && alias !== name ? { alias } : {}),
      club,
    };
  });

export const searchIndex: SearchEntry[] = [...teamEntries, ...playerEntries];
