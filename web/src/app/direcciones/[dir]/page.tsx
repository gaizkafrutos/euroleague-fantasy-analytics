import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { decisiones, jornada, lista } from "../datos";
import Cartel from "./Cartel";
import Medida from "./Medida";
import Portada from "./Periodico";
import { anton, serifa } from "./fuentes";

import "./direcciones.css";

export const metadata: Metadata = { title: "Dirección de diseño", robots: { index: false, follow: false } };
export const dynamicParams = false;
export const generateStaticParams = () => ["medida", "cartel", "periodico"].map((dir) => ({ dir }));

export default async function Page({ params }: { params: Promise<{ dir: string }> }) {
  const { dir } = await params;
  const datos = { decisiones, lista, jornada };
  return (
    <div className={`dir dir-${dir} ${anton.variable} ${serifa.variable}`}>
      {dir === "medida" ? <Medida {...datos} /> : dir === "cartel" ? <Cartel {...datos} /> : dir === "periodico" ? <Portada {...datos} /> : notFound()}
    </div>
  );
}
