import { ImageResponse } from "next/og";
import { readFileSync } from "node:fs";
import { join } from "node:path";

import { BRAND_RASTER } from "@/lib/brand";

/** Los iconos de la app instalada y el favicon.ico, generados en el build a
 *  partir del símbolo y de los colores de marca: si cambia la paleta, cambian
 *  solos y no hay PNG que rehacer a mano. */
export const dynamic = "force-static";
export const dynamicParams = false;

/** `scale`: cuánto ocupa el símbolo. En el recortable (maskable) Android puede
 *  quitar hasta un 10 % por cada lado, y el símbolo tiene que caber dentro. */
const ICONS: Record<string, { size: number; scale: number; round?: boolean }> = {
  "192.png": { size: 192, scale: 0.78, round: true },
  "512.png": { size: 512, scale: 0.78, round: true },
  "recortable-512.png": { size: 512, scale: 0.58 },
  "favicon.ico": { size: 48, scale: 0.9, round: true },
};

export function generateStaticParams() {
  return Object.keys(ICONS).map((nombre) => ({ nombre }));
}

const markSrc = `data:image/png;base64,${readFileSync(
  join(process.cwd(), "public/brand/mark-on-dark.png"),
).toString("base64")}`;

export async function GET(_: Request, { params }: { params: Promise<{ nombre: string }> }) {
  const { nombre } = await params;
  const { size, scale, round } = ICONS[nombre];
  const mark = Math.round(size * scale);
  const image = new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          background: BRAND_RASTER.bg,
          borderRadius: round ? size * 0.22 : 0,
        }}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={markSrc} width={mark} height={mark} alt="" />
      </div>
    ),
    { width: size, height: size },
  );
  const png = Buffer.from(await image.arrayBuffer());
  const ico = nombre.endsWith(".ico");
  return new Response(new Uint8Array(ico ? toIco(png, size) : png), {
    headers: { "Content-Type": ico ? "image/x-icon" : "image/png" },
  });
}

/** Un .ico es una cabecera de 22 bytes delante de un PNG. */
function toIco(png: Buffer, size: number): Buffer {
  const head = Buffer.alloc(22);
  head.writeUInt16LE(1, 2); // tipo: icono
  head.writeUInt16LE(1, 4); // una imagen
  head.writeUInt8(size, 6);
  head.writeUInt8(size, 7);
  head.writeUInt16LE(1, 10); // planos
  head.writeUInt16LE(32, 12); // bits por píxel
  head.writeUInt32LE(png.length, 14);
  head.writeUInt32LE(22, 18); // dónde empieza el PNG
  return Buffer.concat([head, png]);
}
