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
import Breakdown from "@/components/player/Breakdown";
import Rival from "@/components/player/Rival";
import AddToSquad from "@/components/team/AddToSquad";
import Fixtures, { gift } from "@/components/team/Fixtures";
import { Match, gameOf } from "@/components/team/RoundMatches";
import Arrow from "@/components/ui/Arrow";
import { clubColor } from "@/lib/club-colors";
import { seasonLabel } from "@/lib/advanced";
import { getDetail, getPlayer, getTeam, meta, players, teams } from "@/lib/data";
import { surnameOf } from "@/lib/ficha";
import { POSITION_PLURAL, credits, displayName, num, percent, positionLabel, prettyName, signed } from "@/lib/format";
import { percentileOf, type PercentileKey } from "@/lib/percentiles";
import { absenceNote, fixtureName, playRisk } from "@/lib/projection";
import { METHOD_LABEL } from "@/lib/matching";
import { coachVerdict, verdictFor, type Fact } from "@/lib/verdict";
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
  const verdict = player.isCoach ? coachVerdict(player) : verdictFor(player);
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

  const reasons: Fact[] = [...verdict.facts];
  if (games >= MIN_GAMES_FOR_SPREAD && perf.fpFloor !== null && perf.fpCeiling !== null) {
    reasons.push({ value: `${num(perf.fpFloor, 0)}–${num(perf.fpCeiling, 0)}`, label: "puntos suele hacer", up: null });
  }
  // Lo que suelen sacar los de su puesto contra ese rival.
  const index = player.isCoach || !player.position ? null : rival?.allowed?.index?.[player.position];
  const edge =
    typeof index === "number" && player.position
      ? { text: gift(rival, player.position), up: Math.round((index - 1) * 100) ? index > 1 : null }
      : null;

  // Lo que va plegado al final: el perfil de juego del jugador.
  const profileParts = [
    detail.mix ? "de dónde salen sus puntos" : null,
    detail.court ? "minutos en pista" : null,
    detail.shots && meta.league ? "mapa de tiro" : null,
    detail.official ? "eficiencia" : null,
    games ? "rol" : null,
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
        {absence || player.availability ? (
          <p>{player.availability?.label ?? absence}</p>
        ) : null}
        {reasons.length ? (
          <dl className="cifras ficha-facts">
            {reasons.map((fact) => (
              <div key={fact.label}>
                <dt>{fact.label}</dt>
                <dd>
                  {fact.up === null ? null : <Arrow up={fact.up} />} {fact.value}
                </dd>
              </div>
            ))}
          </dl>
        ) : null}
      </section>

      <Rival player={player} />
      </div>

      {next && player.club ? (
        <section className="ficha-match">
          <div className="shell">
            <h2>Próximo partido</h2>
            {edge ? (
              <p className="ficha-edge">
                {edge.up === null ? null : <Arrow up={edge.up} />} {edge.text}
              </p>
            ) : null}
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
          <p className="ficha-small">Orientativo: depende de los puntos que haga.</p>
        </section>
      ) : null}

      {detail.recent.length ? (
        <section className="ficha-part shell">
          <h2>Partido a partido</h2>
          <GameLogBars games={detail.recent} average={perf.fpAvg} floor={perf.fpFloor} />
          <details className="profile-fold is-table">
            <summary>
              <span>Ver en tabla</span>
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
            <Breakdown player={player} />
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
                            Por partido · {seasonLabel(detail.mix.season)},{" "}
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
                        Cada fallo resta un punto.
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
                          Frente a los de su puesto, de 0 a 100.
                        </p>
                      </div>
                    </div>
                    <PercentileStrip official={detail.official} />
                  </div>
                ) : null}

                {games === 0 ? null : (
                <div className="card">
                  <div className="card-head">
                    <h2 className="card-title">Rol y recorrido</h2>
                  </div>
                  <dl className="cifras">
                    <div>
                      <dt>minutos, últimos 5</dt>
                      <dd>{num(perf.minutesRecent)}</dd>
                    </div>
                    <div>
                      <dt>puntos por minuto</dt>
                      <dd>{num(perf.fpPerMin, 2)}</dd>
                    </div>
                  </dl>
                  <dl className="parts">
                    <Part label="Minutos del equipo" value={perf.minutesShareRecent} />
                    <Part label="De titular" value={perf.startedRate} />
                    <Part label="Sin jugar" value={perf.dnpRate} />
                  </dl>
                </div>
                )}
              </div>
            </div>
          </details>
        ) : null}
        <p className="provenance">
          {player.personCode ? `Ficha oficial ${player.personCode}` : "Sin ficha oficial"}
          {player.match.method ? ` · ${(METHOD_LABEL[player.match.method] ?? player.match.method).toLowerCase()}` : ""} ·{" "}
          <Link href="/metodologia">Cómo se cruzan los nombres</Link>
        </p>
      </div>
    </>
  );
}

function Figure({ value, label }: { value: string; label: string }) {
  return (
    <div>
      <dt>{label}</dt>
      <dd>{value}</dd>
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

/** Una parte del total, en barra. */
function Part({ label, value }: { label: string; value: number | null | undefined }) {
  if (typeof value !== "number") return null;
  return (
    <div style={{ "--v": value } as CSSProperties}>
      <dt>{label}</dt>
      <dd>{percent(value)}</dd>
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

