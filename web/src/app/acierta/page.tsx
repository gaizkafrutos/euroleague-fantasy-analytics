/** ¿Acierta HoopIQ? El historial de lo que publicó la web frente a lo que pasó.
 *
 *  Todo sale de `meta.modelBacktest.published`, que genera `efa backtest` con
 *  las predicciones archivadas antes de cada jornada (efa.published). Aquí no
 *  se copia ninguna cifra a mano: si una jornada se reevalúa, la página cambia
 *  sola en el siguiente build.
 */
import Link from "next/link";

import LineupRounds, { type LineupRound } from "@/components/charts/LineupRounds";
import PlayCalibration, { type CalibrationRow } from "@/components/charts/PlayCalibration";
import RoundBias from "@/components/charts/RoundBias";
import RoundLines from "@/components/charts/RoundLines";
import { StatTile } from "@/components/ui/primitives";
import { meta } from "@/lib/data";
import { dateTime, num, percent, signed } from "@/lib/format";
import { pageMeta } from "@/lib/page-meta";
import type { DecisionGap, PublishedBacktest } from "@/lib/types";

type PublishedTotal = PublishedBacktest["total"];

export const metadata = pageMeta(
  "¿Acierta HoopIQ?",
  "Lo que proyectó la web antes de cada jornada frente a lo que pasó: error, sesgo, orden del mercado, probabilidad de jugar y el once óptimo.",
);

/** Estados del parte, en el orden en que se leen (de más a menos seguro). */
const STATES: Array<[string, string]> = [
  ["sin parte", "Sin parte"],
  ["probable", "Probable"],
  ["doubt", "Duda"],
  ["out", "Baja"],
  ["nunca convocado", "Nunca convocado"],
];

