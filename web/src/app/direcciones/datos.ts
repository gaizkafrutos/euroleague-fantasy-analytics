/** Datos de las tres direcciones de diseño (tarea 3). Carpeta de trabajo: se
 *  borra cuando haya una elegida. Las listas son las mismas que en Mercado. */
import { existsSync } from "node:fs";
import { join } from "node:path";

import { meta, players, pricedPlayers } from "@/lib/data";
import { displayName, percent, prettyName, signed, num } from "@/lib/format";
import { fixtureName } from "@/lib/projection";
import { isSignable } from "@/lib/squad";
import type { Player } from "@/lib/types";

/** Color del club y el del texto que va encima. */
const CLUB: Record<string, [string, string]> = {
  ASV: ["#23262b", "#fff"], BAR: ["#a50044", "#fff"], BAS: ["#8a1538", "#fff"], BES: ["#1b1b1d", "#fff"],
  DUB: ["#8a6a3b", "#fff"], HTA: ["#d3121f", "#fff"], IST: ["#0a3d91", "#fff"], MAD: ["#4b3f9e", "#fff"],
  MIL: ["#d0202e", "#fff"], MUN: ["#c8102e", "#fff"], OLY: ["#c4122f", "#fff"], PAM: ["#d9480f", "#fff"],
  PAN: ["#00693e", "#fff"], PAR: ["#1d1d1f", "#fff"], PRS: ["#1b2a6b", "#fff"], RED: ["#c9102b", "#fff"],
  TEL: ["#f2c21a", "#14181f"], ULK: ["#12275c", "#fff"], VIR: ["#141414", "#fff"], ZAL: ["#00733e", "#fff"],
};

export interface Fila {
  id: number;
  nombre: string;
  apellido: string;
  completo: string;
  club: string;
  clubCorto: string;
  puesto: string;
  dorsal: string;
  precio: number;
  puntos: number;
  /** Lo normal a su precio, en puntos. */
  normal: number | null;
  foto: string | null;
  mini: string | null;
  escudo: string | null;
  color: string;
  sobre: string;
  rival: string;
}

export interface Medido extends Fila {
  /** Lo que mide la columna, dónde cae la raya y la etiqueta de la diferencia. */
  valor: number;
  raya: number | null;
  sello: string;
}

export interface Decision {
  key: string;
  corto: string;
  titulo: string;
  /** La conclusión, con el primero de la lista. */
  frase: string;
  raya: string;
  unidad: string;
  filas: Medido[];
}

function fila(p: Player): Fila {
  const big = `/direcciones/${p.id}.webp`;
  const [color, sobre] = CLUB[p.club ?? ""] ?? ["#333", "#fff"];
  const completo = displayName(p);
  const apellido = prettyName((p.name ?? completo).split(",")[0]);
  const puntos = p.projectedFp ?? 0;
  return {
    id: p.id,
    nombre: completo.replace(apellido, "").trim(),
    apellido,
    completo,
    club: p.club ?? "",
    clubCorto: p.clubShort ?? p.club ?? "",
    puesto: p.isCoach ? "Entrenador" : (({ G: "Base", F: "Alero", C: "Pívot" } as Record<string, string>)[p.position ?? ""] ?? ""),
    dorsal: p.dorsal ?? "",
    precio: p.price ?? 0,
    puntos,
    normal: typeof p.valueOverPrice === "number" ? Math.max(0, puntos - p.valueOverPrice) : null,
    foto: existsSync(join(process.cwd(), "public", big)) ? big : null,
    mini: p.thumb ?? null,
    escudo: p.clubCrestThumb ?? null,
    color,
    sobre,
    rival: fixtureName(p.schedule.next),
  };
}

const ok = (p: Player) => isSignable(p) && p.availability?.level !== "doubt" && (p.perf.gamesPlayed ?? 0) >= 5;
const top = (list: Player[], key: (p: Player) => number, n = 6) => [...list].sort((a, b) => key(b) - key(a)).slice(0, n);

const U = pricedPlayers.filter(ok);
const entrenadores = players.filter((p) => p.isCoach && (p.price ?? 0) > 0 && p.schedule.next);
const proyecta = (p: Player) => p.projectedFp ?? 0;

const medir = (p: Player, raya: number | null, sello: string, valor = proyecta(p)): Medido => ({ ...fila(p), valor, raya, sello });

const fichar = top(U, (p) => p.bargainScore ?? 0).map((p) => medir(p, fila(p).normal, signed(p.valueOverPrice ?? 0)));
const capitan = top(U, proyecta).map((p) => medir(p, null, `${num(proyecta(p) * 2)} de capitán`));
const entrenador = top(entrenadores, proyecta).map((p) =>
  medir(p, fila(p).normal, `gana: ${percent(p.schedule.next?.winProb ?? null)}`),
);
const suben = top(U, (p) => p.outlook?.riseProb ?? 0).map((p) =>
  medir(p, p.outlook?.breakEven ?? null, `sube: ${percent(p.outlook?.riseProb ?? null)}`),
);
const minutos = top(U, (p) => p.perf.minutesShareTrend ?? 0).map((p) => {
  const ahora = p.perf.minutesRecent ?? p.perf.minutesAvg ?? 0;
  const mas = p.perf.minutesTrend ?? 0;
  return medir(p, ahora - mas, `${signed(mas)} min`, ahora);
});

export const decisiones: Decision[] = [
  {
    key: "fichar", corto: "Fichar", titulo: "A quién fichar", raya: "lo normal a su precio", unidad: "puntos",
    frase: `${fichar[0].completo} promete ${num(fichar[0].valor - (fichar[0].raya ?? 0))} puntos más de lo normal a su precio.`,
    filas: fichar,
  },
  {
    key: "capitan", corto: "Capitán", titulo: "A quién poner de capitán", raya: "", unidad: "puntos",
    frase: `${capitan[0].completo} es quien más proyecta: ${num(capitan[0].valor)} puntos, que de capitán cuentan doble.`,
    filas: capitan,
  },
  {
    key: "entrenador", corto: "Entrenador", titulo: "Qué entrenador elegir", raya: "lo normal a su precio", unidad: "puntos",
    frase: `${entrenador[0].completo} proyecta ${num(entrenador[0].valor)} puntos. Opciones de ganar a ${entrenador[0].rival.replace(/^(vs|@|en)\s*/i, "")}: ${entrenador[0].sello.slice(6)}.`,
    filas: entrenador,
  },
  {
    key: "suben", corto: "Suben", titulo: "Quién tiene más opciones de subir", raya: "lo que necesita para subir", unidad: "puntos",
    frase: `${suben[0].completo} necesita ${num(suben[0].raya ?? 0)} puntos para subir de precio y proyecta ${num(suben[0].valor)}.`,
    filas: suben,
  },
  {
    key: "minutos", corto: "Minutos", titulo: "Quién juega cada vez más", raya: "los minutos que jugaba antes", unidad: "minutos",
    frase: `${minutos[0].completo} juega ${num(minutos[0].valor, 0)} minutos en los últimos cinco partidos; antes, ${num(minutos[0].raya ?? 0, 0)}.`,
    filas: minutos,
  },
];

export const lista: Fila[] = top(pricedPlayers.filter((p) => isSignable(p)), proyecta, 80).map(fila);
export const jornada = meta.currentRound;
