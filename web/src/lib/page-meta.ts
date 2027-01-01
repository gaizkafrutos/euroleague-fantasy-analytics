import type { Metadata } from "next";

/** Título, descripción y tarjeta de compartir de una página, de una vez.
 *
 *  Next no completa la tarjeta con el título de la página: sin esto, pegar en
 *  WhatsApp la ficha de un jugador enseñaba el título genérico de la web. Y al
 *  declarar una tarjeta propia deja de heredar la imagen, así que va aquí. */
export function pageMeta(title: string, description: string): Metadata {
  const card = {
    title: `${title} · HoopIQ`,
    description,
    images: [{ url: "/opengraph-image", width: 1200, height: 630, alt: "HoopIQ" }],
  };
  return {
    title,
    description,
    openGraph: { ...card, type: "website", locale: "es_ES", siteName: "HoopIQ" },
    twitter: { ...card, card: "summary_large_image" },
  };
}
