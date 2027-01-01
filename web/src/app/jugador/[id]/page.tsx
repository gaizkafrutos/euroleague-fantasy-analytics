import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import type { CSSProperties } from "react";

import CourtRole from "@/components/advanced/CourtRole";
import FantasyMix from "@/components/advanced/FantasyMix";
import PercentileStrip from "@/components/advanced/PercentileStrip";
import PriceOutlook from "@/components/advanced/PriceOutlook";
import ShotChart from "@/components/advanced/ShotChart";
import GameLogTable from "@/components/advanced/GameLogTable";
import GameLogBars from "@/components/charts/GameLogBars";
import PriceHistory from "@/components/charts/PriceHistory";
import AddToSquad from "@/components/team/AddToSquad";
import { PositionBadge, prettyName } from "@/components/ui/primitives";
import { seasonLabel, sequentialClass } from "@/lib/advanced";
import { getDetail, getPlayer, getTeam, meta, players } from "@/lib/data";
import { POSITION_PLURAL, credits, dateShort, displayName, num, percent, positionLabel, signed } from "@/lib/format";
import { percentileOf, poolSize, type PercentileKey } from "@/lib/percentiles";
import { absenceNote, fixtureName, playRisk, turnLabel } from "@/lib/projection";
import { METHOD_LABEL } from "@/lib/matching";
import { coachVerdict, verdictFor } from "@/lib/verdict";
import type { Player } from "@/lib/types";
import { pageMeta } from "@/lib/page-meta";
import Explain from "@/components/ui/Explain";

export function generateStaticParams() {
  return players.map((player) => ({ id: String(player.id) }));
}

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const player = getPlayer(Number(id));
  if (!player) return { title: "Jugador no encontrado" };
  const name = displayName(player);
  const role = player.isCoach ? "Entrenador" : positionLabel(player.position);
  const facts = [
    player.price ? `cuesta ${credits(player.price)}` : null,
    player.projectedFp !== null ? `proyecta ${num(player.projectedFp)} puntos` : null,
  ].filter(Boolean);
  return pageMeta(
    name,
    `${name}, ${role.toLowerCase()} de ${player.clubShort ?? player.clubName ?? "la Euroliga"}` +
      `${facts.length ? `: ${facts.join(" y ")} para la jornada ${meta.currentRound}` : ""}. ` +
      "Si sube o baja de precio, próximos rivales y cómo ha jugado.",
  );
}

/** Un globo: el número que importa, y dónde cae ese número entre los suyos.
 *
 *  Los seis son medias de caja, no puntuación fantasy: son las que explican
 *  POR QUÉ puntúa, que es lo que la ficha anterior no contaba en ningún sitio.
 */
interface OrbSpec {
  key: PercentileKey;
  label: string;
  /** Abreviatura de acta (PTS, REB…): la palabra entera no cabía en el aro
   *  del móvil sin bajar a 7 px. */
  short: string;
  value: number | null | undefined;
  unit?: string;
  /** El ± es polaridad, no magnitud: no lleva arco de percentil. */
  polarity?: boolean;
}

/** Partidos a partir de los cuales suelo, techo y dispersión dicen algo. */
const MIN_GAMES_FOR_SPREAD = 3;

