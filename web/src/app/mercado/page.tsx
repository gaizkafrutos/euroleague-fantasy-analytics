/** El mercado: la página que se abre para trabajar.
 *
 *  Seis listas cortas (chollos, capitanes, entrenadores, quién va a subir, rol
 *  y regularidad) y el explorador completo. Hasta diciembre de 2026 enseñaba el
 *  once óptimo con 100 créditos; a estas alturas nadie tiene 100, así que el
 *  mejor equipo se calcula en Mi equipo, con el presupuesto de cada uno.
 */
import type { Metadata } from "next";
import Link from "next/link";

import MarketExplorer from "@/components/market/MarketExplorer";
import Signals from "@/components/market/Signals";
import { PlayerCell } from "@/components/ui/primitives";
import detailsJson from "@/data/details.json";
import { meta, players, pricedPlayers, rosterPlayers, teams } from "@/lib/data";
import { checkedLater, credits, dateTime, num, percent } from "@/lib/format";
import { fixtureName, roundInPlay } from "@/lib/projection";
import { isSignable } from "@/lib/squad";
import type { Player } from "@/lib/types";

export const metadata: Metadata = {
  title: "Mercado",
  description:
    "Los precios del EuroLeague Fantasy Challenge cruzados con las estadísticas oficiales: " +
    "chollos, rol al alza, los más regulares y el explorador completo.",
};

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

  // Las señales se adaptan al punto de la temporada: con una jornada jugada no
  // hay "últimas cinco", y exigirlas dejaba las tres listas vacías hasta
  // octubre. Hasta la J5, el rol se mide contra la temporada anterior.
  const inPlay = roundInPlay(meta.schedule);
  const roundsPlayed = Math.max(meta.currentRound - 1, 0);
  const early = roundsPlayed < 5;
  const minGames = Math.min(5, Math.max(1, roundsPlayed));
  // Regularidad (lo ya jugado) y seguridad de la proyección (su margen de
  // error) son dos cifras distintas; antes las dos se llamaban "fiabilidad" y
  // la tarjeta enseñaba una y el explorador la otra. La tarjeta es la de la
  // regularidad, la misma del explorador, y pide más partidos según avanza la
  // temporada (de 3 a 10). Sin tres jornadas no hay regularidad: hasta
  // entonces se enseña la seguridad de la proyección, con su nombre.
  const byCertainty = roundsPlayed < 3;
  const regularGames = Math.min(10, Math.max(3, roundsPlayed));

  // Ni bajas ni dudas: una lista de recomendados no puede empezar por alguien
  // que quizá no juegue. Las dudas siguen en el explorador, con su aviso.
  const recommendable = (player: Player) => isSignable(player) && player.availability?.level !== "doubt";
  const topBargains = [...universe]
    .filter((player) => (player.perf.gamesPlayed ?? 0) >= minGames && recommendable(player))
    .sort((a, b) => (b.bargainScore ?? 0) - (a.bargainScore ?? 0))
    .slice(0, 5);

  const minutesGain = (player: Player) =>
    (player.perf.minutesAvg ?? 0) - (player.perf.minutesPrior ?? player.perf.minutesAvg ?? 0);
  const risingRole = early
    ? [...universe]
        .filter(
          (player) =>
            (player.perf.gamesPlayed ?? 0) >= 1 &&
            typeof player.perf.minutesPrior === "number" &&
            recommendable(player),
        )
        .sort((a, b) => minutesGain(b) - minutesGain(a))
        .slice(0, 5)
    : [...universe]
        .filter(
          (player) =>
            (player.perf.gamesPlayed ?? 0) >= 5 &&
            (player.perf.minutesShareTrend ?? 0) > 0 &&
            recommendable(player),
        )
        .sort((a, b) => (b.perf.minutesShareTrend ?? 0) - (a.perf.minutesShareTrend ?? 0))
        .slice(0, 5);

  // Primeras jornadas, sin regularidad propia todavía: quien tiene la horquilla
  // más estrecha para lo que proyecta.
  const spread = (player: Player) =>
    player.outlook && (player.projectedFp ?? 0) > 0
      ? (player.outlook.ceiling - player.outlook.floor) / (player.projectedFp as number)
      : Number.POSITIVE_INFINITY;
  const mostConsistent = byCertainty
    ? [...universe]
        .filter((player) => (player.projectedFp ?? 0) >= 10 && recommendable(player))
        .sort((a, b) => spread(a) - spread(b))
        .slice(0, 5)
    : [...universe]
        .filter(
          (player) =>
            (player.perf.gamesPlayed ?? 0) >= regularGames &&
            (player.perf.fpAvg ?? 0) >= 10 &&
            recommendable(player),
        )
        .sort((a, b) => (b.perf.consistency ?? 0) - (a.perf.consistency ?? 0))
        .slice(0, 5);

  const byProjection = (a: Player, b: Player) => (b.projectedFp ?? 0) - (a.projectedFp ?? 0);
  const captains = universe.filter(recommendable).sort(byProjection).slice(0, 5);
  const coaches = players
    .filter((player) => player.isCoach && (player.price ?? 0) > 0 && player.schedule.next)
    .sort(byProjection)
    .slice(0, 5);
  const aboutToRise = universe
    .filter((player) => recommendable(player) && player.outlook)
    .sort(
      (a, b) =>
        (b.outlook?.riseProb ?? 0) - (a.outlook?.riseProb ?? 0) ||
        (b.outlook?.expectedChange ?? 0) - (a.outlook?.expectedChange ?? 0),
    )
    .slice(0, 5);

  const isBaseline = meta.performanceSource.isBaseline;

  return (
    <>
      <section className="shell hero is-compact">
        <h1>Mercado</h1>
        <p className="lede">
          Jornada {meta.currentRound}
          {inPlay ? ` en juego (${inPlay.played} de ${inPlay.games} partidos)` : ""}
          {" · "}
          {meta.lastPriceCapture ? `precios del ${dateTime(meta.lastPriceCapture)}` : "sin precios todavía"}
          {meta.priceFreshness?.stale ? " (pendientes de revalorizar)" : ""}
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
        <div className="hero-actions">
          <Link className="button-primary" href="/mi-equipo">
            Montar mi equipo
          </Link>
          <a className="button-ghost" href="#explorador">
            Buscar jugadores
          </a>
        </div>
      </section>

      {/* -------------------------------------------------------- señales */}
      <section className="section shell is-first">
        <h2 className="section-title">Para la jornada {meta.currentRound}</h2>
        <Signals
          items={[
            {
              key: "chollos",
              tab: "Chollos",
              content: (
                <RankCard
                  title="Mejores chollos"
                  note="Puntos que proyectan por encima de lo normal a su precio."
                  detail={(player) => `${num(player.projectedFp)} pts · ${credits(player.price)}`}
                  players={topBargains}
                  render={(player) => (typeof player.valueOverPrice === "number" ? signedNum(player.valueOverPrice) : num(player.bargainScore, 0))}
                />
              ),
            },
            {
              key: "capitan",
              tab: "Capitán",
              content: (
                <RankCard
                  title="Para capitán"
                  note="Los que más proyectan. El capitán puntúa doble."
                  players={captains}
                  render={(player) => num(player.projectedFp)}
                  detail={(player) =>
                    typeof player.outlook?.p90 === "number" ? `techo ${num(player.outlook.p90, 0)} pts` : credits(player.price)
                  }
                />
              ),
            },
            {
              key: "entrenadores",
              tab: "Entrenador",
              content: (
                <RankCard
                  title="Entrenadores"
                  note="Puntúan solo por el resultado: probabilidad de ganar su próximo partido."
                  players={coaches}
                  meta={(player) => fixtureName(player.schedule.next)}
                  render={(player) => percent(player.schedule.next?.winProb ?? null)}
                  detail={(player) => `${num(player.projectedFp)} pts · ${credits(player.price)}`}
                />
              ),
            },
            {
              key: "suben",
              tab: "Suben",
              content: (
                <RankCard
                  title="Van a subir de precio"
                  note="Probabilidad de que su precio suba tras la jornada."
                  players={aboutToRise}
                  render={(player) => percent(player.outlook?.riseProb ?? null)}
                  detail={(player) => `${num(player.projectedFp)} pts · ${credits(player.price)}`}
                />
              ),
            },
            {
              key: "rol",
              tab: "Más minutos",
              content: (
                <RankCard
                  title="Rol al alza"
                  note={
                    early
                      ? "Más minutos por partido que el año pasado: rol nuevo, o ganado."
                      : "Más minutos por partido en sus últimos partidos que en los primeros. Debajo, cuánto más del total de su equipo."
                  }
                  players={risingRole}
                  // Se ordena por la parte de los minutos del equipo (las prórrogas no
                  // la inflan), pero se enseña en minutos: "+6,5 pp" se leía como
                  // puntos fantasy.
                  render={(player) =>
                    early
                      ? `${minutesGain(player) >= 0 ? "+" : "−"}${num(Math.abs(minutesGain(player)))} min`
                      : `${signedNum(player.perf.minutesTrend ?? 0)} min`
                  }
                  detail={
                    early
                      ? undefined
                      : (player) => `${num((player.perf.minutesShareTrend ?? 0) * 100, 1)} % más del equipo`
                  }
                />
              ),
            },
            {
              key: "regulares",
              tab: "Regulares",
              content: (
                <RankCard
                  title={byCertainty ? "Proyección más segura" : "Los más regulares"}
                  note={
                    byCertainty
                      ? "La horquilla más estrecha para lo que proyectan. Sin tres jornadas aún no hay regularidad propia."
                      : "Los que menos se mueven de su media. La cifra es entre qué puntos cae la mitad de sus partidos."
                  }
                  players={mostConsistent}
                  render={(player) =>
                    byCertainty
                      ? player.outlook
                        ? `${num(player.outlook.floor, 0)}–${num(player.outlook.ceiling, 0)}`
                        : "—"
                      : player.perf.fpFloor !== null && player.perf.fpCeiling !== null
                        ? `${num(player.perf.fpFloor, 0)}–${num(player.perf.fpCeiling, 0)}`
                        : percent(player.perf.consistency)
                  }
                  detail={
                    byCertainty
                      ? undefined
                      : (player) => `media ${num(player.perf.fpAvg)}`
                  }
                />
              ),
            },
          ]}
        />
      </section>

      {/* ---------------------------------------------------- explorador */}
      <section className="section shell" id="explorador">
        <div className="section-head">
          <div>
            <h2>Todos los jugadores</h2>
          </div>
        </div>
        <MarketExplorer
          players={universe.map(explorerRow)}
          teams={teams}
          details={details}
          hasPrices={meta.hasPrices}
        />
      </section>
    </>
  );
}

