/** El próximo partido, a pantalla partida: cada club con su color y su escudo, y
 *  la grieta corrida hacia el que tiene menos opciones. */
import Link from "next/link";
import Image from "next/image";
import type { CSSProperties } from "react";

import { clubColor } from "@/lib/club-colors";
import { getTeam } from "@/lib/data";
import { num, percent } from "@/lib/format";
import { posterWidth } from "@/lib/poster";
import type { NextGame, Team } from "@/lib/types";

const DAY = new Intl.DateTimeFormat("es-ES", { weekday: "short", day: "numeric", month: "short", timeZone: "Europe/Madrid" });
const HOUR = new Intl.DateTimeFormat("es-ES", { hour: "2-digit", minute: "2-digit", timeZone: "Europe/Madrid" });

function Half({ team, code, prob, title = false }: { team: Team | undefined; code: string; prob: number | null; title?: boolean }) {
  const { ink } = clubColor(code);
  const name = team?.short ?? code;
  const Name = title ? "h1" : "b";
  return (
    <span className="scene-half" style={{ "--tinta": ink, "--ancho": posterWidth(name).toFixed(2) } as CSSProperties}>
      {team?.crest ? <Image className={title ? "eq-hero-crest" : undefined} src={team.crest} alt="" width={120} height={120} priority /> : null}
      <Name className="scene-name">{name}</Name>
      {prob === null ? null : (
        <span className="scene-prob">
          {percent(prob)}
          <span className="sr-only"> de ganar</span>
        </span>
      )}
    </span>
  );
}

export default function MatchScene({ team, next }: { team: Team; next: NextGame | null }) {
  const own = clubColor(team.code);
  const rival = next ? getTeam(next.opponent) : undefined;
  const prob = next ? Math.round(next.winProb * 100) / 100 : null;
  const other = clubColor(next?.opponent);
  const cut = prob === null ? 100 : Math.min(66, Math.max(34, prob * 100));
  return (
    <section
      className={`scene is-pista${next ? "" : " is-alone"}`}
      aria-label={next ? "Próximo partido" : undefined}
      style={{ "--a": own.bg, "--b": other.bg, "--corte": `${cut}%`, "--n": cut } as CSSProperties}
    >
      <style>{`:root{--pista:${own.bg};--pista-tinta:${own.ink}}`}</style>
      <span className="scene-a" aria-hidden />
      {next ? <span className="scene-b" aria-hidden /> : null}
      <div className="scene-side is-own">
        <Half team={team} code={team.code} prob={prob} title />
      </div>
      {next ? (
        <>
          <Link href={`/equipos/${next.opponent}`} className="scene-side is-rival">
            <Half team={rival} code={next.opponent} prob={1 - (prob ?? 0)} />
          </Link>
          <p className="scene-when">
            J{next.round} · <time dateTime={next.date}>{DAY.format(new Date(next.date)).replace(",", "")}, {HOUR.format(new Date(next.date))}</time> ·{" "}
            {next.home ? "en casa" : "fuera"}
          </p>
        </>
      ) : null}
    </section>
  );
}

/** «Lo esperado: gana por 17». */
export function expectation(team: Team, next: NextGame): string {
  const name = team.short ?? team.name ?? team.code;
  const rival = getTeam(next.opponent)?.short ?? next.opponent;
  const margin = Math.round(Math.abs(next.expectedMargin));
  if (margin < 1) return "Lo esperado: un partido igualado";
  return `Lo esperado: gana ${next.expectedMargin > 0 ? name : rival} por ${num(margin, 0)}`;
}
