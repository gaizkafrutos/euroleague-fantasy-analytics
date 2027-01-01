/** La portada. El mercado vive en `/mercado`. */
import type { Viewport } from "next";

import Portada from "@/components/home/Portada";
import { BRAND_RASTER } from "@/lib/brand";

export const viewport: Viewport = { themeColor: BRAND_RASTER.bg };

export default function HomePage() {
  return <Portada />;
}
