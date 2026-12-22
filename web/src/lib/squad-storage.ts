/** La plantilla guardada en el navegador: la escriben la consola de Mi equipo y
 *  el botón "Fichar" del mercado y de las fichas. */

const SQUAD_KEY = "efa-squad";
const CHANGE_EVENT = "efa-squad-change";

export interface StoredSquad {
  ids: number[];
  coach: number | null;
}

export function readSquad(): StoredSquad {
  try {
    const raw = window.localStorage.getItem(SQUAD_KEY);
    if (!raw) return { ids: [], coach: null };
    const parsed = JSON.parse(raw) as StoredSquad | number[];
    // Versión anterior: un array de diez ids, sin entrenador.
    if (Array.isArray(parsed)) return { ids: parsed, coach: null };
    return { ids: parsed.ids ?? [], coach: parsed.coach ?? null };
  } catch {
    // Almacenamiento bloqueado o corrupto: se empieza de cero.
    return { ids: [], coach: null };
  }
}

export function writeSquad(value: StoredSquad): void {
  try {
    window.localStorage.setItem(SQUAD_KEY, JSON.stringify(value));
    window.dispatchEvent(new Event(CHANGE_EVENT));
  } catch {
    /* almacenamiento bloqueado: no se guarda */
  }
}

/** Avisa cuando cambia, en esta pestaña o en otra. Devuelve cómo darse de baja. */
export function onSquadChange(listener: () => void): () => void {
  window.addEventListener("storage", listener);
  window.addEventListener(CHANGE_EVENT, listener);
  return () => {
    window.removeEventListener("storage", listener);
    window.removeEventListener(CHANGE_EVENT, listener);
  };
}
