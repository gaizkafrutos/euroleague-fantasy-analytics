export const LAB_STORE = "efa-pruebas";

/** Antes de pintar: sin esto, cada página parpadeaba con lo de siempre. */
export const LAB_EARLY = `try{var c=JSON.parse(localStorage.getItem("${LAB_STORE}")||"{}").color;if(c)document.documentElement.dataset.color=c}catch{}`;
