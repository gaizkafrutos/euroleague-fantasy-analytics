/** Ficha de club, en el orden en que se decide: el próximo partido y su
 *  entrenador, la plantilla, cómo juega y qué significa para fichar, y lo que
 *  le viene. */
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import CoachCall from "@/components/team/CoachCall";
import Fixtures from "@/components/team/Fixtures";
import MatchScene, { expectation } from "@/components/team/MatchScene";
import Profile from "@/components/team/Profile";
import Roster from "@/components/team/Roster";
import { getTeam, meta, players, teams } from "@/lib/data";
import { num } from "@/lib/format";
import { clubMatch } from "@/lib/matchday";
import { pageMeta } from "@/lib/page-meta";

export function generateStaticParams() {
  return teams.map((team) => ({ code: team.code }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ code: string }>;
}): Promise<Metadata> {
  const { code } = await params;
  const team = getTeam(code);
  if (!team) return { title: "Equipo no encontrado" };
  const name = team.name ?? team.code;
  return pageMeta(
    name,
    `${name} en el EuroLeague Fantasy: probabilidad de ganar el próximo partido, plantilla con precios y proyección, y cómo juega.`,
  );
}

export default async function TeamPage({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  const team = getTeam(code);
  if (!team) notFound();

  const match = clubMatch(team.code);
  const roster = players.filter((player) => player.club === team.code);
  // Los mismos partidos que pide Mercado para recomendar a alguien.
  const minGames = Math.min(5, Math.max(1, meta.currentRound - 1));
  const box = team.box;
  const winProb = match ? Math.round(match.next.winProb * 100) : null;
  const loses = winProb === null ? null : Math.min(winProb, 100 - winProb);

  return (
    <div className="club">
      <MatchScene team={team} next={match?.next ?? null} />
      <div className="shell club-call">
        {match ? (
          <div className="club-expect">
            <p>{expectation(team, match.next)}</p>
            <p>
              Es una estimación, no un pronóstico seguro: {loses !== null && loses >= 45 ? "aquí puede pasar cualquier cosa" : `de cada 100 partidos así, el favorito pierde ${num(loses, 0)}`}.
              {box ? ` ${team.short ?? team.name} va ${num(box.wins, 0)}-${num(box.losses, 0)} esta temporada.` : ""}
            </p>
          </div>
        ) : (
          <p>Sin partido a la vista.</p>
        )}
        {match?.coach ? <CoachCall coach={match.coach} /> : null}
      </div>
      <Roster club={team.code} roster={roster} minGames={minGames} />
      <Profile team={team} />
      <Fixtures fixtures={team.fixtures} />
      <p className="shell club-foot">
        <Link href="/equipos">Todos los equipos</Link>
        <Link href="/metodologia">Cómo se calcula</Link>
      </p>
    </div>
  );
}
