/** Flecha de bien o mal: siempre junto a una cifra o una palabra, nunca sola. */
export default function Arrow({ up }: { up: boolean }) {
  return (
    <svg className={`arrow ${up ? "is-up" : "is-down"}`} viewBox="0 0 10 10" width="10" height="10" aria-hidden>
      <path d={up ? "M5 1l4.5 8h-9z" : "M5 9L.5 1h9z"} fill="currentColor" />
    </svg>
  );
}