export default async function PlayerPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const player = getPlayer(Number(id));
  if (!player) notFound();

  const detail = await getDetail(player.id);
  const team = getTeam(player.club);
  const verdict = player.isCoach ? coachVerdict(player, team) : verdictFor(player);
  const groupSize = poolSize(player.position);
  const perf = player.perf;
  const { given, surname } = splitName(player);
  // Sin partidos en la referencia, la proyección es un cero por falta de
  // datos, no una predicción. Se enseña como ausencia.
  const hasGames = (perf.gamesPlayed ?? 0) > 0;
  // La proyección ya no depende de haber jugado esta temporada: se apoya en la
  // anterior (o en el precio) hasta que haya partidos.
  // Un cero de baja sí es una predicción (no va a jugar): se enseña como 0.
  const hasProjection =
    typeof player.projectedFp === "number" &&
    (player.projectedFp > 0 || player.availability?.level === "out");
  const risk = playRisk(player);
  const absence = absenceNote(player);
  const next = player.schedule.next ?? null;

  // El color del club entra solo aquí, y entra dos veces: el halo con el tono
  // del escudo, y los aros con ese mismo tono llevado a una luminosidad fija
  // para que los veinte pasen contraste sin elegir ninguno a ojo. Si un club
  // no tiene fila en club_colors.csv, todo cae al acento del sitio.
  const stageStyle = {
    "--club": team?.colors?.halo ?? "var(--surface-3)",
    "--stat-dark": team?.colors?.statDark ?? "var(--accent)",
    "--stat-light": team?.colors?.statLight ?? "var(--accent)",
  } as CSSProperties;

  const left: OrbSpec[] = [
    { key: "ptsAvg", label: "Puntos", short: "PTS", value: perf.ptsAvg },
    { key: "rebAvg", label: "Rebotes", short: "REB", value: perf.rebAvg },
    { key: "astAvg", label: "Asistencias", short: "AST", value: perf.astAvg },
  ];
  const right: OrbSpec[] = [
    { key: "minutesAvg", label: "Minutos", short: "MIN", value: perf.minutesAvg },
    { key: "pirAvg", label: "Valoración", short: "VAL", value: perf.pirAvg },
    { key: "plusMinusAvg", label: "Más / menos", short: "+/−", value: perf.plusMinusAvg, polarity: true },
  ];
  const hasOrbs = [...left, ...right].some((spec) => usable(spec.value));

  // Lo que va plegado al final: el perfil de juego del jugador.
  const profileParts = [
    detail.mix ? "de dónde salen sus puntos" : null,
    detail.court ? "minutos en pista" : null,
    detail.shots && meta.league ? "mapa de tiro" : null,
    detail.official ? "eficiencia" : null,
    player.isCoach ? null : "rol",
  ].filter((part): part is string => Boolean(part));
  const hasProfile = profileParts.length > 0;

  return (
    <>
      {/* ============================================================= stage */}
      <section className="ficha-stage" style={stageStyle}>
        <div className="ficha-halo" aria-hidden />
        <div className="ficha-arc" aria-hidden />
        {player.dorsal ? (
          <div className="ficha-dorsal" aria-hidden>
            {player.dorsal}
          </div>
        ) : null}

        <div className="shell ficha-inner">
          <Link href="/mercado" className="crumb">
            <span aria-hidden>←</span> Mercado
          </Link>

          <p className="ficha-eyebrow">
            <span className="ficha-dot" aria-hidden />
            {player.clubName ?? "Sin equipo"}
            {player.dorsal ? ` · dorsal ${player.dorsal}` : ""}
          </p>

          <h1 className="ficha-name">
            {given ? <span className="given">{given}</span> : null}
            {surname}
          </h1>

          <div className="ficha-meta">
            {team?.crest ? (
              <Image className="ficha-crest" src={team.crest} alt="" width={22} height={22} />
            ) : null}
            {player.isCoach ? <span className="badge">Entrenador</span> : <PositionBadge position={player.position} />}
            {player.height ? <span className="badge">{player.height} cm</span> : null}
            {player.birthDate ? <span className="badge">{age(player.birthDate)} años</span> : null}
            {player.country ? <span className="badge">{player.country}</span> : null}
            <span
              className="ficha-price num"
              title={
                typeof player.priceGame === "number"
                  ? `Precio al cerrar la jornada. Ahora mismo en el juego: ${credits(player.priceGame)}`
                  : undefined
              }
            >
              {credits(player.price)}
              <small>
                {priceSinceOpen(player)}
                {typeof player.priceGame === "number" ? " · pendiente" : ""}
              </small>
            </span>
            {/* Fichar y Comparar van juntos: sueltos, en el móvil Comparar
                caía solo a una tercera línea. */}
            <span className="ficha-actions">
              <AddToSquad id={player.id} isCoach={player.isCoach} name={displayName(player)} />
              <Link className="button-ghost ficha-compare" href={`/comparar?ids=${player.id}`}>
                Comparar
              </Link>
            </span>
          </div>

          <div className={`ficha-orbit${hasOrbs ? "" : " is-bare"}`}>
            <div className="ficha-metrics is-left">
              {left.map((spec) => (
                <Orb key={spec.key} player={player} spec={spec} />
              ))}
            </div>

            <figure className="ficha-portrait">
              {player.image ? (
                <Image
                  src={player.image}
                  alt=""
                  width={750}
                  height={1000}
                  sizes="(min-width: 620px) 340px, 62vw"
                  priority
                  fetchPriority="high"
                />
              ) : player.isCoach && team?.crest ? (
                // El feed no trae retrato de los entrenadores: el escudo de su
                // equipo, que es por lo que puntúan, en vez de una inicial.
                <div className="ficha-portrait-crest" aria-hidden>
                  <Image src={team.crest} alt="" width={180} height={180} />
                </div>
              ) : (
                <div className="ficha-portrait-empty" aria-hidden>
                  {surname.slice(0, 1)}
                </div>
              )}
            </figure>

            <div className="ficha-metrics is-right">
              {right.map((spec) => (
                <Orb key={spec.key} player={player} spec={spec} />
              ))}
            </div>
          </div>

          {/* Lo que solo está aquí: la capa de fantasy tiene color propio,
              ni el del sitio ni el del club. */}
          <div className="ficha-band">
            <p className="ficha-band-label">Para la jornada</p>
            <dl className="ficha-band-grid">
              <BandItem
                label="Proyección"
                value={hasProjection ? num(player.projectedFp) : "—"}
                unit={hasProjection ? "pts" : undefined}
                note={
                  risk !== null && typeof player.projectedIfPlays === "number"
                    ? risk === 0
                      ? `de baja · si jugara ${num(player.projectedIfPlays)}`
                      : `si juega ${num(player.projectedIfPlays)} · ${percent(risk)}`
                    : pctNote(player, "projectedFp")
                }
              />
              <BandItem
                label="Por crédito"
                value={hasProjection ? num(player.valueProjected ?? player.valuePerCredit, 2) : "—"}
                unit={hasProjection ? "pts/cr" : undefined}
                note={pctNote(player, "valueProjected")}
              />
              {/* Al entrenador no le aplica la regularidad: en su sitio, lo que
                  decide sus puntos. */}
              {player.isCoach ? (
                <BandItem
                  label="Su equipo"
                  value={
                    team?.box && typeof team.box.wins === "number"
                      ? `${team.box.wins}-${team.box.losses ?? 0}`
                      : "—"
                  }
                  note="balance"
                />
              ) : (
                <BandItem
                  label="Suele hacer"
                  value={
                    (perf.gamesPlayed ?? 0) >= 3 && perf.fpFloor !== null && perf.fpCeiling !== null
                      ? `${num(perf.fpFloor, 0)}–${num(perf.fpCeiling, 0)}`
                      : "—"
                  }
                  unit={(perf.gamesPlayed ?? 0) >= 3 ? "pts" : undefined}
                  note={
                    (perf.gamesPlayed ?? 0) >= 3
                      ? [pctNote(player, "consistency"), "en regularidad"].filter(Boolean).join(" ")
                      : "3+ partidos"
                  }
                />
              )}
              <BandItem
                label="Próximo partido"
                value={next ? fixtureName(next) : "—"}
                note={
                  next
                    ? [turnLabel(next, true), `${percent(next.winProb)} gana`].filter(Boolean).join(" · ")
                    : null
                }
              />
            </dl>
          </div>

          {absence ? <p className="ficha-note is-notice">{absence}.{player.playForm?.waiting ? "" : " La proyección es para si juega."}</p> : null}

          {groupSize && hasGames ? (
            <p className="ficha-note">
              Los percentiles comparan con los {groupSize}{" "}
              {(POSITION_PLURAL[player.position ?? ""] ?? "jugadores").toLowerCase()} del mercado
              que han jugado.
            </p>
          ) : null}
        </div>
      </section>

      {/* ========================================================= veredicto */}
      <section className="section shell">
        {/* El juicio, antes que los datos que lo sostienen. La ficha tenía
            dieciséis números y ninguna conclusión. */}
        <div className={`verdict is-${verdict.tone}`}>
          <p className="verdict-headline">{verdict.headline}</p>
          {verdict.reasons.length ? (
            <ul className="verdict-reasons">
              {verdict.reasons.map((reason) => (
                <li key={reason}>{reason}</li>
              ))}
            </ul>
          ) : null}
        </div>
      </section>

      {player.outlook && player.price && typeof player.projectedFp === "number" ? (
        <section className="section shell">
          <div className="card">
            <div className="card-head">
              <div>
                <h2 className="card-title">¿Sube o baja de precio?</h2>
                <p className="card-note" style={{ margin: "4px 0 0" }}>
                  El juego revaloriza según lo que puntúa frente a lo que cuesta.
                </p>
                <Explain summary="Cómo de fiable es">
                  Ajustado sobre {meta.priceModel?.n ?? "—"} variaciones reales (
                  {meta.priceModel?.source ?? "—"}): con los puntos de la jornada explica el{" "}
                  {percent(meta.priceModel?.r2 ?? null)} de cada cambio. Lo incierto es cuánto va a
                  puntuar, así que la previsión es orientativa.
                </Explain>
              </div>
            </div>
            <PriceOutlook
              outlook={player.outlook}
              projection={player.projectedFp}
              price={player.price}
              out={player.availability?.level === "out"}
            />
          </div>
        </section>
      ) : null}
      {/* Primero lo que sirve para decidir (calendario y de dónde sale la
          cifra, junto al precio de arriba); luego lo que ha hecho; y al final,
          plegado, el perfil de juego. Antes iban doce bloques seguidos con el
          mismo peso y la proyección quedaba al fondo de la página. */}
      <section className="section shell">
        <div className="grid grid-2">
          <div className="card">
            <div className="card-head">
              <div>
                <h2 className="card-title">Próximos partidos</h2>
                <p className="card-note" style={{ margin: "4px 0 0" }}>
                  Lo que concede cada rival a los{" "}
                  {(POSITION_PLURAL[player.position ?? ""] ?? "jugadores").toLowerCase()}, frente a
                  la media de la liga.
                </p>
              </div>
            </div>
            {detail.fixtures.length ? (
              <ul className="fixture-list">
                {detail.fixtures.map((fixture) => {
                  const rival = getTeam(fixture.opponent);
                  const key = (player.position ?? "all") as "G" | "F" | "C" | "all";
                  const index = rival?.allowed?.index?.[key] ?? null;
                  return (
                    <li key={`${fixture.round}-${fixture.opponent}`}>
                      <span>
                        <strong>J{fixture.round}</strong>{" "}
                        <span className="muted">{fixture.home ? "vs" : "@"}</span>{" "}
                        {rival?.short ?? fixture.opponent}
                      </span>
                      <span className="fixture-side">
                        {index !== null ? (
                          <span
                            className={`fixture-allowed dv-${sequentialClass(index)}`}
                            title={`Concede ${num(rival?.allowed?.[key] ?? null)} pts fantasy por partido a este puesto`}
                          >
                            {Math.round((index - 1) * 100) === 0
                              ? "0 %"
                              : `${index >= 1 ? "+" : "−"}${Math.abs(Math.round((index - 1) * 100))} %`}
                          </span>
                        ) : null}
                        <span className="muted num">{dateShort(fixture.date)}</span>
                      </span>
                    </li>
                  );
                })}
              </ul>
            ) : (
              <p className="muted" style={{ margin: 0 }}>
                Sin calendario disponible.
              </p>
            )}
          </div>

          <ProjectionBreakdown player={player} />
        </div>
      </section>

      <section className="section shell">
        <div className="grid grid-2">
          {player.isCoach ? (
            <CoachTeamCard team={team} />
          ) : (
          <div className="card">
            <div className="card-head">
              <div>
                <h2 className="card-title">Partido a partido</h2>
                <p className="card-note" style={{ margin: "4px 0 0" }}>
                  Puntuación fantasy calculada con el baremo oficial del juego sobre los
                  boxscores reales.
                </p>
              </div>
            </div>
            <GameLogBars
              games={detail.recent}
              average={perf.fpAvg}
              floor={perf.fpFloor}
            />
            <GameLogTable games={detail.recent} />
          </div>
          )}

          <div className="card">
            <div className="card-head">
              <div>
                <h2 className="card-title">Evolución del precio</h2>
                <p className="card-note" style={{ margin: "4px 0 0" }}>
                  Un punto por captura del mercado.
                </p>
              </div>
            </div>
            <PriceHistory points={detail.priceHistory} />
          </div>
        </div>
      </section>

      {hasProfile ? (
        <section className="section shell">
          <details className="profile-fold">
            <summary>
              <h2 className="profile-fold-title">Perfil de juego</h2>
              <span className="profile-fold-note">{profileParts.join(" · ")}</span>
            </summary>
            <div className="profile-fold-body">
              {detail.mix || detail.court ? (
                <div className="grid grid-2">
                  {detail.mix ? (
                    <div className="card">
                      <div className="card-head">
                        <div>
                          <h2 className="card-title">De dónde salen sus puntos</h2>
                          <p className="card-note" style={{ margin: "4px 0 0" }}>
                            Media por partido de cada acción del baremo · {seasonLabel(detail.mix.season)},{" "}
                            {detail.mix.games} {detail.mix.games === 1 ? "partido" : "partidos"}.
                          </p>
                        </div>
                      </div>
                      <FantasyMix mix={detail.mix} />
                    </div>
                  ) : null}
                  {detail.court ? (
                    <div className="card">
                      <div className="card-head">
                        <div>
                          <h2 className="card-title">En pista</h2>
                          <p className="card-note" style={{ margin: "4px 0 0" }}>
                            Reconstruido cambio a cambio desde el jugada a jugada oficial.
                          </p>
                        </div>
                      </div>
                      <CourtRole court={detail.court} />
                    </div>
                  ) : null}
                </div>
              ) : null}

              {detail.shots && meta.league ? (
                <div className="card">
                  <div className="card-head">
                    <div>
                      <h2 className="card-title">Mapa de tiro</h2>
                      <p className="card-note" style={{ margin: "4px 0 0" }}>
                        Cada tiro fallado le resta un punto fantasy: dónde tira importa tanto como
                        cuánto.
                      </p>
                    </div>
                  </div>
                  <ShotChart
                    uid={String(player.id)}
                    shots={detail.shots}
                    league={meta.league.zones}
                    keys={meta.league.zoneKeys}
                    labels={meta.league.zoneLabels}
                  />
                </div>
              ) : null}

              <div className="grid grid-2">
                {detail.official ? (
                  <div className="card">
                    <div className="card-head">
                      <div>
                        <h2 className="card-title">Eficiencia</h2>
                        <p className="card-note" style={{ margin: "4px 0 0" }}>
                          Avanzadas oficiales de la Euroliga, en percentil frente a su puesto.
                        </p>
                      </div>
                    </div>
                    <PercentileStrip official={detail.official} />
                  </div>
                ) : null}

                {player.isCoach ? null : (
                <div className="card">
                  <div className="card-head">
                    <h2 className="card-title">Rol y recorrido</h2>
                  </div>
                  <dl className="fact-list">
                    <Row
                      label="Minutos últimos 5"
                      value={
                        typeof perf.minutesTrend === "number" && Math.abs(perf.minutesTrend) >= 0.05
                          ? `${num(perf.minutesRecent)} (${signed(perf.minutesTrend)})`
                          : num(perf.minutesRecent)
                      }
                    />
                    <Row
                      label="Cuota de minutos del equipo"
                      value={percent(perf.minutesShareRecent, 1)}
                    />
                    <Row label="Titularidades" value={percent(perf.startedRate)} />
                    <Row label="Partidos sin jugar" value={percent(perf.dnpRate)} />
                    <Row label="Puntos fantasy por minuto" value={num(perf.fpPerMin, 2)} />
                    {/* Con uno o dos partidos, el suelo es el techo y la dispersión es
                        0: no es un jugador fiable, es que no hay muestra. */}
                    <Row
                      label="Suelo / techo"
                      value={
                        (perf.gamesPlayed ?? 0) >= MIN_GAMES_FOR_SPREAD
                          ? `${num(perf.fpFloor)} — ${num(perf.fpCeiling)}`
                          : "— (pocos partidos)"
                      }
                    />
                    <Row
                      label="Desviación típica"
                      value={(perf.gamesPlayed ?? 0) >= MIN_GAMES_FOR_SPREAD ? `${num(perf.fpStd)} pts` : "—"}
                    />
                  </dl>
                </div>
                )}
              </div>
            </div>
          </details>
        </section>
      ) : null}

      <section className="section shell">
        {/* La trazabilidad del cruce es una nota al pie, no una etiqueta de
            depuración junto al nombre del jugador. */}
        <p className="provenance">
          Identificado con el censo oficial de la Euroliga
          {player.match.method
            ? ` (${(METHOD_LABEL[player.match.method] ?? player.match.method).toLowerCase()})`
            : ""}
          {player.personCode ? ` · ficha oficial ${player.personCode}` : ""}.{" "}
          <Link href="/metodologia">Cómo se cruzan los nombres</Link>
        </p>
      </section>
    </>
  );
}

