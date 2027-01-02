/** Un partido en una franja partida entre los dos clubes, con la grieta donde dice
 *  la probabilidad; y los diez de la jornada, para elegir entrenador de un
 *  vistazo: puntúa solo por el resultado. */
import Link from "next/link";
import type { CSSProperties } from "react";

import { clubColor } from "@/lib/club-colors";
import { getTeam, teams } from "@/lib/data";
import { percent } from "@/lib/format";
import { clubMatch } from "@/lib/matchday";
import type { NextGame } from "@/lib/types";

const WHEN = new Intl.DateTimeFormat("es-ES", { weekday: "short", day: "numeric", hour: "2-digit", minute: "2-digit", timeZone: "Europe/Madrid" });

interface Game {
  home: string;
  away: string;
  date: string;
  prob: number;
}

/** El próximo partido de un club, con el de casa primero. */
export function gameOf(code: string, next: NextGame): Game {
  const prob = Math.round(next.winProb * 100) / 100;
  return next.home
    ? { home: code, away: next.opponent, date: next.date, prob }
    : { home: next.opponent, away: code, date: next.date, prob: 1 - prob };
}

const games = teams
  .flatMap((team) => {
    const next = clubMatch(team.code)?.next;
    return next?.home ? [gameOf(team.code, next)] : [];
  })
  .sort((a, b) => a.date.localeCompare(b.date));

function Side({ code, prob }: { code: string; prob: number }) {
  return (
    <Link href={`/equipos/${code}`}>
      <b>{getTeam(code)?.short ?? code}</b>
      <span>
        {percent(prob)}
        <span className="sr-only"> de ganar</span>
      </span>
    </Link>
  );
}

export function Match({ game }: { game: Game }) {
  const [a, b] = [clubColor(game.home), clubColor(game.away)];
  const cut = Math.min(68, Math.max(32, game.prob * 100));
  return (
    <li style={{ "--a": a.bg, "--a-tinta": a.ink, "--b": b.bg, "--b-tinta": b.ink, "--corte": `${cut}%` } as CSSProperties}>
      <span className="match-a" aria-hidden />
      <span className="match-b" aria-hidden />
      <Side code={game.home} prob={game.prob} />
      <Side code={game.away} prob={1 - game.prob} />
      <time dateTime={game.date}>{WHEN.format(new Date(game.date)).replace(",", "")}</time>
    </li>
  );
}

export default function RoundMatches() {
  return (
    <ol className="matches">
      {games.map((game) => (
        <Match key={game.home} game={game} />
      ))}
    </ol>
  );
}
