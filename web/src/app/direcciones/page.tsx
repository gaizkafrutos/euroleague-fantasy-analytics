import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = { title: "Direcciones de diseño", robots: { index: false, follow: false } };

const DIRS = [
  ["medida", "A · La medida", "Todos los jugadores, de pie en la misma regla."],
  ["cartel", "B · La presentación", "Un jugador cada vez, a pantalla completa y con el color de su club."],
  ["periodico", "C · La crónica", "Primero la conclusión escrita. Una sola tinta, azul."],
];

export default function Page() {
  return (
    <section className="shell section">
      <h1>Tres direcciones para Mercado</h1>
      <p>Ábrelas en el móvil. Los datos son reales; fichar aquí no toca tu equipo.</p>
      {DIRS.map(([dir, titulo, texto]) => (
        <p key={dir}>
          <Link href={`/direcciones/${dir}`} style={{ display: "block", padding: "14px 0", fontSize: "1.25rem", fontWeight: 700 }}>{titulo}</Link>
          {texto}
        </p>
      ))}
    </section>
  );
}