/** De dónde sale la cifra de la proyección, paso a paso: minutos por ritmo,
 *  ajustado por rival y campo. Con parte de lesiones, por lo que juegan los que
 *  están como él.
 *  La tarjeta de medias del propio Fantasy que había aquí repetía los mismos
 *  números de caja que ya están en los globos. */
function ProjectionBreakdown({ player }: { player: Player }) {
  const next = player.schedule.next ?? null;
  const outlook = player.outlook ?? null;
  if (player.isCoach) {
    return (
      <div className="card">
        <div className="card-head">
          <div>
            <h2 className="card-title">Cómo sale su proyección</h2>
            <p className="card-note" style={{ margin: "4px 0 0" }}>
              El entrenador solo puntúa por el marcador: +10/+20/+25 al ganar por 1-10, 11-20 o
              más, −5/−10/−20 al perder. Se proyecta con el margen esperado del partido.
            </p>
          </div>
        </div>
        <dl className="fact-list">
          <Row label="Próximo partido" value={next ? fixtureName(next) : "—"} />
          <Row label="Probabilidad de ganar" value={next ? percent(next.winProb) : "—"} />
          <Row label="Margen esperado" value={next ? `${signed(next.expectedMargin)} pts` : "—"} />
          <Row label="Puntos esperados" value={num(player.projectedFp)} />
        </dl>
      </div>
    );
  }
  const ifPlays = player.projectedIfPlays ?? null;
  const minutes = player.expectedMinutes ?? null;
  const opp = player.matchup?.opponentFactor ?? null;
  const home = player.matchup?.homeFactor ?? null;
  // La calibración encoge la cifra hacia la media (ver metodología): va como
  // un paso más, no escondida dentro de los puntos por minuto.
  const calibration = player.matchup?.calibration ?? null;
  const rate =
    ifPlays !== null && minutes && opp && home
      ? ifPlays / (minutes * opp * home * (calibration ?? 1))
      : null;
  const factor = (value: number | null) =>
    value === null ? "—" : Math.round((value - 1) * 100) === 0 ? "neutro" : `${signed((value - 1) * 100, 0)} %`;
  // Rival y campo se enseñan porque entran en la cifra, pero hay que decir lo
  // que pesan: esta temporada, quitarlos apenas cambia el acierto.
  const current = meta.modelBacktest?.current;
  const smallAdjustments =
    current?.ablation?.plain !== undefined && current.v2
      ? `El rival y el campo son ajustes pequeños: en lo que va de temporada el error medio es ${num(current.v2.mae, 2)} con ellos y ${num(current.ablation.plain, 2)} sin ellos.`
      : null;
  const conditional = Boolean(outlook?.bandIfPlays);
  return (
    <div className="card">
      <div className="card-head">
        <div>
          <h2 className="card-title">Cómo sale su proyección</h2>
          <p className="card-note" style={{ margin: "4px 0 0" }}>
            Minutos esperados por puntos por minuto, ajustado por el rival y el campo. Solo baja
            {player.playForm?.waiting
              ? "porque no ha debutado: de quien lleva tres o más partidos así juega uno de cada veinte."
              : "si está en el parte de lesiones."}{" "}
            <Link href="/metodologia#proyeccion">Detalles</Link>
          </p>
          {smallAdjustments ? (
            <p className="card-note" style={{ margin: "4px 0 0" }}>{smallAdjustments}</p>
          ) : null}
        </div>
      </div>
      <dl className="fact-list">
        <Row label="Minutos esperados" value={minutes === null ? "—" : `${num(minutes)} min`} />
        <Row label="Puntos por minuto" value={num(rate, 2)} />
        <Row label={`Rival${next ? ` (${fixtureName(next)})` : ""}`} value={factor(opp)} />
        <Row label={next ? (next.home ? "En casa" : "Fuera") : "Campo"} value={factor(home)} />
        {calibration !== null ? (
          <Row label="Calibración (regresión a la media)" value={factor(calibration)} />
        ) : null}
        {player.availability?.level || player.playForm?.waiting ? (
          <>
            <Row label="Si juega" value={ifPlays === null ? "—" : `${num(ifPlays)} pts`} />
            <Row label={player.playForm?.waiting ? "Que juegue" : "Que juegue, según el parte"} value={percent(player.playProb ?? null)} />
          </>
        ) : null}
        <Row label="Proyección" value={`${num(player.projectedFp)} pts`} />
        {outlook ? (
          <Row
            label={
              conditional
                ? "Si juega, la mitad de las veces"
                : "La mitad de las veces"
            }
            value={`${num(outlook.floor)}–${num(outlook.ceiling)}`}
          />
        ) : null}
        {typeof outlook?.p90 === "number" ? (
          <Row label="Techo (1 de cada 10)" value={`${num(outlook.p90)} pts`} />
        ) : null}
        <Row label="Último partido" value={`${num(player.perf.lastFp)} pts`} />
      </dl>
    </div>
  );
}

