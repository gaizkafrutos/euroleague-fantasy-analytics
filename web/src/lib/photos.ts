/** Las tres medidas de la foto de un jugador. Todas salen de la misma descarga
 *  del pipeline (`efa/thumbs.py`) con el mismo nombre, así que de la miniatura
 *  se deducen las otras dos:
 *
 *  - `fotos/`    la foto entera a 96 px: avatares pequeños.
 *  - `cromos/`   la figura recortada a 220 px: cuadrículas y tiras.
 *  - `carteles/` la figura recortada a 480 px: un jugador a pantalla completa. */
export type PhotoSize = "cromos" | "carteles";

export function photo(thumb: string | null | undefined, size: PhotoSize): string | null {
  return thumb ? thumb.replace("/fotos/", `/${size}/`) : null;
}
