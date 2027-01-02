/** La portada. El mercado vive en `/mercado`. */
import type { Viewport } from "next";

import Portada from "@/components/home/Portada";
import { BAR } from "@/lib/brand";

export const viewport: Viewport = { themeColor: BAR.home };

export default function HomePage() {
  return <Portada />;
}
