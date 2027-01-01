/** Ancho de un texto en la fuente de cartel (Anton), en em y en mayúsculas.
 *  Sirve para que un apellido llene su hueco sin medirlo en el navegador:
 *  `font-size: calc(hueco / var(--ancho))`. */
export const POSTER_WIDTHS: Record<string, number> = { M: 0.75, W: 0.71, I: 0.23, E: 0.41, F: 0.4, L: 0.4, T: 0.4, Z: 0.41, " ": 0.23, "'": 0.21, "-": 0.31, ".": 0.23 };

/** El resto de letras. */
export const POSTER_LETTER = 0.49;

export function posterWidth(text: string): number {
  return [...text.toUpperCase()].reduce((total, letter) => total + (POSTER_WIDTHS[letter] ?? POSTER_LETTER), 0);
}
