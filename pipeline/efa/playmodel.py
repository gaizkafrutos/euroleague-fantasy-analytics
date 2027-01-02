"""Probabilidad de jugar: resta el parte de lesiones, y no haber debutado nunca.

Hasta diciembre de 2026 la proyección de todo el mundo se multiplicaba por
(jugados + 2) / (partidos del club + 2). Eso trataba como medio lesionado a
quien acababa de fichar (los partidos de antes de llegar contaban como
ausencias) y seguía castigando semanas después a quien había vuelto de una
lesión. Ahora:

  - sin parte, la proyección cuenta ENTERA;
  - con parte manda el parte: baja 0, probable 0,75, y una duda, lo que han
    jugado las dudas que llevaban los mismos partidos fuera. Quien jugó el
    último acaba jugando la mitad de las veces; quien lleva tres o más sin
    jugar, una de cada cuatro.

Lo reciente no se pierde: `play_state` cuenta los partidos seguidos que lleva
cada uno sin jugar DESDE QUE DEBUTÓ, y la web lo enseña como aviso al lado de
la cifra, sin tocarla.

J6–J18 de la 2026-27, lo publicado frente a esta regla (3.935 casos): el error
cuadrático medio baja de 6,91 a 6,86 y el orden queda igual (0,569 y 0,571). El
sesgo pasa de −0,53 a +0,41: ahora sobra un poco, por quien se cae a última hora
sin salir en ningún parte.

La excepción es de enero de 2027: quien lleva tres o más partidos de su club en
el mercado y no ha debutado. Son canteranos inscritos para hacer bulto, no
fichajes: de 169 casos (J5–J20) jugaron nueve. Con la cifra entera proyectaban 5
puntos a 4 créditos y salían entre los mejores chollos del mercado. Hacia delante
(J7–J20), descontarlos baja el error cuadrático medio de 6,46 a 6,43 y sube el
orden de 0,601 a 0,608. Un fichaje recién llegado sigue contando entero.
"""
from __future__ import annotations

from collections.abc import Iterable, Mapping
from typing import Any

import pandas as pd

from efa.config import PLAY_PROB_REPORT

#: Parte de las dudas que juega, según los partidos seguidos que llevan sin
#: jugar (3 = 3 o más). Punto de partida: J2–J18 de la 2026-27.
DOUBT_BY_MISSED = {0: 0.50, 1: 0.45, 2: 0.30, 3: 0.20}
#: Colchón de cada tramo hacia ese punto de partida, en casos.
DOUBT_PRIOR = 10.0

#: Partidos de su club, ya en el mercado, a partir de los cuales no haber
#: debutado deja de ser "acaba de llegar".
UNDEBUTED_GAMES = 3
#: Parte de ellos que juega su siguiente partido: 9 de 169 en J5–J20.
UNDEBUTED_PROB = 0.05

STATE_COLUMNS = ["missed", "last5", "of5", "appearances", "games_since_debut"]


def play_state(history: pd.DataFrame, clubs: Mapping[str, str]) -> pd.DataFrame:
    """Apariciones recientes de cada jugador (`clubs`: person_code -> club).

    Solo entran los partidos de su club desde su primer partido jugado: los de
    antes de ficharlo no son ausencias. Si ha cambiado de club dentro de la
    liga, los del anterior cuentan hasta que se fue. Quien no ha debutado no
    sale en la tabla.
    """
    empty = pd.DataFrame(columns=STATE_COLUMNS, index=pd.Index([], name="person_code"))
    if history is None or history.empty or not clubs:
        return empty
    ordered = history.sort_values(["utc_date", "game_code"])
    order = {code: i for i, code in enumerate(dict.fromkeys(ordered["game_code"]))}
    schedule = {
        str(club): list(dict.fromkeys(part["game_code"]))
        for club, part in ordered.groupby("club_code", sort=False)
    }
    rows: dict[str, dict[str, int]] = {}
    for person, mine in ordered[ordered["played"]].groupby("person_code", sort=False):
        club = clubs.get(str(person))
        if club is None:
            continue
        played = set(mine["game_code"])
        here = mine.loc[mine["club_code"] == club, "game_code"]
        if len(here):
            start = order[here.iloc[0]]
            games = [g for g in mine.loc[mine["club_code"] != club, "game_code"] if order[g] < start]
            games += [g for g in schedule.get(str(club), []) if order[g] >= start]
        else:
            # Recién llegado de otro club de la liga: aún sin estrenarse aquí.
            games = list(mine["game_code"])
        flags = [g in played for g in games]
        missed = next((i for i, hit in enumerate(reversed(flags)) if hit), len(flags))
        rows[str(person)] = {
            "missed": missed,
            "last5": sum(flags[-5:]),
            "of5": min(len(flags), 5),
            "appearances": sum(flags),
            "games_since_debut": len(flags),
        }
    if not rows:
        return empty
    out = pd.DataFrame.from_dict(rows, orient="index")[STATE_COLUMNS]
    out.index.name = "person_code"
    return out


