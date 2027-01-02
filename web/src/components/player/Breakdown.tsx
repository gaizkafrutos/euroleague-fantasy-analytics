/** De dónde sale la proyección, en cascada: lo que pone cada paso, en puntos. */
import Link from "next/link";
import type { CSSProperties } from "react";

import { num, percent, signed } from "@/lib/format";
import { fixtureName } from "@/lib/projection";
import type { Player } from "@/lib/types";

/** El baremo del entrenador, de la derrota más amplia a la victoria más amplia. */
const COACH = [
  { points: -20, margin: "21+", win: false, from: -Infinity },
  { points: -10, margin: "11-20", win: false, from: -20.5 },
  { points: -5, margin: "1-10", win: false, from: -10.5 },
  { points: 10, margin: "1-10", win: true, from: 0 },
  { points: 20, margin: "11-20", win: true, from: 10.5 },
  { points: 25, margin: "21+", win: true, from: 20.5 },
];

function CoachScale({ player }: { player: Player }) {
  const margin = player.schedule.next?.expectedMargin ?? null;
  const at = margin === null ? -1 : COACH.findLastIndex((step) => margin >= step.from);
  return (
    <>
      <ol className="coach-scale">
        {COACH.map((step, index) => (
          <li key={step.points} className={`${step.win ? "is-win" : "is-loss"}${index === at ? " is-here" : ""}`}>
            <b>{`${step.win ? "+" : "−"}${Math.abs(step.points)}`}</b>
            <small>
              <span className="sr-only">{step.win ? "si gana de " : "si pierde de "}</span>
              {step.margin}
            </small>
          </li>
        ))}
      </ol>
      <p className="gives-key coach-key" aria-hidden>
        <span>← pierde de</span>
        <span>gana de →</span>
      </p>
      {margin !== null ? (
        <p className="ficha-small">
          Marcado, el margen esperado: {signed(margin)}. Contando todos los resultados posibles, {num(player.projectedFp)} puntos.
        </p>
      ) : null}
    </>
  );
}

interface Step {
  label: string;
  from: number;
  to: number;
  total?: boolean;
}

export default function Breakdown({ player }: { player: Player }) {
  if (player.isCoach) return <CoachScale player={player} />;
  const { outlook, matchup, schedule, playForm } = player;
  const final = player.projectedFp ?? null;
  const ifPlays = player.projectedIfPlays ?? null;
  const minutes = player.expectedMinutes ?? null;
  const factors: Array<[string, number | null | undefined]> = [
    [schedule.next ? `Rival: ${fixtureName(schedule.next)}` : "Rival", matchup?.opponentFactor],
    [schedule.next?.home === false ? "Juega fuera" : "Juega en casa", matchup?.homeFactor],
    // Encoge la cifra hacia la media (ver metodología): un paso más, a la vista.
    ["Ajuste hacia la media", matchup?.calibration],
  ];
  const product = factors.reduce((all, [, factor]) => all * (factor ?? 1), 1);
  const steps: Step[] = [];
  let sum = 0;
  if (ifPlays !== null && minutes && ifPlays > 0) {
    sum = ifPlays / product;
    steps.push({ label: `${num(minutes, 0)} min a ${num(sum / minutes, 2)} por minuto`, from: 0, to: sum, total: true });
    for (const [label, factor] of factors) {
      if (!factor || Math.abs(sum * (factor - 1)) < 0.05) continue;
      steps.push({ label, from: sum, to: sum * factor });
      sum *= factor;
    }
    if (final !== null && ifPlays - final >= 0.05) {
      steps.push({ label: playForm?.waiting ? "Aún no ha debutado" : `Juega el ${percent(player.playProb ?? null)} de las veces`, from: ifPlays, to: final });
    }
  }
  if (final !== null) steps.push({ label: "Proyección", from: 0, to: final, total: true });
  const doubt = Boolean(outlook?.bandIfPlays) && (player.playProb ?? 1) < 1;
  const top = Math.max(...steps.map((step) => Math.max(step.from, step.to)), 1);

  return (
    <>
      <ol className="cascade">
        {steps.map((step, index) => {
          const change = step.to - step.from;
          const style = { "--de": Math.min(step.from, step.to) / top, "--v": Math.abs(change) / top } as CSSProperties;
          return (
            <li key={step.label} className={step.total ? (index ? "is-total" : undefined) : change > 0 ? "is-up" : "is-down"}>
              <span>{step.label}</span>
              <b>{step.total ? num(step.to) : signed(change)}</b>
              <i aria-hidden style={style} />
            </li>
          );
        })}
      </ol>
      {outlook ? (
        <dl className="cifras">
          <div>
            <dt>la mitad de las veces{doubt ? ", si juega" : ""}</dt>
            <dd>
              {num(outlook.floor, 0)}–{num(outlook.ceiling, 0)}
            </dd>
          </div>
          {typeof outlook.p90 === "number" ? (
            <div>
              <dt>o más, 1 de cada 10</dt>
              <dd>{num(outlook.p90, 0)}</dd>
            </div>
          ) : null}
        </dl>
      ) : null}
      <p className="ficha-small">
        <Link href="/metodologia#proyeccion">Cómo se calcula cada paso</Link>
      </p>
    </>
  );
}
