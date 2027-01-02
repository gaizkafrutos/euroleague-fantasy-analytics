/** Colores de marca para las imágenes que se generan en el servidor (tarjeta
 *  de compartir, iconos). Esas imágenes no leen los tokens CSS, así que aquí se
 *  repite el azul de `--brand`. Si cambia en 01-tokens.css, `npm test` avisa. */
export const BRAND_RASTER = {
  bg: "#1543d6",
  ink: "#ffffff",
  ink2: "#dbe5fb",
  ink3: "#c0d0f0",
  /** Las barras del símbolo y el «IQ», sobre el azul. */
  brand: "#c2d4ff",
} as const;

/** La barra del navegador: `--bg`, y `--noche` en la portada, que va sobre el vídeo. */
export const BAR = { page: "#ffffff", home: "#0a1938" } as const;

/* El símbolo para fondo azul está en public/brand/mark-on-blue.png. Se lee con
   una ruta literal en cada fichero: con una constante, el empaquetador no sabe
   qué fichero es y acaba metiendo el proyecto entero en el código del servidor. */
