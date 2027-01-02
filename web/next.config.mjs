/** Cabeceras de seguridad. La web es estática y no carga nada de terceros
 *  salvo las fotos y escudos de los CDN oficiales, así que la política puede
 *  ser corta. `unsafe-inline` hace falta: Next incrusta el estado de cada
 *  página en scripts en línea y las páginas estáticas no pueden llevar nonce.
 *  En desarrollo no se aplica (la recarga en caliente usa eval y websockets). */
/** En las previsualizaciones de Vercel (las de cada PR) la plataforma inyecta
 *  su barra de comentarios desde vercel.live. Con la política de producción se
 *  quedaba bloqueada y dejaba un error en la consola de cada página. Se le abre
 *  la puerta solo ahí: en producción no se carga nada de terceros. */
const PREVIEW = process.env.VERCEL_ENV === "preview";
const allow = (...sources) => (PREVIEW ? ` ${sources.join(" ")}` : "");

const CSP = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${allow("https://vercel.live")}`,
  `style-src 'self' 'unsafe-inline'${allow("https://vercel.live")}`,
  `img-src 'self' data: blob: https://media-cdn.incrowdsports.com https://media-cdn.cortextech.io${allow("https://vercel.live", "https://vercel.com")}`,
  "media-src 'self'",
  `font-src 'self'${allow("https://vercel.live", "https://assets.vercel.com")}`,
  `connect-src 'self'${allow("https://vercel.live", "wss://ws-us3.pusher.com")}`,
  ...(PREVIEW ? ["frame-src https://vercel.live"] : []),
  "frame-ancestors 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "object-src 'none'",
].join("; ");

const SECURITY_HEADERS = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
  ...(process.env.NODE_ENV === "production" ? [{ key: "Content-Security-Policy", value: CSP }] : []),
];

/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  async headers() {
    return [
      { source: "/:path*", headers: SECURITY_HEADERS },
      // El vídeo de la portada no cambia sin cambiar de nombre: que la segunda
      // visita no lo vuelva a pedir.
      { source: "/portada/:file(mate-\\d+\\..*)", headers: [{ key: "Cache-Control", value: "public, max-age=31536000, immutable" }] },
    ];
  },
  // Los navegadores piden /favicon.ico sin que nadie se lo diga.
  async rewrites() {
    return [{ source: "/favicon.ico", destination: "/iconos/favicon.ico" }];
  },
  images: {
    // Los escudos y fotos vienen de los CDN oficiales de la EuroLeague.
    remotePatterns: [
      { protocol: "https", hostname: "media-cdn.incrowdsports.com" },
      { protocol: "https", hostname: "media-cdn.cortextech.io" },
    ],
    // Plan Hobby: 5K transformaciones/mes. Pocos anchos = pocas variantes por
    // imagen; los anchos son de los valores por defecto para reutilizar caché.
    imageSizes: [128, 256],
    deviceSizes: [384, 750],
    // Los CDN mandan max-age de 1 día y cada variante se re-transformaba a
    // diario. Las URLs llevan UUID (contenido inmutable): cachear 30 días.
    minimumCacheTTL: 60 * 60 * 24 * 30,
  },
};

export default nextConfig;
