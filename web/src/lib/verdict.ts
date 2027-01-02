/** Veredicto en una frase.
 *
 *  La ficha tenía dieciséis números y ninguna conclusión. Esto compone la frase
 *  que diría alguien que sabe leer esa tabla: cuál es la señal dominante, cuál
 *  la contradice, y con qué números se sostienen las dos.
 *
 *  No inventa nada. Cada señal sale de un dato que ya está en la ficha, y si no
 *  hay partidos suficientes lo dice en vez de rellenar.
 */
import { num, signed } from "./format";
import { percentileOf } from "./percentiles";
import { clubName } from "./clubs";
import type { Player } from "./types";

/** Una razón en cifra: «+3,1 min», últimos 5 partidos. */
export interface Fact {
  value: string;
  label: string;
  /** A favor, en contra, o solo informa. */
  up: boolean | null;
}

export interface Verdict {
  headline: string;
  facts: Fact[];
}

interface Signal {
  /** Positivo = argumento a favor de ficharlo. */
  direction: 1 | -1;
  /** 0–1: cuánto pesa en el veredicto. */
  weight: number;
  /** Trozo de frase, en minúscula y sin punto. */
  clause: string;
  /** La cifra que la sostiene; el signo lo pone `direction`. La baja y la duda
   *  no llevan: ya están arriba, junto a la proyección. */
  value?: string;
  label?: string;
}

export function verdictFor(player: Player): Verdict {
  const games = player.perf.gamesPlayed ?? 0;

  if (games === 0) {
    return {
      headline: "Aún no ha jugado.",
      facts: [],
    };
  }

  const signals: Signal[] = [];
  const valuePct = percentileOf(player, "valueProjected");
  const projPct = percentileOf(player, "projectedFp");
  const minutesTrend = player.perf.minutesShareTrend ?? 0;
  const consistency = player.perf.consistency;
  const formDelta = player.perf.formDelta;

  /* ------------------------------------------------------------ disponibilidad */
  // Lo primero que cambia una decisión: el mejor jugador del mundo no suma nada
  // desde la grada. Las demás señales siguen, pero esta pesa más que todas.
  const level = player.availability?.level;
  if (level === "out") {
    signals.push({
      direction: -1,
      weight: 1.5,
      clause: "no juega esta jornada",
    });
  } else if (level === "doubt") {
    signals.push({
      direction: -1,
      weight: 0.7,
      clause: "en duda esta jornada",
    });
  }

  /* ------------------------------------------------- precio contra rendimiento */
  // De baja o en duda proyecta menos porque quizá no juegue: eso no dice si vale
  // lo que cuesta.
  if (valuePct !== null && !level) {
    if (valuePct >= 0.72) {
      signals.push({
        direction: 1,
        weight: 0.6 + (valuePct - 0.72) * 1.4,
        clause: "rinde más de lo que cuesta",
        value: `Top ${Math.max(1, Math.round((1 - valuePct) * 100))} %`,
        label: "en puntos por crédito",
      });
    } else if (valuePct <= 0.3) {
      signals.push({
        direction: -1,
        weight: 0.6 + (0.3 - valuePct) * 1.4,
        clause: "cuesta más de lo que rinde",
        value: num(player.valueProjected ?? player.valuePerCredit, 2),
        label: "puntos por crédito",
      });
    }
  }

  /* --------------------------------------------------------- volumen de puntos */
  if (projPct !== null && !level) {
    if (projPct >= 0.85) {
      signals.push({
        direction: 1,
        weight: 0.55,
        clause: "puntúa como los mejores de su puesto",
        value: `Top ${Math.max(1, Math.round((1 - projPct) * 100))} %`,
        label: "en puntos de su puesto",
      });
    } else if (projPct <= 0.2) {
      signals.push({
        direction: -1,
        weight: 0.35,
        clause: "puntúa poco para su puesto",
        value: num(player.projectedFp),
        label: "puntos, de los que menos",
      });
    }
  }

  /* ------------------------------------------------------------------- el rol */
  if (Math.abs(minutesTrend) >= 0.012) {
    const up = minutesTrend > 0;
    signals.push({
      direction: up ? 1 : -1,
      weight: 0.5 + Math.min(Math.abs(minutesTrend) * 12, 0.45),
      clause: up ? "cada vez juega más" : "cada vez juega menos",
      ...(typeof player.perf.minutesTrend === "number"
        ? { value: `${signed(player.perf.minutesTrend)} min`, label: "en los últimos 5" }
        : { value: `${signed(minutesTrend * 100, 1)} %`, label: "de los minutos del equipo" }),
    });
  }

  /* ------------------------------------------------------------------- regularidad */
  // Con uno o dos partidos la regularidad es 0 por definición: no se juzga.
  if (typeof consistency === "number" && games >= 3) {
    if (consistency >= 0.72) {
      signals.push({
        direction: 1,
        weight: 0.34,
        clause: "es regular",
        value: `±${num(player.perf.fpStd, 0)}`,
        label: "puntos entre partidos",
      });
    } else if (consistency <= 0.45) {
      signals.push({
        direction: -1,
        weight: 0.32,
        clause: "es irregular",
        value: `±${num(player.perf.fpStd, 0)}`,
        label: "puntos entre partidos",
      });
    }
  }

  /* ------------------------------------------------------------------- la racha */
  if (typeof formDelta === "number" && Math.abs(formDelta) >= 2.5) {
    const up = formDelta > 0;
    signals.push({
      direction: up ? 1 : -1,
      weight: 0.3,
      clause: up ? "llega en racha" : "llega frío",
      value: signed(formDelta),
      label: "puntos en los últimos 5",
    });
  }

  if (!signals.length) {
    return {
      headline: "Rinde lo que cuesta.",
      facts: [
        { value: num(player.perf.fpAvg), label: "puntos de media", up: null },
        { value: num(player.valueProjected ?? player.valuePerCredit, 2), label: "puntos por crédito", up: null },
      ],
    };
  }

  signals.sort((a, b) => b.weight - a.weight);
  const [first, second] = signals;

  // Dos señales que apuntan al mismo lado se suman ("y"); dos que se contradicen
  // se enfrentan ("pero"). Esa conjunción es la mitad del juicio.
  let headline = first.clause;
  if (second) {
    headline += second.direction === first.direction ? ` y ${second.clause}` : `, pero ${second.clause}`;
  }
  headline = `${headline.charAt(0).toUpperCase()}${headline.slice(1)}.`;

  return {
    headline,
    facts: signals
      .flatMap(({ value, label, direction }) => (value && label ? [{ value, label, up: direction === 1 }] : []))
      .slice(0, 3),
  };
}

/** Veredicto del entrenador: solo puntúa por el marcador, así que se juzga por el
 *  próximo partido. El balance y las opciones ya están en sus burbujas. */
export function coachVerdict(player: Player): Verdict {
  const next = player.schedule.next ?? null;
  if (!next) return { headline: "Sin partido a la vista.", facts: [] };
  const rival = clubName(next.opponent);
  if (next.winProb >= 0.6) return { headline: `Favorito ${next.home ? "en casa" : "fuera"} ante ${rival}: buena jornada.`, facts: [] };
  if (next.winProb < 0.4) return { headline: `Por detrás ante ${rival}: puede restar.`, facts: [] };
  return { headline: `Partido abierto ante ${rival}: puede sumar o restar.`, facts: [] };
}