function usable(value: number | null | undefined): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

function Orb({ player, spec }: { player: Player; spec: OrbSpec }) {
  if (!usable(spec.value)) return null;

  const ratio = spec.polarity ? null : percentileOf(player, spec.key);
  const pct = ratio === null ? null : Math.round(ratio * 100);
  const group = (POSITION_PLURAL[player.position ?? ""] ?? "jugadores").toLowerCase();
  const title = spec.polarity
    ? `${signed(spec.value)} de diferencial medio con él en pista`
    : pct === null
      ? `${num(spec.value)} ${spec.label.toLowerCase()} por partido`
      : `${num(spec.value)} ${spec.label.toLowerCase()} por partido · mejor que el ${pct} % de los ${group}`;

  return (
    <div className={`orb${spec.polarity ? " is-polarity" : ""}`} title={title}>
      <svg className="orb-ring" viewBox="0 0 120 120" aria-hidden>
        <circle className="orb-ring-bg" cx="60" cy="60" r="54" />
        {pct !== null ? (
          <circle
            className="orb-ring-fg"
            cx="60"
            cy="60"
            r="54"
            style={{ "--dash": pct } as CSSProperties}
          />
        ) : null}
      </svg>
      <div className="orb-body">
        <span className="orb-value num">
          {spec.polarity ? signed(spec.value) : num(spec.value)}
          {spec.unit ? <em>{spec.unit}</em> : null}
        </span>
        <span className="orb-label">
          <span aria-hidden>{spec.short}</span>
          <span className="sr-only">{spec.label}</span>
        </span>
      </div>
      {pct !== null ? <span className="orb-pct num">p{pct}</span> : null}
    </div>
  );
}

