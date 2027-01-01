/** Filas del comparador. SOLO servidor: importa `players.json`.
 *
 *  La página lleva en el HTML un índice mínimo para el buscador; las filas
 *  completas se sirven como JSON estático en `/comparar/datos` y el comparador
 *  las pide cuando hay alguien que comparar. Antes viajaban las 353 dentro del
 *  HTML (360 KB) aunque se miraran dos.
 */
import type { CompareIndexEntry, CompareRow, Contender, SuggestedDuel } from "@/components/compare/Comparator";

import { clubColor } from "./club-colors";
import { meta, players } from "./data";
import { surnameOf, toFicha } from "./ficha";
import { displayName } from "./format";
import { photo } from "./photos";

/** Los partidos que hay que llevar para recomendarlo, como en Mercado. */
const MIN_GAMES = Math.min(5, Math.max(1, meta.currentRound - 1));

const comparable = players.filter((player) => (player.price ?? 0) > 0 || player.projectedFp !== null);

export function compareIndex(): CompareIndexEntry[] {
  // Por proyección: entre los que casan, arriba el que más importa.
  return [...comparable]
    .sort((a, b) => (b.projectedFp ?? 0) - (a.projectedFp ?? 0))
    .map((player) => ({
      id: player.id,
      name: displayName(player),
      alias: player.marketName ?? undefined,
      club: player.clubShort ?? player.club ?? "",
      position: player.isCoach ? "E" : player.position,
      isCoach: player.isCoach,
      price: player.price,
      surname: surnameOf(player),
      code: player.club ?? "",
      photo: Boolean(player.thumb),
    }));
}

export function compareRows(): CompareRow[] {
  return comparable.map((player) => ({
    id: player.id,
    name: displayName(player),
    surname: surnameOf(player),
    club: player.clubShort ?? player.club ?? "",
    position: player.isCoach ? "E" : player.position,
    isCoach: player.isCoach,
    // La miniatura de /fotos (5 KB), no el PNG original del CDN (500-640 KB):
    // se pinta en un círculo de 44 px.
    image: player.thumb ?? player.image,
    poster: photo(player.thumb, "carteles"),
    card: photo(player.thumb, "cromos"),
    crest: player.clubCrestThumb ?? null,
    color: clubColor(player.club).bg,
    ink: clubColor(player.club).ink,
    extra: player.valueOverPrice ?? null,
    fit: toFicha(player, MIN_GAMES).fit,
    price: player.price,
    projectedFp: player.projectedFp,
    projectedIfPlays: player.projectedIfPlays ?? null,
    playProb: player.playProb ?? null,
    valueProjected: player.valueProjected ?? player.valuePerCredit,
    expectedMinutes: player.expectedMinutes ?? null,
    fpAvg: player.perf.fpAvg,
    lastFp: player.perf.lastFp,
    form: player.perf.form,
    consistency: player.perf.consistency,
    fpFloor: player.perf.fpFloor ?? null,
    fpCeiling: player.perf.fpCeiling ?? null,
    gamesPlayed: player.perf.gamesPlayed,
    startedRate: player.perf.startedRate,
    ptsAvg: player.perf.ptsAvg ?? null,
    rebAvg: player.perf.rebAvg ?? null,
    astAvg: player.perf.astAvg ?? null,
    pirAvg: player.perf.pirAvg ?? null,
    floor: player.outlook?.floor ?? null,
    ceiling: player.outlook?.ceiling ?? null,
    p90: player.outlook?.p90 ?? null,
    expectedChange: player.outlook?.expectedChange ?? null,
    riseProb: player.outlook?.riseProb ?? null,
    difficulty: player.schedule.difficulty,
    next: player.schedule.next ?? null,
    bargainScore: player.bargainScore,
    availability: player.availability?.label ?? null,
    out: player.availability?.level === "out",
  }));
}

/** Un duelo por puesto: entre los que más proyectan, los dos más igualados en
 *  precio y puntos. Son los que de verdad cuesta decidir. */
export function roundDuels(): SuggestedDuel[] {
  const rows = compareRows().filter((row) => row.fit && (row.projectedFp ?? 0) > 0 && row.card);
  return [
    ["G", "Bases"],
    ["F", "Aleros"],
    ["C", "Pívots"],
    ["E", "Entrenadores"],
  ].flatMap(([position, label]) => {
    const best = rows
      .filter((row) => row.position === position)
      .sort((a, b) => (b.projectedFp ?? 0) - (a.projectedFp ?? 0))
      .slice(0, 10);
    let pair: [CompareRow, CompareRow] | null = null;
    let least = Infinity;
    for (const [i, a] of best.entries()) {
      for (const b of best.slice(i + 1)) {
        if (a.club === b.club) continue;
        const apart = Math.abs((a.projectedFp ?? 0) - (b.projectedFp ?? 0)) + Math.abs((a.price ?? 0) - (b.price ?? 0)) + i * 0.3;
        if (apart < least) [pair, least] = [[a, b], apart];
      }
    }
    return pair ? [{ label, pair: [contender(pair[0]), contender(pair[1])] as [Contender, Contender] }] : [];
  });
}

function contender({ id, surname, card, crest, color, ink, projectedFp, price }: CompareRow): Contender {
  return { id, surname, card, crest, color, ink, projectedFp, price };
}
