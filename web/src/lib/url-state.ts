/** Cambia solo esas claves de la dirección (con `null` se quitan) y deja el
 *  resto. Sin navegar: los filtros se comparten y sobreviven al botón atrás. */
export function patchUrl(changes: Record<string, string | null>): void {
  const params = new URLSearchParams(window.location.search);
  for (const [key, value] of Object.entries(changes)) {
    if (value) params.set(key, value);
    else params.delete(key);
  }
  const search = params.toString().replaceAll("%2C", ",");
  const url = `${window.location.pathname}${search ? `?${search}` : ""}`;
  // Al montar no hay nada que escribir, y hacerlo borraba la marca que Next deja
  // en el historial: al volver atrás recargaba la página entera.
  if (url === window.location.pathname + window.location.search) return;
  window.history.replaceState(window.history.state, "", url);
}
