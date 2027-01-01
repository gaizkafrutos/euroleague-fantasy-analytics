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
import Bubbles, { type Bubble } from "@/components/player/Bubbles";
import Rival from "@/components/player/Rival";
import AddToSquad from "@/components/team/AddToSquad";
import Fixtures from "@/components/team/Fixtures";
import { Match, gameOf } from "@/components/team/RoundMatches";
import { clubColor } from "@/lib/club-colors";
import { seasonLabel } from "@/lib/advanced";
import { getDetail, getPlayer, getTeam, meta, players, teams } from "@/lib/data";
import { surnameOf } from "@/lib/ficha";
import { POSITION_PLURAL, credits, displayName, num, percent, positionLabel, prettyName, signed } from "@/lib/format";
import { percentileOf, type PercentileKey } from "@/lib/percentiles";
import { absenceNote, fixtureName, playRisk } from "@/lib/projection";
import { METHOD_LABEL } from "@/lib/matching";
import { coachVerdict, verdictFor } from "@/lib/verdict";
import { photo } from "@/lib/photos";
import { posterWidth } from "@/lib/poster";
import { rankOf } from "@/lib/team-profile";
import type { Player, Position, Team } from "@/lib/types";
import { pageMeta } from "@/lib/page-meta";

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

/** Partidos a partir de los cuales suelo, techo y dispersión dicen algo. */
const MIN_GAMES_FOR_SPREAD = 3;

/** Las medias que explican por qué puntúa. El más/menos no lleva aro: depende de
 *  con quién juega, y un puesto ahí no dice si el jugador es bueno. */
const AVERAGES: Array<[PercentileKey, string, string]> = [
  ["ptsAvg", "Puntos", "puntos"],
  ["rebAvg", "Rebotes", "rebotes"],
  ["astAvg", "Asist.", "asistencias"],
  ["minutesAvg", "Minutos", "minutos"],
  ["pirAvg", "Valor.", "de valoración"],
];

function playerBubbles(player: Player): Bubble[] {
  const group = (POSITION_PLURAL[player.position ?? ""] ?? "jugadores").toLowerCase();
  const list = AVERAGES.flatMap(([key, label, unit]): Bubble[] => {
    const value = player.perf[key as "ptsAvg"];
    if (typeof value !== "number") return [];
    const fill = percentileOf(player, key);
    const better = fill === null ? "" : `: más que ${Math.round(fill * 100)} de cada 100 ${group}`;
    return [{ key, label, shown: num(value), fill, say: `${num(value)} ${unit} por partido${better}` }];
  });
  const swing = player.perf.plusMinusAvg;
  if (typeof swing === "number") {
    const say = `Con él en pista, su equipo saca ${num(Math.abs(swing))} puntos ${swing < 0 ? "menos" : "más"} que el rival por partido`;
    list.push({ key: "swing", label: "+/−", shown: signed(swing), fill: null, say });
  }
  return list;
}

/** El entrenador puntúa por el resultado: sus burbujas son las de su equipo. */
function coachBubbles(player: Player, team: Team | undefined): Bubble[] {
  const box = team?.box;
  const next = player.schedule.next;
  const nets = teams.flatMap((one) => (typeof one.box?.netRating === "number" ? [one.box.netRating] : []));
  const list: Bubble[] = [];
  if (box && typeof box.wins === "number" && typeof box.losses === "number" && box.wins + box.losses > 0) {
    const rate = box.wins / (box.wins + box.losses);
    list.push({ key: "wins", label: "Balance", shown: `${box.wins}-${box.losses}`, fill: rate, say: `Ha ganado ${box.wins} de ${box.wins + box.losses} partidos` });
  }
  if (typeof box?.netRating === "number") {
    const rank = rankOf(box.netRating, nets);
    list.push({
      key: "net",
      label: "Dif.",
      shown: signed(box.netRating),
      fill: (nets.length - rank + 1) / nets.length,
      say: `${signed(box.netRating)} puntos cada 100 posesiones: es el ${rank}.º de ${nets.length}`,
    });
  }
  if (next) {
    const rival = getTeam(next.opponent)?.short ?? next.opponent;
    list.push(
      { key: "win", label: "Ganar", shown: percent(next.winProb), fill: next.winProb, say: `${percent(next.winProb)} de opciones de ganar a ${rival}` },
      { key: "margin", label: "Margen", shown: signed(next.expectedMargin), fill: null, say: `Se espera que ${next.expectedMargin < 0 ? "pierda" : "gane"} por ${num(Math.abs(next.expectedMargin))}` },
    );
  }
  return list;
}

