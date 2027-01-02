import { useEffect, type RefObject } from "react";

/** Ajusta un elemento fijo a la parte de la pantalla que se ve DE VERDAD.
 *
 *  En el iPhone, al abrir el teclado la página no encoge: se queda igual de
 *  alta, con la mitad de abajo tapada, y lo fijo se desplaza con ella.
 *  `visualViewport` es lo único que dice qué trozo queda a la vista. Se escribe
 *  en variables CSS y no en estado de React: el teclado manda un evento por
 *  fotograma mientras sube. */
export function useVisibleViewport(ref: RefObject<HTMLElement | null>, active: boolean) {
  useEffect(() => {
    const viewport = window.visualViewport;
    if (!active || !viewport) return;
    const fit = () => {
      ref.current?.style.setProperty("--visible-h", `${viewport.height}px`);
      ref.current?.style.setProperty("--visible-top", `${viewport.offsetTop}px`);
    };
    fit();
    viewport.addEventListener("resize", fit);
    viewport.addEventListener("scroll", fit);
    return () => {
      viewport.removeEventListener("resize", fit);
      viewport.removeEventListener("scroll", fit);
    };
  }, [ref, active]);
}
