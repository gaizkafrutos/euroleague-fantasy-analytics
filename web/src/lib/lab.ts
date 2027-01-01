export const LAB_STORE = "efa-pruebas";

/** Antes de pintar: sin esto, cada página parpadeaba con lo de siempre. */
export const LAB_EARLY = `try{Object.assign(document.documentElement.dataset,JSON.parse(localStorage.getItem("${LAB_STORE}")||"{}"))}catch{}`;
