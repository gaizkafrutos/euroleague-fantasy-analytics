import type { Metadata } from "next";

import Escenario from "./Escenario";
import { entrenadores, jornada, jugadores } from "@/lib/deck";

import "./escenario.css";

export const metadata: Metadata = { title: "Mercado, prueba de diseño", robots: { index: false, follow: false } };

export default function Page() {
  return <Escenario jugadores={jugadores} entrenadores={entrenadores} jornada={jornada} />;
}
