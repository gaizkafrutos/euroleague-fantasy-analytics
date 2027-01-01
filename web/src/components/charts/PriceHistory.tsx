"use client";

/** Evolución del precio de un jugador, con crosshair y tooltip.
 *
 *  Una sola serie: sin leyenda (el título la nombra), con la línea de precio de
 *  salida como referencia para que se lea de un vistazo si el jugador ha subido
 *  o bajado desde el inicio de temporada.
 */
import { useState } from "react";

import { credits, dateShort, signed } from "@/lib/format";
import type { PricePoint } from "@/lib/types";
import { CHART_MARGIN, extent, linePath, linearScale, tickLabel, tickStep, ticks } from "./scales";
import { useFitWidth } from "./useFitWidth";

interface Props {
  points: PricePoint[];
  height?: number;
}

export default function PriceHistory({ points, height = 220 }: Props) {
  const [active, setActive] = useState<number | null>(null);
  const [frame, measured] = useFitWidth();
  const width = measured ?? 720;

  /* Con una sola captura no hay curva que dibujar. Un punto solitario en un eje
     vacío parece un error del gráfico; mejor enseñar la lectura que hay y decir
     cuándo aparecerá la línea. */
  if (points.length < 2) {
    const only = points[0];
    return (
      <div className="single-reading">
        {only ? (
          <>
            <div className="single-reading-value credit num">{credits(only.q)}</div>
            <div className="muted num">Única captura, del {dateShort(only.t)}</div>
          </>
        ) : (
          <div className="muted">Todavía no hay ninguna captura de precio.</div>
        )}
        <p className="card-note" style={{ margin: "10px 0 0" }}>
          La curva aparece a partir de la segunda captura. El histórico se construye solo:
          una foto del mercado al día.
        </p>
      </div>
    );
  }

  const values = points.map((point) => point.q);

  /* Con dos capturas, o con el precio quieto, una línea no cuenta nada que no
     diga mejor la cifra: se enseña la cifra. */
  const first = values[0];
  const last = values[values.length - 1];
  const flat = Math.max(...values) - Math.min(...values) < 0.05;
  if (points.length < 3 || flat) {
    return (
      <div className="single-reading">
        <div className="single-reading-value num">{credits(last)}</div>
        <div className="muted num">
          {flat ? "sin variación" : `${signed(last - first)} cr`} · {points.length} capturas de
          precio, del {dateShort(points[0].t)} al {dateShort(points[points.length - 1].t)}
        </div>
      </div>
    );
  }

  const yDomain = extent(values, 0.12);
  const yStep = tickStep(yDomain, 4);
  const x = linearScale([0, points.length - 1], [CHART_MARGIN.left, width - CHART_MARGIN.right]);
  const y = linearScale(yDomain, [height - CHART_MARGIN.bottom, CHART_MARGIN.top]);

  const path = linePath(points.map((point, index): [number, number] => [x(index), y(point.q)]));
  const open = values[0];
  const current = values[values.length - 1];
  const high = Math.max(...values);
  const low = Math.min(...values);
  // En estrecho, puntos más pequeños: 30 capturas en 300 px se tocaban.
  const dot = width < 480 ? 3 : 4;
  const showDots = points.length <= 16;

  return (
    <div className="chart-frame" ref={frame}>
      {/* Las cuatro lecturas que se buscan en la curva, ya escritas. */}
      <dl className="price-figs">
        <div>
          <dt>Ahora</dt>
          <dd className="num">{credits(current)}</dd>
        </div>
        <div>
          <dt>Máximo</dt>
          <dd className="num">{credits(high)}</dd>
        </div>
        <div>
          <dt>Mínimo</dt>
          <dd className="num">{credits(low)}</dd>
        </div>
        <div>
          <dt>Desde la salida</dt>
          <dd className={`num ${current - open > 0.05 ? "delta-up" : current - open < -0.05 ? "delta-down" : ""}`}>
            {signed(current - open)} cr
          </dd>
        </div>
      </dl>
      <svg
        className={`chart${measured ? " is-fit" : ""}`}
        viewBox={`0 0 ${width} ${height}`}
        role="img"
        aria-label="Evolución del precio en créditos"
        onMouseLeave={() => setActive(null)}
      >
        {ticks(yDomain, 4).map((tick) => (
          <g key={tick}>
            <line
              className="grid-line"
              x1={CHART_MARGIN.left}
              x2={width - CHART_MARGIN.right}
              y1={y(tick)}
              y2={y(tick)}
            />
            <text x={CHART_MARGIN.left - 8} y={y(tick)} textAnchor="end" dominantBaseline="middle">
              {tickLabel(tick, yStep)}
            </text>
          </g>
        ))}

        {/* Precio de salida */}
        <line
          x1={CHART_MARGIN.left}
          x2={width - CHART_MARGIN.right}
          y1={y(open)}
          y2={y(open)}
          stroke="var(--axis)"
          strokeWidth={1.5}
          strokeDasharray="4 4"
        />

        {/* La serie, en tinta; el naranja marca el precio de hoy. */}
        <path className="series-line" d={path} stroke="var(--ink-2)" />

        {/* Con muchas capturas los puntos convertían la línea en un punteado:
            entonces solo el último y el que se señala. */}
        {points.map((point, index) =>
          showDots || index === points.length - 1 || index === active ? (
            <circle
              key={point.t}
              cx={x(index)}
              cy={y(point.q)}
              r={active === index ? dot + 2 : dot}
              fill="var(--brand)"
              stroke="var(--surface)"
              strokeWidth={2}
              pointerEvents="none"
            />
          ) : null,
        )}

        {/* Capa de puntero: el punto más cercano en x, también con el dedo. */}
        <rect
          x={CHART_MARGIN.left}
          y={CHART_MARGIN.top}
          width={width - CHART_MARGIN.left - CHART_MARGIN.right}
          height={height - CHART_MARGIN.top - CHART_MARGIN.bottom}
          fill="transparent"
          onPointerMove={(event) => {
            const box = event.currentTarget.ownerSVGElement?.getBoundingClientRect();
            if (!box) return;
            const px = ((event.clientX - box.left) / box.width) * width;
            const index = Math.round(x.invert(px));
            setActive(Math.max(0, Math.min(points.length - 1, index)));
          }}
          onPointerLeave={() => setActive(null)}
        />

        <text
          x={x(points.length - 1)}
          y={y(current) - 12}
          textAnchor="end"
          className="bar-label is-over"
        >
          {credits(current)}
        </text>

        {active !== null ? (
          <line
            x1={x(active)}
            x2={x(active)}
            y1={CHART_MARGIN.top}
            y2={height - CHART_MARGIN.bottom}
            stroke="var(--rule)"
            strokeWidth={1}
          />
        ) : null}

        <line
          className="axis-line"
          x1={CHART_MARGIN.left}
          x2={width - CHART_MARGIN.right}
          y1={height - CHART_MARGIN.bottom}
          y2={height - CHART_MARGIN.bottom}
        />

        {points.map((point, index) =>
          index === 0 || index === points.length - 1 || points.length < 8 ? (
            <text
              key={`t-${point.t}`}
              x={x(index)}
              y={height - CHART_MARGIN.bottom + 15}
              textAnchor="middle"
            >
              {dateShort(point.t)}
            </text>
          ) : null,
        )}
      </svg>

      {active !== null ? (
        <div
          className="tooltip"
          style={{
            left: `${(x(active) / width) * 100}%`,
            top: `${(y(points[active].q) / height) * 100}%`,
          }}
        >
          <div className="tooltip-title num">{credits(points[active].q)}</div>
          <div className="muted">{dateShort(points[active].t)}</div>
        </div>
      ) : null}

      <p className="card-note" style={{ marginTop: 8, marginBottom: 0 }}>
        La línea discontinua es el precio de salida ({credits(open)}).
      </p>
    </div>
  );
}