def waiting_debut(
    history: pd.DataFrame, clubs: Mapping[str, str], first_seen: Mapping[str, Any]
) -> dict[str, int]:
    """Partidos que ha jugado su club desde que cada uno está en el mercado, solo
    para quien no ha debutado (`first_seen`: person_code -> primera captura)."""
    if history is None or history.empty:
        return {}
    debuted = set(history.loc[history["played"], "person_code"].astype(str))
    games = history.drop_duplicates(["club_code", "game_code"])
    dates = pd.to_datetime(games["utc_date"], utc=True)
    out: dict[str, int] = {}
    for person, club in clubs.items():
        since = pd.to_datetime(first_seen.get(person), utc=True, errors="coerce")
        if person in debuted or pd.isna(since):
            continue
        out[person] = int(((games["club_code"] == club) & (dates > since)).sum())
    return out


def report_probability(level: str | None, missed: float | None, doubt: Mapping[Any, float] | None = None) -> float:
    """Probabilidad de jugar. Sin parte de lesiones (`level` vacío), 1."""
    if not level:
        return 1.0
    if level != "doubt" or missed is None or pd.isna(missed):
        return PLAY_PROB_REPORT[level]
    # Las claves vuelven como texto al leer el JSON del backtest.
    table = {int(key): float(value) for key, value in (doubt or DOUBT_BY_MISSED).items()}
    return table[min(int(missed), 3)]


# ---------------------------------------------------------------------------
# Ajuste con lo archivado
# ---------------------------------------------------------------------------
def doubt_rows(
    predictions: Iterable[Mapping[str, Any]], gamelog: pd.DataFrame, finished: set[int]
) -> pd.DataFrame:
    """Las dudas de cada jornada archivada: partidos que llevaban fuera y si jugaron."""
    rows = []
    for prediction in predictions:
        number = int(prediction["round"])
        doubts = {
            str(p["personCode"]): str(p.get("club"))
            for p in prediction["players"]
            if p.get("availability") == "doubt" and p.get("personCode") and not p.get("isCoach")
        }
        if number not in finished or not doubts:
            continue
        state = play_state(gamelog[gamelog["round"] < number], doubts)
        active = set(gamelog.loc[(gamelog["round"] == number) & gamelog["played"], "person_code"].astype(str))
        rows += [
            {"round": number, "missed": missed, "played": code in active}
            for code, missed in state["missed"].items()
        ]
    return pd.DataFrame(rows, columns=["round", "missed", "played"])


def fit_doubt(rows: pd.DataFrame) -> dict[int, float]:
    """Parte de las dudas que juega por partidos fuera, encogida hacia `DOUBT_BY_MISSED`."""
    out: dict[int, float] = {}
    for missed, base in DOUBT_BY_MISSED.items():
        part = rows.loc[rows["missed"].clip(upper=3) == missed, "played"]
        out[missed] = round((float(part.sum()) + DOUBT_PRIOR * base) / (len(part) + DOUBT_PRIOR), 3)
    return out
