import Link from "next/link";

import SquadConsole from "@/components/team/SquadConsole";
import { meta, players, pricedPlayers, rosterPlayers } from "@/lib/data";
import { optimalTrack, roundInPlay } from "@/lib/projection";
import type { Player } from "@/lib/types";
import { pageMeta } from "@/lib/page-meta";

export const metadata = pageMeta(
  "Mi equipo",
  "Tu plantilla del EuroLeague Fantasy Challenge sobre la cancha: quinteto, sexto hombre, banquillo y entrenador, con lo que de verdad puntúa cada uno.",
);

export default function TeamPage() {
  const market = meta.hasPrices ? pricedPlayers : rosterPlayers;
  // Los entrenadores no están en `rosterPlayers` (no tienen puesto), pero son
  // una plaza obligatoria de la plantilla y se fichan igual.
  const coaches = players.filter((player) => player.isCoach && (player.price ?? 0) > 0);

  const inPlay = roundInPlay(meta.schedule);
  const track = optimalTrack(meta.modelBacktest?.published);

  return (
    <>
    {/* Antes de pintar: con un equipo guardado, no se enseña «Monta tu equipo». */}
    <script dangerouslySetInnerHTML={{ __html: SAVED }} />
    <SquadConsole
      market={market.map(squadRow)}
      coaches={coaches.map(squadRow)}
      round={meta.currentRound}
      regularRounds={meta.totalRounds}
      rosterConfigured={Boolean(process.env.FANTAKING_TOKEN && process.env.EFA_FANTASY_TEAM_ID)}
    >
      <section className="shell mk-source">
        {inPlay ? (
          <p>
            La jornada {meta.currentRound} está en juego ({inPlay.played} de {inPlay.games} partidos). Quien ya ha
            jugado sale con su partido de la jornada {meta.currentRound + 1}, marcado «J{meta.currentRound + 1}».
          </p>
        ) : null}
        <details className="explain">
          <summary>Cómo coloca a tus jugadores</summary>
          <p>
            Los seis que más proyectan puntúan enteros, el mejor es el capitán y los cuatro últimos van al banquillo
            a la mitad. En el quinteto hay al menos uno de cada puesto: 2-2-1, 1-2-2, 2-1-2, 1-3-1 o 3-1-1.{" "}
            <Link href="/metodologia#reglas">Las reglas, en 30 segundos</Link>.
          </p>
          {track ? (
            <p>
              El total es una media, y la del mejor equipo sale algo alta: en {track.rounds} jornadas hizo{" "}
              {Math.round(track.real)} puntos donde proyectaba {Math.round(track.projected)}.
            </p>
          ) : null}
          <p>
            <b>T1, T2, T3:</b> el turno (día) de la jornada en que juega cada uno. Entre turno y turno se puede
            cambiar el capitán y mover gente entre pista y banquillo.
          </p>
        </details>
      </section>
    </SquadConsole>
    </>
  );
}

const SAVED = `try{var s=JSON.parse(localStorage.getItem("efa-squad"));if((s.ids||s).length||s.coach)document.documentElement.classList.add("equipo-guardado")}catch(e){}`;

/** Lo que la consola necesita de cada jugador. El registro entero (medias de
 *  caja, estadísticas del mercado, emparejamiento…) viajaba serializado en el
 *  HTML de la página: unos 690 KB para usar una docena de campos. */
function squadRow(player: Player): Player {
  return {
    id: player.id,
    name: player.name,
    marketName: player.marketName,
    club: player.club,
    clubName: player.clubName,
    clubShort: player.clubShort,
    clubCrestThumb: player.clubCrestThumb,
    position: player.position,
    isCoach: player.isCoach,
    // La foto grande solo si no hay miniatura: la URL es larga.
    image: player.thumb ? null : player.image,
    thumb: player.thumb,
    price: player.price,
    projectedFp: player.projectedFp,
    bargainScore: player.bargainScore,
    projectedIfPlays: player.projectedIfPlays,
    playProb: player.playProb,
    playForm: player.playForm,
    // Del parte y del próximo partido solo lo que pinta la consola: el registro
    // completo repetía 353 veces los mismos 20 partidos.
    availability: player.availability
      ? {
          level: player.availability.level,
          label: player.availability.label,
          detail: player.availability.detail,
        }
      : null,
    registered: player.registered,
    outlook: player.outlook ? { sd: player.outlook.sd } : null,
    schedule: {
      difficulty: null,
      next: player.schedule.next
        ? {
            opponent: player.schedule.next.opponent,
            home: player.schedule.next.home,
            turn: player.schedule.next.turn,
            turns: player.schedule.next.turns,
            round: player.schedule.next.round,
            ahead: player.schedule.next.ahead,
          }
        : null,
    },
    perf: { gamesPlayed: player.perf.gamesPlayed },
  } as unknown as Player;
}
