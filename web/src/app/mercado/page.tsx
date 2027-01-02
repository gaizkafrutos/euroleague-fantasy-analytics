/** El mercado: la página que se abre para trabajar. Aquí se preparan los datos;
 *  lo que se ve está en `components/market/Market.tsx`. */
import Link from "next/link";

import Market from "@/components/market/Market";
import detailsJson from "@/data/details.json";
import { meta, players, pricedPlayers, rosterPlayers, teams } from "@/lib/data";
import { checkedLater, dateTime, percent } from "@/lib/format";
import { roundInPlay } from "@/lib/projection";
import type { Player } from "@/lib/types";
import { pageMeta } from "@/lib/page-meta";

export const metadata = pageMeta(
  "Mercado",
  "Los precios del EuroLeague Fantasy Challenge cruzados con las estadísticas oficiales: " +
    "chollos, capitanes, entrenadores, rol al alza y el explorador completo.",
);

export default function MercadoPage() {
  const universe = meta.hasPrices ? pricedPlayers : rosterPlayers;
  // Solo la serie de puntos de cada uno, y solo de quien sale en el
  // explorador: details.json entero pesa más de un megabyte y viajaría
  // serializado dentro de la página.
  const inUniverse = new Set(universe.map((player) => String(player.id)));
  const details = Object.fromEntries(
    Object.entries(
      detailsJson as unknown as Record<string, { recent: Array<{ fp: number; played: boolean }> }>,
    )
      .filter(([id]) => inUniverse.has(id))
      .map(
        // Solo los partidos jugados: un DNP no es un 0 en la forma reciente.
        ([id, detail]) => [id, detail.recent.filter((game) => game.played).map((game) => game.fp)],
      ),
  );

  // Con pocas jornadas jugadas no se pueden exigir cinco partidos para
  // recomendar a alguien: la baraja saldría vacía hasta octubre.
  const inPlay = roundInPlay(meta.schedule);
  const roundsPlayed = Math.max(meta.currentRound - 1, 0);
  const minGames = Math.min(5, Math.max(1, roundsPlayed));

  const coaches = players.filter((player) => player.isCoach && (player.price ?? 0) > 0 && player.schedule.next);
  const isBaseline = meta.performanceSource.isBaseline;

  return (
    <>
      {/* Antes de pintar: si el enlace es de otra vista, no se enseña la baraja. */}
      <script dangerouslySetInnerHTML={{ __html: OTHER_VIEW }} />
      <h1 className="sr-only">Mercado, jornada {meta.currentRound}</h1>
      <Market
        players={universe.map(row)}
        coaches={coaches.map(row)}
        teams={teams}
        details={details}
        hasPrices={meta.hasPrices}
        minGames={minGames}
      />
      <section className="shell mk-source">
        <p>
          {meta.lastPriceCapture ? `Precios del ${dateTime(meta.lastPriceCapture)}` : "Sin precios todavía"}
          {meta.priceFreshness?.stale ? " (pendientes de revalorizar)" : ""}
          {inPlay ? `. Jornada en juego: ${inPlay.played} de ${inPlay.games} partidos` : ""}.
        </p>
        <details className="explain">
          <summary>De dónde salen los datos</summary>
          <p>
            {meta.seasonLabel}:{" "}
            {isBaseline
              ? `referencia de ${meta.performanceSource.games} partidos de la 2025-26`
              : `${meta.performanceSource.games} partidos de esta temporada`}
            , {universe.length} jugadores en el mercado y {percent(meta.matchRate)} identificados.
            {checkedLater(meta) ? ` Precios comprobados el ${dateTime(meta.lastPriceCheck)}.` : ""}
            {inPlay
              ? ` Quien ya ha jugado cuenta con su partido de la jornada ${meta.currentRound + 1}.`
              : ""}{" "}
            <Link href="/metodologia">Metodología</Link>.
          </p>
        </details>
      </section>
    </>
  );
}

/** Las mismas claves que lee `readUrl` en Market.tsx, que quita la clase. */
const OTHER_VIEW = `if(/[?&](vista=(cromos|tabla|grafico)|(orden|club|cols|min|desde|alza|sinbajas)=)/.test(location.search))document.documentElement.classList.add("vista-aparte")`;

/** Lo que Mercado necesita de cada jugador. Pasarle el registro entero
 *  serializaba unos 660 KB en el HTML de /mercado; esto lo deja en un tercio. */
const EXPLORER_PERF = [
  "games", "gamesPlayed", "minutesAvg", "minutesRecent", "minutesPrior", "minutesTrend", "minutesShareTrend",
  "fpAvg", "form", "formDelta", "lastFp", "consistency",
] as const;

/** Lo que el explorador lee de cada jugador, nada más: son 336 filas
 *  serializadas en la página y cada campo de sobra se paga al cargarla. */
function row(player: Player): Player {
  const perf = Object.fromEntries(EXPLORER_PERF.map((key) => [key, player.perf[key] ?? null]));
  const outlook = player.outlook
    ? {
        breakEven: player.outlook.breakEven,
        expectedChange: player.outlook.expectedChange,
        riseProb: player.outlook.riseProb,
        p90: player.outlook.p90,
      }
    : null;
  const fields = {
    id: player.id,
    name: player.name,
    marketName: player.marketName,
    club: player.club,
    clubName: player.clubName,
    clubShort: player.clubShort,
    // El escudo, solo para quien no tiene foto.
    clubCrestThumb: player.thumb ? undefined : player.clubCrestThumb,
    position: player.position,
    isCoach: player.isCoach,
    // La foto grande solo si no hay miniatura: la URL del CDN es larga.
    image: player.thumb ? null : player.image,
    thumb: player.thumb,
    price: player.price,
    priceGame: player.priceGame,
    pricePendingSource: player.pricePendingSource,
    priceDeltaLast: player.priceDeltaLast,
    projectedFp: player.projectedFp,
    projectedIfPlays: player.projectedIfPlays,
    playProb: player.playProb,
    playForm: player.playForm,
    expectedMinutes: player.expectedMinutes,
    valueOverPrice: player.valueOverPrice,
    valuePerCredit: player.valuePerCredit,
    valueProjected: player.valueProjected,
    bargainScore: player.bargainScore,
    schedule: player.schedule,
    availability: player.availability,
    registered: player.registered,
    outlook,
    perf,
  };
  // Lo que no tiene valor no viaja: "$undefined" ocupaba sitio en cada fila.
  return Object.fromEntries(
    Object.entries(fields).filter(([, value]) => value !== undefined),
  ) as unknown as Player;
}