function signedNum(value: number): string {
  return `${value >= 0 ? "+" : "−"}${num(Math.abs(value))}`;
}

function RankCard({
  title,
  note,
  players,
  render,
  detail,
  meta,
}: {
  title: string;
  note: string;
  players: Player[];
  render: (player: Player) => string;
  /** Una segunda cifra, pequeña, bajo la principal. */
  detail?: (player: Player) => string;
  /** Lo que va bajo el nombre, si no es club y puesto. */
  meta?: (player: Player) => string;
}) {
  return (
    <div className="card">
      <div className="card-head" style={{ display: "block", marginBottom: 16 }}>
        <div className="card-title">{title}</div>
        <p className="card-note" style={{ margin: "6px 0 0" }}>
          {note}
        </p>
      </div>
      {players.length ? (
        <ol className="rank-list">
          {players.map((player, index) => (
            <li key={player.id} className={index === 0 ? "is-lead" : undefined}>
              <PlayerCell player={player} meta={meta?.(player)} />
              <span className="rank-value">
                {render(player)}
                {detail ? <small className="rank-detail">{detail(player)}</small> : null}
              </span>
            </li>
          ))}
        </ol>
      ) : (
        <p className="muted" style={{ margin: 0, fontSize: "0.85rem" }}>
          Aún no hay partidos suficientes para este ranking.
        </p>
      )}
    </div>
  );
}

/** Lo que el explorador necesita de cada jugador. Pasarle el registro entero
 *  serializaba unos 660 KB en el HTML de /mercado; esto lo deja en un tercio. */
const EXPLORER_PERF = [
  "games", "gamesPlayed", "minutesAvg", "minutesTrend", "minutesShareTrend",
  "fpAvg", "form", "formDelta", "lastFp", "consistency",
] as const;

/** Lo que el explorador lee de cada jugador, nada más: son 336 filas
 *  serializadas en la página y cada campo de sobra se paga al cargarla. */
function explorerRow(player: Player): Player {
  const perf = Object.fromEntries(EXPLORER_PERF.map((key) => [key, player.perf[key] ?? null]));
  const outlook = player.outlook
    ? {
        breakEven: player.outlook.breakEven,
        expectedChange: player.outlook.expectedChange,
        riseProb: player.outlook.riseProb,
        p90: player.outlook.p90,
      }
    : null;
  const row = {
    id: player.id,
    name: player.name,
    marketName: player.marketName,
    club: player.club,
    clubName: player.clubName,
    clubShort: player.clubShort,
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
    Object.entries(row).filter(([, value]) => value !== undefined),
  ) as unknown as Player;
}
