/** Colores de marca para las imágenes que se generan en el servidor (tarjeta
 *  de compartir, iconos). Esas imágenes no leen los tokens CSS, así que aquí se
 *  repite la paleta. Si cambia en 01-tokens.css, se cambia aquí también. */
export const BRAND_RASTER = {
  bg: "#0a0a0b",
  ink: "#ffffff",
  ink2: "#d3d5da",
  ink3: "#a3a7af",
  brand: "#f47a2e",
} as const;

/* El símbolo compuesto (aro en tinta, barras en marca) está en
   public/brand/mark-on-dark.png. Se lee con una ruta literal en cada fichero:
   con una constante, el empaquetador no sabe qué fichero es y acaba metiendo
   el proyecto entero en el código del servidor. */
