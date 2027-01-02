"use client";

/** Buscador de la cabecera: lleva a la ficha de un jugador o de un equipo. */
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";

import SearchBox from "@/components/search/SearchBox";
import { isSearching, search, searchKey, type SearchEntry } from "@/lib/search";

export default function PlayerSearch({ index }: { index: SearchEntry[] }) {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const searching = isSearching(query);

  // Las claves se calculan la primera vez que se busca, no en cada página.
  const keyed = useMemo(
    () =>
      searching
        ? index.map((entry) => ({ entry, key: searchKey([entry.name, entry.alias], [entry.club]) }))
        : [],
    [index, searching],
  );
  const results = useMemo(
    () => search(keyed, query, (row) => row.key, 8).map((row) => row.entry),
    [keyed, query],
  );

  return (
    <SearchBox
      label="Buscar jugador o equipo"
      placeholder="Buscar jugador"
      query={query}
      onQuery={setQuery}
      results={results}
      keyOf={(entry) => entry.id}
      desktop="popover"
      shortcut
      empty={searching ? `Nadie con «${query.trim()}».` : null}
      renderItem={(entry) => (
        <span className="sb-text">
          <b>{entry.name}</b>
          <span>{entry.meta}</span>
        </span>
      )}
      onPick={(entry) => {
        setQuery("");
        router.push(entry.href ?? `/jugador/${entry.id}`);
      }}
    />
  );
}
