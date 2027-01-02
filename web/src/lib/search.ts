/** La búsqueda de la web, en un solo sitio.
 *
 *  Había cuatro (cabecera, Mi equipo, Comparar y Mercado) y cada una casaba a
 *  su manera: la del mercado no quitaba tildes y la de Comparar no sabía de
 *  apellidos. Aquí están las reglas; cada buscador pone su lista y lo que pasa
 *  al elegir.
 *
 *  Sin datos dentro a propósito: si este módulo importara `lib/data`, el JS de
 *  TODAS las páginas cargaría `players.json` entero.
 */
import { normalize } from "./format";

/** Con una letra sale medio mercado: se busca desde la segunda. */
export const MIN_QUERY = 2;

export interface SearchKey {
  name: string;
  club: string;
}

/** "Basketball", "Basket", "BC"… aparecen en media liga: si cuentan, «bask»
 *  devuelve Dubai Basketball antes que Baskonia. */
const CLUB_FILLER = new Set(["basketball", "basket", "bc", "fc", "kk", "bk", "sad", "club"]);

/** Letras que no se separan en letra + tilde y que aquí sí hay que igualar. */
const LETTERS: Record<string, string> = { đ: "d", ł: "l", ı: "i", ø: "o", ß: "ss", æ: "ae", œ: "oe" };

/** Lo que se compara: sin tildes, en minúscula, «A.J.» como «aj», «O'Shae»
 *  como «oshae» y el guion como espacio («Miller-McIntyre» sale por «mcint»). */
export function fold(raw: string): string {
  return normalize(raw)
    .replace(/[đłıøßæœ]/g, (letter) => LETTERS[letter] ?? letter)
    .replace(/[.'’`]/g, "")
    .replace(/[-–/]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

type Text = string | null | undefined;

/** Las dos cadenas contra las que se busca: cómo se llama y de qué club es. */
export function searchKey(names: Text[], clubs: Text[]): SearchKey {
  return {
    name: fold(names.filter(Boolean).join(" ")),
    club: fold(clubs.filter(Boolean).join(" "))
      .split(" ")
      .filter((word) => !CLUB_FILLER.has(word))
      .join(" "),
  };
}

/** Las palabras de la consulta. Las de relleno solo cuentan si no hay otra. */
function words(query: string): string[] {
  const all = fold(query).split(" ").filter(Boolean);
  const useful = all.filter((word) => !CLUB_FILLER.has(word));
  return useful.length ? useful : all;
}

export function isSearching(query: string): boolean {
  return fold(query).length >= MIN_QUERY;
}

/** 0 = empieza una palabra del nombre · 1 = del club · 2 = dentro del nombre ·
 *  null = no coincide. Dentro del club no cuenta: «vez» es Vezenkov, no los
 *  dieciocho del Crvena Zvezda. */
function wordRank(key: SearchKey, word: string): number | null {
  const starts = (text: string) => text.startsWith(word) || text.includes(` ${word}`);
  if (starts(key.name)) return 0;
  if (starts(key.club)) return 1;
  if (key.name.includes(word)) return 2;
  return null;
}

/** Tienen que casar todas las palabras («campazzo real»); manda la que peor lo
 *  hace. */
export function matchRank(key: SearchKey, query: string): number | null {
  let worst = 0;
  for (const word of words(query)) {
    const rank = wordRank(key, word);
    if (rank === null) return null;
    worst = Math.max(worst, rank);
  }
  return worst;
}

/** Primero cómo coincide (apellido antes que club) y, entre iguales, el orden
 *  en que venía la lista: quien llama la trae ya ordenada por lo que importa. */
export function search<T>(
  items: readonly T[],
  query: string,
  keyOf: (item: T) => SearchKey,
  limit = Number.POSITIVE_INFINITY,
): T[] {
  if (!isSearching(query)) return [];
  const hits: Array<{ item: T; rank: number; at: number }> = [];
  items.forEach((item, at) => {
    const rank = matchRank(keyOf(item), query);
    if (rank !== null) hits.push({ item, rank, at });
  });
  return hits
    .sort((a, b) => a.rank - b.rank || a.at - b.at)
    .slice(0, limit)
    .map((hit) => hit.item);
}

/** Una entrada del buscador de la cabecera. */
export interface SearchEntry {
  id: number;
  name: string;
  /** Destino; sin él, la ficha del jugador. Los equipos llevan el suyo. */
  href?: string;
  /** Segunda línea ya compuesta (club · puesto · precio). */
  meta: string;
  /** El nombre del mercado («M. Jaiteh») si no es el que se enseña. */
  alias?: string;
  /** Con qué más se encuentra: el club, en sus varias formas. */
  club: string;
}
