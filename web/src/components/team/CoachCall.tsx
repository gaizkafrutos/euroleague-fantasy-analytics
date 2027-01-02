/** ¿Fichar a este entrenador? Puntúa solo por el resultado, así que la respuesta
 *  sale del partido de arriba y de quién lo tiene mejor esta jornada. */
import Link from "next/link";
import type { CSSProperties } from "react";

import AddToSquad from "@/components/team/AddToSquad";
import { clubColor } from "@/lib/club-colors";
import { players } from "@/lib/data";
import { surnameOf } from "@/lib/ficha";
import { displayName, num } from "@/lib/format";
import { photo } from "@/lib/photos";
import type { Player } from "@/lib/types";

const bench = players
  .filter((player) => player.isCoach && player.schedule.next && (player.price ?? 0) > 0)
  .sort((a, b) => (b.projectedFp ?? 0) - (a.projectedFp ?? 0));

export default function CoachCall({ coach }: { coach: Player }) {
  const { bg, ink } = clubColor(coach.club);
  const rank = bench.findIndex((other) => other.id === coach.id) + 1;
  const best = bench.find((other) => other.id !== coach.id);
  const image = photo(coach.thumb, "cromos");
  return (
    <section className="coach" style={{ "--a": bg, "--tinta": ink } as CSSProperties}>
      <Link href={`/jugador/${coach.id}`} className="coach-photo" aria-label={`Ficha de ${displayName(coach)}`}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={image ?? coach.clubCrestThumb ?? ""} alt="" className={image ? undefined : "is-crest"} />
      </Link>
      <div>
        <h2>{rank <= 3 ? `Ficha a ${surnameOf(coach)}` : rank <= 8 ? `${surnameOf(coach)}, una opción` : `${surnameOf(coach)}, mejor no`}</h2>
        <dl className="cifras">
          <div>
            <dt>puntos</dt>
            <dd>{num(coach.projectedFp)}</dd>
          </div>
          <div>
            <dt>de {bench.length}</dt>
            <dd>{rank}.º</dd>
          </div>
          <div>
            <dt>créditos</dt>
            <dd>{num(coach.price)}</dd>
          </div>
        </dl>
        <div className="coach-go">
          <AddToSquad id={coach.id} isCoach name={displayName(coach)} />
          {best && rank > 1 ? <Link href={`/comparar?ids=${coach.id},${best.id}`}>Comparar con {surnameOf(best)}</Link> : null}
        </div>
      </div>
    </section>
  );
}