function BandItem({
  label,
  value,
  unit,
  note,
}: {
  label: string;
  value: string;
  unit?: string;
  note?: string | null;
}) {
  return (
    <div>
      <dt>{label}</dt>
      <dd className="num">
        {value}
        {unit ? <em>{unit}</em> : null}
      </dd>
      {note ? <dd className="num dl-note">{note}</dd> : null}
    </div>
  );
}

/** "mejor que el 84 %" dicho en dos caracteres. Null cuando el grupo de
 *  comparación es demasiado pequeño para que el percentil signifique algo. */
function pctNote(player: Player, key: PercentileKey): string | null {
  const ratio = percentileOf(player, key);
  return ratio === null ? null : `p${Math.round(ratio * 100)}`;
}

/** El censo da "APELLIDO, NOMBRE": el nombre de pila va encima y pequeño, y el
 *  apellido es el que ocupa la pantalla. Los que no cruzan con el censo solo
 *  traen el nombre del mercado, ya abreviado ("M. Jaiteh"), y ahí la inicial
 *  hace de nombre de pila. */
function splitName(player: Player): { given: string; surname: string } {
  const raw = player.name ?? player.marketName;
  if (raw && raw.includes(",")) {
    const [surnameRaw, givenRaw] = raw.split(",");
    const given = givenRaw?.trim() ? prettyName(givenRaw.trim()) : "";
    return { given, surname: prettyName(surnameRaw?.trim() ?? "") };
  }
  const pretty = displayName(player);
  const parts = pretty.split(" ");
  if (parts.length < 2) return { given: "", surname: pretty };
  return { given: parts[0] ?? "", surname: parts.slice(1).join(" ") };
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="muted">{label}</dt>
      <dd className="num">{value}</dd>
    </div>
  );
}