/** Dos barras sobre la misma escala: lo de la web y lo que se compara. */
function Pair({ title, note, rows, format, tag }: {
  title: string;
  note: string;
  rows: Array<[label: string, value: number]>;
  format: (value: number) => string;
  tag?: string;
}) {
  const top = Math.max(...rows.map(([, value]) => value), 0.01);
  return (
    <div className="pair">
      <h3>
        {title} {tag ? <em>{tag}</em> : null}
      </h3>
      <p>{note}</p>
      <dl>
        {rows.map(([label, value], index) => (
          <div key={label} className={index ? undefined : "is-own"} style={{ "--v": Math.max(value, 0) / top } as React.CSSProperties}>
            <dt>{label}</dt>
            <dd>{format(value)}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

/** En qué decisiones ayuda, medido por lo que puntuaron los elegidos: es lo que
 *  le importa a quien ficha, y no se ve en el error medio. */
function Decisions({ decisions }: { decisions: NonNullable<PublishedTotal["decisions"]> }) {
  const { coach, captain, sign, sell } = decisions;
  const proof = (gap: DecisionGap) => (gap.low > 0 ? "Demostrado" : "Sin demostrar");
  const points = (value: number) => num(value, 1);
  const pair = (gap: DecisionGap): Array<[string, number]> => [["HoopIQ", gap.model], ["Por su media", gap.baseline]];
  return (
    <div className="ac-fair">
      <h2 className="card-title">¿En qué decisiones ayuda?</h2>
      <div className="pairs">
        {coach ? <Pair title="Entrenador" note="Puntos de los cinco elegidos" rows={pair(coach)} format={points} tag={proof(coach)} /> : null}
        {captain ? <Pair title="Capitán" note="Puntos de los cinco elegidos" rows={pair(captain)} format={points} tag={proof(captain)} /> : null}
        {sign ? <Pair title="Fichar" note="Puntos de más sobre otro de precio parecido" rows={pair(sign)} format={points} tag={proof(sign)} /> : null}
        {sell?.low && sell.high ? (
          <Pair
            title="Vender"
            note="Cuántos bajaron de precio"
            rows={[["Le daba menos del 15 % de subir", sell.low.fell], ["Le daba más del 35 %", sell.high.fell]]}
            format={(value) => percent(value)}
          />
        ) : null}
      </div>
      <p className="card-note">«Demostrado»: la ventaja aguanta al repetir la cuenta con otras jornadas.</p>
    </div>
  );
}

const MODEL_COLOR = "var(--brand)";
const BASE_COLOR = "var(--mark)";
const FAIR_COLOR = "var(--slate)";

export default function AccuracyPage() {
  const backtest = meta.modelBacktest ?? null;
  const published = backtest?.published;
  const rounds = [...(published?.rounds ?? [])].sort((a, b) => a.round - b.round);

  if (!published || rounds.length < 2) {
    return (
      <section className="section shell">
        <h1>¿Acierta HoopIQ?</h1>
        <p className="lede">
          Antes de cada jornada se guarda lo que publica la web para compararlo con lo que pasa. Con
          menos de dos jornadas evaluadas todavía no hay historial que enseñar.
        </p>
      </section>
    );
  }

  const total = published.total;
  const numbers = rounds.map((r) => r.round);
  const first = numbers[0];
  const last = numbers[numbers.length - 1];
  const lineups: LineupRound[] = rounds
    .filter((r) => r.lineup)
    .map((r) => ({ round: r.round, projected: r.lineup!.projected, real: r.lineup!.real, best: r.lineup!.best }));
  const calibration: CalibrationRow[] = STATES.flatMap(([key, label]) => {
    const row = total.playProb?.[key];
    return row ? [{ key, label, n: row.n, predicted: row.predicted, real: row.real }] : [];
  });

  const avg = (values: number[]) => values.reduce((a, b) => a + b, 0) / Math.max(values.length, 1);
  const lineupReal = avg(lineups.map((l) => l.real));
  const lineupProjected = avg(lineups.map((l) => l.projected));
  const lineupBest = avg(lineups.flatMap((l) => (l.best !== null ? [l.best] : [])));
  const regulars = total.playProb?.["sin parte"];
  // La línea base justa: la media de cada jugador con la MISMA probabilidad de
  // jugar que usa el modelo. Sin eso, la ventaja mezcla proyectar mejor con
  // saber quién está lesionado.
  const fair = total.meanPlay;
  const versus = total.versus;
  const hasFair = rounds.every((r) => r.meanPlay);
  const decisions = total.decisions;
  const gap = (g: { diff: number; low: number; high: number }) =>
    `${signed(g.diff, 2)} (entre ${signed(g.low, 2)} y ${signed(g.high, 2)})`;

  return (
    <section className="section shell">
      <div className="stack" style={{ "--gap": "12px" } as React.CSSProperties}>
        <h1>¿Acierta HoopIQ?</h1>
        <p className="lede">
          Lo que dijo la web antes de cada jornada, contra lo que pasó.{" "}
          <Link href="/metodologia">Cómo se calcula cada cifra</Link>.
        </p>
        <span className="eyebrow">
          Jornadas {first} a {last} · {num(total.n, 0)} predicciones de jugador
        </span>
      </div>

      <div className="grid grid-4 ac-figures">
        <StatTile
          label="Error medio por jugador"
          value={`${num(total.model.mae ?? null, 2)} pts`}
          sub={`Usando su media, ${num(total.mean.mae ?? null, 2)}`}
        />
        <StatTile
          label="Orden del mercado"
          value={num(total.model.spearman ?? null, 2)}
          sub={`1 es perfecto. Usando su media, ${num(total.mean.spearman ?? null, 2)}`}
        />
        <StatTile
          label="Sesgo"
          value={`${signed(total.model.bias ?? null, 2)} pts`}
          sub={(total.model.bias ?? 0) > 0 ? "Suele pasarse" : "Suele quedarse corta"}
        />
        {lineups.length ? (
          <StatTile
            label="Once óptimo"
            value={`${num(lineupReal, 0)} pts`}
            sub={`Proyectaba ${num(lineupProjected, 0)}. El mejor posible, ${num(lineupBest, 0)}`}
          />
        ) : null}
      </div>

      {decisions ? <Decisions decisions={decisions} /> : null}

      <div className="grid ac-charts">
        <div className="card ac-chart">
          <h2 className="card-title">Error medio por jornada</h2>
          <p className="card-note">Puntos por jugador. Más bajo, mejor. El eje no empieza en cero.</p>
          <RoundLines
            rounds={numbers}
            ariaLabel="Error medio por jornada: HoopIQ frente a la media de cada jugador"
            series={[
              { key: "model", label: "HoopIQ", color: MODEL_COLOR, values: rounds.map((r) => r.model.mae) },
              { key: "mean", label: "Media de cada jugador", color: BASE_COLOR, values: rounds.map((r) => r.mean.mae) },
              ...(hasFair
                ? [
                    {
                      key: "meanPlay",
                      label: "Media con la misma prob. de jugar",
                      color: FAIR_COLOR,
                      dashed: true,
                      values: rounds.map((r) => r.meanPlay!.mae),
                    },
                  ]
                : []),
            ]}
          />
        </div>

        <div className="card ac-chart">
          <h2 className="card-title">Orden del mercado</h2>
          <p className="card-note">¿Puntúan más los que salen arriba? Más alto, mejor. El eje no empieza en cero.</p>
          <RoundLines
            rounds={numbers}
            ariaLabel="Acierto del orden por jornada: HoopIQ frente a la media de cada jugador"
            series={[
              { key: "model", label: "HoopIQ", color: MODEL_COLOR, values: rounds.map((r) => r.model.spearman) },
              { key: "mean", label: "Media de cada jugador", color: BASE_COLOR, values: rounds.map((r) => r.mean.spearman) },
            ]}
          />
        </div>

        <div className="card ac-chart">
          <h2 className="card-title">Sesgo por jornada</h2>
          <p className="card-note">Por encima del cero, prometió de más.</p>
          <RoundBias rounds={numbers} values={rounds.map((r) => r.model.bias)} />
        </div>

        {calibration.length ? (
          <div className="card ac-chart">
            <h2 className="card-title">Probabilidad de jugar</h2>
            <p className="card-note">Lo que dijo la web y los que jugaron, según el parte.</p>
            <PlayCalibration rows={calibration} />
          </div>
        ) : null}
      </div>

      {lineups.length ? (
        <div className="card ac-chart" style={{ marginTop: 44 }}>
          <h2 className="card-title">El once óptimo, jornada a jornada</h2>
          <p className="card-note">Lo que habría puntuado el equipo que montaba la web cada jornada.</p>
          <LineupRounds rows={lineups} />
        </div>
      ) : null}

      <details className="ac-data card" style={{ marginTop: 44 }}>
        <summary>La letra pequeña</summary>
        {fair && versus?.mean && versus.meanPlay ? (
          <>
          <p className="card-note">
            Frente a la media de cada jugador a secas, la web falla menos: {gap(versus.mean.mae)} puntos,
            con el intervalo del 95 %. Pero si a esa media se le da la misma probabilidad de jugar, el
            error queda en {num(fair.mae ?? null, 2)}, {" "}
            {(fair.mae ?? 0) < (total.model.mae ?? 0) ? "algo menos que" : "casi como"} el de la web (
            {num(total.model.mae ?? null, 2)}).
          </p>
          <p className="card-note">
            No es que esa cuenta elija mejor. Muchos jugadores acaban en 0 y unos pocos pasan de 30,
            y con resultados así el error medio premia quedarse corto: la media proyecta{" "}
            {num(Math.abs(fair.bias ?? 0), 2)} puntos de menos por jugador, y da un 0 exacto a quien
            nunca ha jugado. En los fallos grandes, que son los que cuestan una jornada, la web se
            equivoca menos (error cuadrático: {gap(versus.meanPlay.rmse)}).
          </p>
          </>
        ) : null}
          <p className="card-note">
            Las jornadas 2 y 3 se publicaron con la duda al 50% y sin distinguir a quien nunca entra
            en la convocatoria. El sesgo que quedaba venía de los minutos: esta temporada las
            rotaciones son más largas y los minutos del año pasado sobraban, sobre todo en los
            jugadores caros. Las dos cosas se corrigieron en octubre (ver{" "}
            <Link href="/metodologia#proyeccion">metodología</Link>).
          </p>
          {regulars ? (
            <p className="card-note">
              Sin parte de lesiones jugó el {percent(regulars.real)}; la web decía el{" "}
              {percent(regulars.predicted)}. Desde la jornada 19 se le da la proyección entera: es
              lo que hará si juega, y uno de cada diez se cae a última hora sin salir en ningún parte.
            </p>
          ) : null}
      </details>

      <details className="ac-data card">
        <summary>Ver los datos en tabla</summary>
        <div className="table-wrap" tabIndex={0} role="region" aria-label="Acierto por jornada">
          <table className="data">
            <caption className="sr-only">Error, orden, sesgo y once óptimo de cada jornada evaluada</caption>
            <thead>
              <tr>
                <th scope="col">Jornada</th>
                <th scope="col" className="num">Jugadores</th>
                <th scope="col" className="num">Error HoopIQ</th>
                <th scope="col" className="num">Error media</th>
                <th scope="col" className="num">Media con prob. de jugar</th>
                <th scope="col" className="num">Orden HoopIQ</th>
                <th scope="col" className="num">Orden media</th>
                <th scope="col" className="num">Sesgo</th>
                <th scope="col" className="num">Once proyectado</th>
                <th scope="col" className="num">Once real</th>
                <th scope="col" className="num">Once de la media</th>
                <th scope="col" className="num">Mejor posible</th>
              </tr>
            </thead>
            <tbody>
              {rounds.map((r) => (
                <tr key={r.round}>
                  <td>J{r.round}</td>
                  <td className="num">{num(r.n, 0)}</td>
                  <td className="num">
                    <strong>{num(r.model.mae, 2)}</strong>
                  </td>
                  <td className="num">{num(r.mean.mae, 2)}</td>
                  <td className="num">{num(r.meanPlay?.mae ?? null, 2)}</td>
                  <td className="num">
                    <strong>{num(r.model.spearman, 2)}</strong>
                  </td>
                  <td className="num">{num(r.mean.spearman, 2)}</td>
                  <td className="num">{signed(r.model.bias, 2)}</td>
                  <td className="num">{num(r.lineup?.projected ?? null)}</td>
                  <td className="num">{num(r.lineup?.real ?? null)}</td>
                  <td className="num">{num(r.lineup?.baseline ?? null)}</td>
                  <td className="num">{num(r.lineup?.best ?? null)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {calibration.length ? (
          <div className="table-wrap" tabIndex={0} role="region" aria-label="Probabilidad de jugar por estado del parte">
            <table className="data">
              <caption className="sr-only">Probabilidad de jugar publicada frente a los que jugaron, por estado del parte</caption>
              <thead>
                <tr>
                  <th scope="col">Estado del parte</th>
                  <th scope="col" className="num">Casos</th>
                  <th scope="col" className="num">Dijo la web</th>
                  <th scope="col" className="num">Jugaron</th>
                </tr>
              </thead>
              <tbody>
                {calibration.map((row) => (
                  <tr key={row.key}>
                    <td>{row.label}</td>
                    <td className="num">{num(row.n, 0)}</td>
                    <td className="num">{percent(row.predicted)}</td>
                    <td className="num">{percent(row.real)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : null}
      </details>

      <p className="card-note" style={{ marginTop: 20, maxWidth: "76ch" }}>
        Cómo se calcula cada pieza, en <Link href="/metodologia#proyeccion">metodología</Link>. Evaluación
        del {dateTime(backtest?.generatedAt)}; se repite en cada captura de datos.
      </p>
    </section>
  );
}
