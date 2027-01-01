/** Equipos: la clasificación.
 *
 *  Antes era una tabla de ratings con el calendario escrito como "vs OLY · @ MAD".
 *  Ahora es una clasificación que se lee como tal —balance, diferencial,
 *  ataque, defensa, ritmo y a quién le toca— y cada fila abre la ficha del club.
 *
 *  Hasta que se juegue la jornada 1, el orden sale del diferencial de eficiencia
 *  de la temporada anterior. Un club sin histórico va al final y lo dice, en vez
 *  de pintar un cero que parecería un equipo malísimo.
 */
import Link from "next/link";

import FixtureMatrix from "@/components/advanced/FixtureMatrix";
import RoundMatches from "@/components/team/RoundMatches";
import { getTeam, meta, teams } from "@/lib/data";
import { clubMatch } from "@/lib/matchday";
import { num, percent, signed } from "@/lib/format";
import type { Team } from "@/lib/types";
import { pageMeta } from "@/lib/page-meta";

export const metadata = pageMeta(
  "Equipos",
  "Quién gana cada partido de la próxima jornada de la Euroliga, la clasificación de los 20 clubes y el calendario para fichar.",
);

export default function TeamsPage() {
  const ranked = [...teams].sort(byNetRating);
  const withHistory = teams.filter((team) => team.box).length;
  // Escala de la barra del diferencial: el mayor en valor absoluto llena media barra.
  const maxNet = Math.max(1, ...teams.map((team) => Math.abs(team.box?.netRating ?? 0)));
  const isBaseline = meta.performanceSource.isBaseline;

  return (
    <>
    <section className="eq-round">
      <div className="shell">
        <h1>¿Quién gana la jornada {meta.currentRound}?</h1>
        <p>Tu entrenador puntúa solo por el resultado. La grieta marca quién tiene más opciones.</p>
      </div>
      <RoundMatches />
    </section>
    <section className="section shell">
      <header className="eq-head">
        <h2>Clasificación</h2>
        <p className="lede">
          {isBaseline
            ? "Ordenados por diferencial de eficiencia de la 2025-26, hasta que se juegue la jornada 1. Debajo de cada uno, su próximo rival y lo que tiene de ganar."
            : "Por diferencia de puntos cada 100 posesiones, que dice mejor que las victorias quién es bueno."}
        </p>
      </header>

      <div className="eq-standings">
        {/* La cabecera es solo visual. Cada fila es un enlace a la ficha del
            club; convertirla en tabla ARIA haría que dejara de anunciarse como
            enlace, que es lo único que hace. */}
        <div className="eq-row eq-thead" aria-hidden>
          <span className="num">#</span>
          <span>Equipo</span>
          <span className="num">Balance</span>
          <span className="num">Dif.</span>
          <span className="num eq-wide">Ataque</span>
          <span className="num eq-wide">Defensa</span>
          <span className="num eq-wide">Ritmo</span>
          <span className="num eq-wide">Próximo</span>
        </div>

        <ol className="eq-list">
          {ranked.map((team, index) => {
            const box = team.box;
            const match = clubMatch(team.code);
            const next = match?.next ?? team.fixtures[0];
            const rival = next ? getTeam(next.opponent) : undefined;
            const win = match ? percent(match.next.winProb) : null;
            return (
              <li key={team.code}>
                <Link href={`/equipos/${team.code}`} className="eq-row">
                  <span className="eq-pos num">{index + 1}</span>
                  <span className="eq-club-cell">
                    <Crest team={team} size={34} />
                    <span className="eq-club-text">
                      <span className="eq-name">{team.short ?? team.name ?? team.code}</span>
                      {/* En móvil no hay columna "Próximo": el rival baja bajo el nombre. */}
                      {next ? (
                        <span className="eq-next-inline">
                          {next.home ? "vs" : "@"} {rival?.short ?? next.opponent}
                          {win ? <b className="num">{win} gana</b> : null}
                        </span>
                      ) : null}
                    </span>
                  </span>

                  {box ? (
                    <>
                      <span className="num">
                        {num(box.wins, 0)}-{num(box.losses, 0)}
                      </span>
                      <span className={`num eq-net ${toneOf(box.netRating)}`}>
                        <NetBar value={box.netRating} max={maxNet} />
                        {signed(box.netRating)}
                      </span>
                      <span className="num eq-wide">{num(box.offRating)}</span>
                      <span className="num eq-wide">{num(box.defRating)}</span>
                      <span className="num eq-wide">{num(box.pace)}</span>
                    </>
                  ) : (
                    <>
                      <span className="num eq-nodata">—</span>
                      <span className="num eq-nodata">sin histórico</span>
                      <span className="num eq-wide eq-nodata">—</span>
                      <span className="num eq-wide eq-nodata">—</span>
                      <span className="num eq-wide eq-nodata">—</span>
                    </>
                  )}

                  <span className="eq-wide">
                    {next ? (
                      <span className="eq-next">
                        {rival ? <Crest team={rival} size={24} /> : null}
                        <b>{rival?.short ?? next.opponent}</b>
                        <i>{next.home ? "casa" : "fuera"}</i>
                        {win ? <strong className="num" title="Probabilidad de ganar">{win}</strong> : null}
                      </span>
                    ) : null}
                  </span>
                </Link>
              </li>
            );
          })}
        </ol>
      </div>

      <p className="card-note only-wide" style={{ marginTop: 14, maxWidth: "78ch" }}>
        Ataque y defensa son puntos por 100 posesiones; el ritmo, posesiones por partido.
        Reconstruidos desde los boxscores oficiales de {withHistory} clubes.{" "}
        <Link href="/metodologia">Cómo se calcula</Link>.
      </p>

      <section className="eq-calendar" id="calendario">
        <div className="eq-section-head">
          <h2>Calendario fantasy</h2>
          <p>
            Las próximas cinco jornadas de cada club, pintadas por lo que concede cada rival. Arriba,
            los calendarios más amables para fichar a sus jugadores.
          </p>
        </div>
        {/* Solo lo que usa: los clubes enteros pesaban cinco veces más. */}
        <FixtureMatrix teams={teams.map(({ code, short, name, upcoming, allowed }) => ({ code, short, name, upcoming, allowed }))} league={meta.league?.allowed ?? null} />
      </section>
    </section>
    </>
  );
}

