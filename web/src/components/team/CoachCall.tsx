/** ¿Fichar a este entrenador? Puntúa solo por el resultado, así que la respuesta
 *  sale del partido de arriba y de quién lo tiene mejor esta jornada. */
import Link from "next/link";
import type { CSSProperties } from "react";

import AddToSquad from "@/components/team/AddToSquad";
import { clubColor } from "@/lib/club-colors";
import { players } from "@/lib/data";
import { surnameOf } from "@/lib/ficha";
import { credits, displayName, num } from "@/lib/format";
import { photo } from "@/lib/photos";
import type { Player } from "@/lib/types";

const bench = players
  .filter((player) => player.isCoach && player.schedule.next && (player.price ?? 0) > 0)
  .sort((a, b) => (b.projectedFp ?? 0) - (a.projectedFp ?? 0));

export default function CoachCall({ coach }: { coach: Player }) {
  const { bg, ink } = clubColor(coach.club);
  const rank = bench.findIndex((other) => other.id === coach.id) + 1;
  const ahead = bench.slice(0, Math.max(rank - 1, 0)).slice(0, 2);
  const image = photo(coach.thumb, "cromos");
  return (
    <section className="coach" style={{ "--a": bg, "--tinta": ink } as CSSProperties}>
      <Link href={`/jugador/${coach.id}`} className="coach-photo" aria-label={`Ficha de ${displayName(coach)}`}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={image ?? coach.clubCrestThumb ?? ""} alt="" className={image ? undefined : "is-crest"} />
      </Link>
      <div>
        <h2>
          {rank <= 3 ? "Buen entrenador para esta jornada" : rank <= 8 ? "Su entrenador es una opción" : "Su entrenador no, esta jornada"}
        </h2>
        <p>
          {surnameOf(coach)} es el {rank}.º de {bench.length}: {num(coach.projectedFp)} puntos esperados por {credits(coach.price)}.
          {ahead.length ? (
            <>
              {" "}
              Por delante {ahead.length > 1 || rank > 2 ? "están" : "está"}{" "}
              {ahead.map((other, index) => (
                <span key={other.id}>
                  {index ? " y " : ""}
                  <Link href={`/jugador/${other.id}`}>{surnameOf(other)}</Link> ({num(other.projectedFp)})
                </span>
              ))}
              {rank > 3 ? ", entre otros" : ""}.
            </>
          ) : null}
        </p>
        <div className="coach-go">
          <AddToSquad id={coach.id} isCoach name={displayName(coach)} />
          {ahead[0] ? <Link href={`/comparar?ids=${coach.id},${ahead[0].id}`}>Comparar con {surnameOf(ahead[0])}</Link> : null}
        </div>
      </div>
    </section>
  );
}