export default async function PlayerPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const player = getPlayer(Number(id));
  if (!player) notFound();

  const detail = await getDetail(player.id);
  const team = getTeam(player.club);
  const verdict = player.isCoach ? coachVerdict(player, team) : verdictFor(player);
  const perf = player.perf;
  const { given, surname } = splitName(player);
  const { bg, ink } = clubColor(player.club);
  const poster = photo(player.thumb, "carteles");
  const games = perf.gamesPlayed ?? 0;
  // Un cero de baja sí es una predicción (no va a jugar); sin datos, no.
  const hasProjection =
    typeof player.projectedFp === "number" && (player.projectedFp > 0 || player.availability?.level === "out" || player.isCoach);
  const risk = playRisk(player);
  const absence = absenceNote(player);
  const next = player.schedule.next ?? null;
  const rival = next ? getTeam(next.opponent) : undefined;
  const bubbles = player.isCoach ? coachBubbles(player, team) : playerBubbles(player);
  const group = (POSITION_PLURAL[player.position ?? ""] ?? "jugadores").toLowerCase();
  const hint = player.isCoach
    ? "Toca una burbuja para leerla."
    : bubbles.some((bubble) => bubble.fill !== null)
      ? `El aro se llena según a cuántos ${group} supera.`
      : null;
  const facts = [
    player.isCoach ? "Entrenador" : positionLabel(player.position),
    player.dorsal ? `n.º ${player.dorsal}` : null,
    player.height ? `${player.height} cm` : null,
    player.birthDate ? `${age(player.birthDate)} años` : null,
  ].filter(Boolean);

  // Lo que va plegado al final: el perfil de juego del jugador.
  const profileParts = [
    detail.mix ? "de dónde salen sus puntos" : null,
    detail.court ? "minutos en pista" : null,
    detail.shots && meta.league ? "mapa de tiro" : null,
    detail.official ? "eficiencia" : null,
    player.isCoach ? null : "rol",
  ].filter((part): part is string => Boolean(part));

  return (
    <>
      <section className="ficha is-pista" style={{ "--ancho": posterWidth(surname).toFixed(2) } as CSSProperties}>
        <style>{`:root{--pista:${bg};--pista-tinta:${ink}}`}</style>
        <div className="ficha-top">
          <Link href="/mercado" data-mueve="atras">
            <span aria-hidden>←</span> Mercado
          </Link>
          <p>
            {team ? <Link className="ficha-club" href={`/equipos/${team.code}`}>{team.short ?? team.name}</Link> : "Sin equipo"}
            <span>{facts.join(" · ")}</span>
          </p>
        </div>
        <h1>
          {given ? <small>{given} </small> : null}
          {surname}
        </h1>
        <Bubbles items={bubbles} hint={hint}>
          <figure className="ficha-portrait">
            {/* La misma foto del Mercado: recortada, nuestra y ya en la caché. */}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={poster ?? player.clubCrestThumb ?? ""}
              alt=""
              width={480}
              height={poster ? 696 : 480}
              className={poster ? undefined : "is-crest"}
              fetchPriority="high"
            />
          </figure>
        </Bubbles>
      </section>

      <section className="ficha-call shell">
        <dl>
          <Figure
            value={hasProjection ? num(player.projectedFp) : "—"}
            label={risk === null || !hasProjection ? "puntos" : risk === 0 ? "puntos: no juega" : `puntos, ${percent(risk)} de jugar`}
          />
          <Figure value={num(player.price)} label="créditos" />
          {player.isCoach ? (
            <Figure value={next ? percent(next.winProb) : "—"} label="de ganar" />
          ) : risk !== null ? (
            <Figure value={num(player.projectedIfPlays)} label="si juega" />
          ) : (
            <Figure value={hasProjection ? signed(player.valueOverPrice) : "—"} label="frente a lo normal" />
          )}
        </dl>
        <AddToSquad id={player.id} isCoach={player.isCoach} name={displayName(player)} />
        {typeof player.priceGame === "number" ? (
          <p className="ficha-small">Precio al cerrar la jornada. Ahora mismo en el juego: {credits(player.priceGame)}.</p>
        ) : null}
      </section>

      <div className="ficha-talk shell">
      <section className="ficha-part is-verdict">
        <h2>{verdict.headline}</h2>
        <ul className="ficha-why">
          {absence ? <li>{absence}{player.playForm?.waiting ? "" : ". La proyección es para si juega"}</li> : null}
          {verdict.reasons.map((reason) => (
            <li key={reason}>{reason}</li>
          ))}
          {games >= MIN_GAMES_FOR_SPREAD && perf.fpFloor !== null && perf.fpCeiling !== null ? (
            <li>
              Suele hacer entre {num(perf.fpFloor, 0)} y {num(perf.fpCeiling, 0)} puntos
            </li>
          ) : null}
        </ul>
      </section>

      <Rival player={player} />
      </div>

      {next && player.club ? (
        <section className="ficha-match">
          <div className="shell">
            <h2>Próximo partido</h2>
            {player.isCoach || !player.position ? null : (
              <p>{rivalNote(rival, player.position)}</p>
            )}
          </div>
          <ol className="matches is-one">
            <Match game={gameOf(player.club, next)} />
          </ol>
        </section>
      ) : null}
      <Fixtures fixtures={detail.fixtures.filter((fixture) => fixture.round !== next?.round)} position={player.isCoach ? null : player.position} />

      {player.price ? (
        <section className="ficha-part shell">
          <h2>¿Sube o baja de precio?</h2>
          <div className="ficha-duo">
            {player.outlook && typeof player.projectedFp === "number" ? (
              <PriceOutlook
                outlook={player.outlook}
                projection={player.projectedFp}
                price={player.price}
                out={player.availability?.level === "out"}
              />
            ) : null}
            <PriceHistory points={detail.priceHistory} />
          </div>
          <p className="ficha-small">
            La previsión es orientativa: con los puntos ya sabidos explica el{" "}
            {percent(meta.priceModel?.r2 ?? null)} de cada cambio, y los puntos nadie los sabe antes.
          </p>
        </section>
      ) : null}

      {detail.recent.length ? (
        <section className="ficha-part shell">
          <h2>Partido a partido</h2>
          <GameLogBars games={detail.recent} average={perf.fpAvg} floor={perf.fpFloor} />
          <details className="profile-fold is-table">
            <summary>
              <span>Rival, minutos, puntos, rebotes y asistencias</span>
            </summary>
            <GameLogTable games={detail.recent} />
          </details>
        </section>
      ) : null}

      <div className="shell ficha-folds">
        <details className="profile-fold">
          <summary>
            <h2 className="profile-fold-title">Cómo sale su proyección</h2>
          </summary>
          <div className="profile-fold-body">
            <ProjectionBreakdown player={player} />
          </div>
        </details>
        {profileParts.length ? (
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
        ) : null}
        <p className="provenance">
          Identificado con el censo oficial de la Euroliga
          {player.match.method
            ? ` (${(METHOD_LABEL[player.match.method] ?? player.match.method).toLowerCase()})`
            : ""}
          {player.personCode ? ` · ficha oficial ${player.personCode}` : ""}.{" "}
          <Link href="/metodologia">Cómo se cruzan los nombres</Link>
        </p>
      </div>
    </>
  );
}

/** Lo que suelen sacar los de su puesto contra ese rival. */
function rivalNote(rival: Team | undefined, position: Position): string | null {
  const index = rival?.allowed?.index?.[position];
  if (!rival || typeof index !== "number") return null;
  const change = Math.round((index - 1) * 100);
  const group = POSITION_PLURAL[position].toLowerCase();
  if (!change) return `Contra ${rival.short}, los ${group} sacan lo normal.`;
  return `Contra ${rival.short}, los ${group} sacan un ${Math.abs(change)} % ${change > 0 ? "más" : "menos"} de lo normal.`;
}

function Figure({ value, label }: { value: string; label: string }) {
  return (
    <div>
      <dt>{label}</dt>
      <dd>{value}</dd>
    </div>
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

