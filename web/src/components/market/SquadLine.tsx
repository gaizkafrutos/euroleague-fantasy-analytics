"use client";

/** Cómo queda tu equipo: se ve debajo de «Fichar» y cambia en el momento. */
import Link from "next/link";
import { useEffect, useState } from "react";

import type { Ficha } from "@/lib/ficha";
import { num } from "@/lib/format";
import { QUOTA, SQUAD_SIZE, positionWord } from "@/lib/squad";
import { onSquadChange, readBudget, readSquad, type StoredSquad } from "@/lib/squad-storage";

export default function SquadLine({ players, coaches }: { players: Ficha[]; coaches: Ficha[] }) {
  const [squad, setSquad] = useState<(StoredSquad & { budget: number }) | null>(null);
  useEffect(() => {
    const sync = () => setSquad({ ...readSquad(), budget: readBudget() });
    sync();
    return onSquadChange(sync);
  }, []);

  // El hueco se reserva desde el principio: si no, al aparecer empuja.
  if (!squad) return <p className="mk-squad" aria-hidden />;

  const signed = players.filter((f) => squad.ids.includes(f.id));
  const coach = coaches.find((f) => f.id === squad.coach);
  const free = squad.budget - signed.reduce((sum, f) => sum + f.price, 0) - (coach?.price ?? 0);
  const over = (Object.keys(QUOTA) as Array<keyof typeof QUOTA>).find(
    (position) => signed.filter((f) => f.position === position).length > QUOTA[position],
  );
  const bad = Boolean(over) || free < -0.001;
  return (
    <p className={`mk-squad${bad ? " is-bad" : ""}`} aria-live="polite">
      <Link href="/mi-equipo">
        Tu equipo: {squad.ids.length} de {SQUAD_SIZE}
        {coach ? " y entrenador" : ""} ·{" "}
        {over
          ? `solo caben ${QUOTA[over]} ${positionWord(over)}`
          : free < -0.001
            ? `te pasas ${num(-free)} cr`
            : `te quedan ${num(free)} cr`}
      </Link>
    </p>
  );
}