function age(birthDate: string): number {
  const born = new Date(birthDate);
  const now = new Date();
  let years = now.getFullYear() - born.getFullYear();
  const monthDelta = now.getMonth() - born.getMonth();
  if (monthDelta < 0 || (monthDelta === 0 && now.getDate() < born.getDate())) years -= 1;
  return years;
}

/** Variación desde la primera captura de la temporada, al precio que se paga
 *  (el pendiente, si el juego aún no ha revalorizado). */
function priceSinceOpen(player: Player): string {
  if (player.price === null || player.priceOpen === null) return "sin variación";
  const change = Math.round((player.price - player.priceOpen) * 10) / 10;
  return change ? `${signed(change)} cr desde el inicio` : "sin variación";
}

/** En la ficha del entrenador, donde iría su serie de partidos: el equipo del
 *  que dependen sus puntos. El entrenador no tiene boxscore propio. */
function CoachTeamCard({ team }: { team: ReturnType<typeof getTeam> }) {
  const box = team?.box ?? null;
  return (
    <div className="card">
      <div className="card-head">
        <div>
          <h2 className="card-title">Su equipo</h2>
          <p className="card-note" style={{ margin: "4px 0 0" }}>
            El entrenador puntúa por el resultado: lo que importa es cómo llega el equipo.
          </p>
        </div>
      </div>
      {box ? (
        <dl className="fact-list">
          <Row label="Balance" value={`${num(box.wins, 0)}-${num(box.losses, 0)}`} />
          <Row label="Diferencial por 100 posesiones" value={signed(box.netRating ?? null)} />
          <Row label="Puntos a favor / en contra" value={`${num(box.ppg)} / ${num(box.papg)}`} />
        </dl>
      ) : (
        <p className="muted" style={{ margin: 0 }}>Sin partidos de su equipo todavía.</p>
      )}
      {team ? (
        <p className="card-note" style={{ margin: "12px 0 0" }}>
          <Link href={`/equipos/${team.code}`}>Ver {team.short ?? team.name}</Link>
        </p>
      ) : null}
    </div>
  );
}