/** Barra divergente del diferencial: desde el cero, a la derecha si es
 *  positivo y a la izquierda si es negativo. Solo en escritorio. */
function NetBar({ value, max }: { value: number | null | undefined; max: number }) {
  if (typeof value !== "number") return null;
  const half = Math.min(Math.abs(value) / max, 1) * 50;
  return (
    <span className="eq-netbar eq-wide" aria-hidden>
      <i style={value >= 0 ? { left: "50%", width: `${half}%` } : { right: "50%", width: `${half}%` }} />
    </span>
  );
}

/** La copia propia del escudo (72 px), sobre blanco: los oscuros no se veían. */
function Crest({ team, size }: { team: Team; size: number }) {
  // eslint-disable-next-line @next/next/no-img-element
  return <img className="eq-crest" src={`/escudos/${team.code}.webp`} alt="" width={size} height={size} loading="lazy" />;
}

/** Con histórico primero, por diferencial; sin histórico, al final. */
function byNetRating(a: Team, b: Team): number {
  const an = a.box?.netRating;
  const bn = b.box?.netRating;
  if (typeof an !== "number" && typeof bn !== "number") return 0;
  if (typeof an !== "number") return 1;
  if (typeof bn !== "number") return -1;
  return bn - an;
}

function toneOf(value: number | null | undefined): string {
  if (typeof value !== "number") return "";
  return value >= 0 ? "is-pos" : "is-neg";
}
