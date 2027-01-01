/** La portada: qué hace HoopIQ y, al final, los tres nombres del día. Las cifras
 *  salen del snapshot en tiempo de build, como todo lo demás. */
import type { Viewport } from "next";

import Portada from "@/components/home/Portada";
import { BRAND_RASTER } from "@/lib/brand";
import { meta } from "@/lib/data";
import { delDia, jornada, jugadores } from "@/lib/deck";
import { num } from "@/lib/format";

export const viewport: Viewport = { themeColor: BRAND_RASTER.bg };

export default function HomePage() {
  return (
    <Portada
      budget={num(meta.budget, 0)}
      games={meta.performanceSource.games}
      isBaseline={meta.performanceSource.isBaseline}
      players={jugadores.length}
      snapshots={meta.priceSnapshots}
      round={jornada}
      {...delDia}
    />
  );
}
