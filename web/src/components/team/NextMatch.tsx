/** El próximo partido de un club, y solo ese: probabilidad de ganar, margen
 *  esperado y su entrenador. Es lo que hace falta para elegir entrenador, que
 *  puntúa únicamente por el resultado. */
import Image from "next/image";
import Link from "next/link";

import AddToSquad from "@/components/team/AddToSquad";
import { getTeam } from "@/lib/data";
import { credits, displayName, num, percent, signed } from "@/lib/format";
import type { ClubMatch } from "@/lib/matchday";
import { turnLabel } from "@/lib/projection";
import type { Team } from "@/lib/types";

const WHEN = new Intl.DateTimeFormat("es-ES", {
  weekday: "long",
  day: "numeric",
  month: "long",
  hour: "2-digit",
  minute: "2-digit",
  timeZone: "Europe/Madrid",
});

export default function NextMatch({ team, match }: { team: Team; match: ClubMatch }) {
  const { next, coach } = match;
  const rival = getTeam(next.opponent);
  const rivalName = rival?.short ?? next.opponent;
  const win = Math.round(next.winProb * 100);
  const turn = turnLabel(next, true);

  return (
    <section className="nm" aria-labelledby="proximo-partido">
      <h2 id="proximo-partido">
        {next.round ? `Jornada ${next.round}` : "Próximo partido"} · {next.home ? "en casa" : "fuera"}
      </h2>
      <p className="nm-when">
        <time dateTime={next.date}>{WHEN.format(new Date(next.date))}</time>
        {turn && !next.ahead ? ` · ${turn}` : ""}
      </p>

      <div className="nm-sides">
        <span className="nm-side">
          {team.crest ? <Image src={team.crest} alt="" width={36} height={36} /> : null}
          <b className="num">{percent(win / 100)}</b>
          <span>gana {team.short ?? team.name}</span>
        </span>
        <Link href={`/equipos/${next.opponent}`} className="nm-side is-rival">
          {rival?.crest ? <Image src={rival.crest} alt="" width={36} height={36} /> : null}
          <b className="num">{percent(1 - win / 100)}</b>
          <span>gana {rivalName}</span>
        </Link>
      </div>
      <div className="nm-bar" aria-hidden>
        <i style={{ width: `${win}%` }} />
      </div>
      <p className="nm-margin">
        {Math.abs(next.expectedMargin) < 0.5
          ? "Partido igualado: el margen esperado es de menos de un punto."
          : `Margen esperado: ${signed(next.expectedMargin)} puntos.`}
      </p>

      {coach ? (
        <div className="nm-coach">
          <Link href={`/jugador/${coach.id}`}>
            <span className="nm-coach-name">{displayName(coach)}</span>
            <span className="nm-coach-meta num">
              Entrenador · {credits(coach.price)} · <b>{num(coach.projectedFp)} pts</b> esperados
            </span>
          </Link>
          <AddToSquad id={coach.id} isCoach name={displayName(coach)} />
        </div>
      ) : null}
    </section>
  );
}
