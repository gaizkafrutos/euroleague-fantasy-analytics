/** El plan de cambios de la jornada: cuántos cambios, qué pasos y lo que gana
 *  cada uno. Solo pinta: el plan se calcula en la consola. */
import Explain from "@/components/ui/Explain";
import { credits, num, signed } from "@/lib/format";
import { MIN_GAIN_PER_TRADE, TRADES_PER_ROUND, tradeWindow, type TradePlan } from "@/lib/squad";

import SwapCard from "./SwapCard";

export default function TradePlanPanel({
  round,
  tradeWin,
  tradeLimit,
  onTradeLimit,
  overBudget,
  planning,
  plan,
  now,
  budget,
  onApply,
}: {
  round: number;
  tradeWin: ReturnType<typeof tradeWindow>;
  tradeLimit: number;
  onTradeLimit: (value: number) => void;
  /** La plantilla cuesta más de lo que hay: no se planifica hasta ajustarlo. */
  overBudget: boolean;
  planning: boolean;
  plan: TradePlan | null;
  /** Lo que suma ahora, con la alineación que se está viendo. */
  now: number;
  budget: number;
  onApply: () => void;
}) {
  return (
    <section className="cancha-section" aria-labelledby="plan-cambios">
      <div className="cancha-section-head">
        <h2 id="plan-cambios">Plan de cambios para la J{round}</h2>
        <p>
          {tradeWin.unlimited
            ? "Ventana de cambios ilimitados: el plan lleva tu plantilla hasta lo mejor que cabe en tu presupuesto."
            : `Hasta ${TRADES_PER_ROUND} cambios por jornada, y el entrenador cuenta como uno. ${
                tradeWin.nextUnlimitedAfter
                  ? `La próxima ventana ilimitada se abre tras la J${tradeWin.nextUnlimitedAfter}.`
                  : ""
              }`}
        </p>
      </div>
      <div className="cancha-panel">
        {tradeWin.unlimited ? null : (
          <div className="segmented plan-limit" role="group" aria-label="Cambios que quieres hacer">
            {[1, 2, 3, 4].map((value) => (
              <button
                key={value}
                type="button"
                aria-pressed={tradeLimit === value}
                onClick={() => onTradeLimit(value)}
              >
                {value} {value === 1 ? "cambio" : "cambios"}
              </button>
            ))}
          </div>
        )}
        {overBudget ? (
          <p className="muted" style={{ margin: 0 }}>
            Te pasas del presupuesto: ajústalo (o pon lo que tienes en caja) para planificar.
          </p>
        ) : planning && !plan ? (
          <p className="muted" style={{ margin: 0 }}>
            Calculando…
          </p>
        ) : plan && plan.steps.length ? (
          <>
            <p className="once-gain">
              Gana {num(plan.after - now)} puntos
            </p>
            <ol className="cambios">
              {plan.steps.map((step, index) => (
                <SwapCard key={index} trades={step.trades} gain={step.gain} />
              ))}
            </ol>
            <div className="plan-summary">
              <span className="num">
                {num(now)} → <b>{num(plan.after)}</b> pts ({signed(plan.after - now)}) con{" "}
                {plan.used} {plan.used === 1 ? "cambio" : "cambios"} · te quedan{" "}
                {credits(budget - plan.spent)}
                {plan.before - now > 0.05
                  ? `. ${signed(plan.before - now)} son por volver a la alineación automática`
                  : ""}
              </span>
              <button type="button" className="button-primary" onClick={onApply}>
                Aplicar el plan
              </button>
            </div>
            <Explain summary="Cómo se calcula el plan">
              Ordenados por lo que ganan y en un orden que siempre cabe en la caja. Cada cifra
              recoloca capitán, quinteto y banquillo tras el cambio. Búsqueda local contrastada
              con el óptimo exacto: igual en 26 de 30 plantillas de prueba, 0,1 puntos por
              debajo de media.
            </Explain>
          </>
        ) : (
          <p className="muted" style={{ margin: 0 }}>
            Con {tradeWin.unlimited ? "cambios ilimitados" : `${tradeLimit} ${tradeLimit === 1 ? "cambio" : "cambios"}`}{" "}
            ningún cambio gana al menos {num(MIN_GAIN_PER_TRADE)} puntos dentro del presupuesto:
            no merece la pena gastarlos.
          </p>
        )}
      </div>
    </section>
  );
}
