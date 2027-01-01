"""Solo el parte de lesiones baja una proyección (efa.playmodel)."""
from __future__ import annotations

import pandas as pd
import pytest

from efa import playmodel
from efa.build import _apply_play_probability


def _log(rows):
    """(partido, club, jugador, minutos); 0 minutos = convocado sin jugar."""
    return pd.DataFrame(
        [
            {
                "game_code": game, "round": game, "utc_date": f"2026-10-{game:02d}T18:00:00Z",
                "club_code": club, "person_code": person, "minutes": float(minutes), "played": minutes > 0,
            }
            for game, club, person, minutes in rows
        ]
    )


def test_partidos_seguidos_sin_jugar():
    log = _log([(g, "BAR", "fijo", 28) for g in range(1, 7)] + [(g, "BAR", "caido", 10) for g in range(1, 5)])
    state = playmodel.play_state(log, {"fijo": "BAR", "caido": "BAR"})
    assert state.loc["fijo", ["missed", "last5", "of5"]].tolist() == [0, 5, 5]
    # Se perdió los dos últimos sin salir siquiera en el acta.
    assert state.loc["caido", ["missed", "last5", "of5"]].tolist() == [2, 3, 5]


def test_un_fichaje_no_arrastra_los_partidos_de_antes_de_llegar():
    rows = [(g, "BAR", "otro", 20) for g in range(1, 9)]
    state = playmodel.play_state(_log([*rows, (7, "BAR", "nuevo", 18), (8, "BAR", "nuevo", 22)]), {"nuevo": "BAR"})
    assert state.loc["nuevo", ["missed", "appearances", "games_since_debut"]].tolist() == [0, 2, 2]


def test_cambio_de_club_dentro_de_la_liga():
    rows = [(g, "ASV", "x", 20) for g in (1, 3, 5)] + [(g, "BAR", "otro", 20) for g in (2, 4, 6, 8)]
    state = playmodel.play_state(_log([*rows, (8, "BAR", "x", 18)]), {"x": "BAR"})
    assert state.loc["x", ["missed", "appearances", "games_since_debut"]].tolist() == [0, 4, 4]


def test_quien_no_ha_debutado_no_sale():
    assert "nadie" not in playmodel.play_state(_log([(1, "BAR", "otro", 20)]), {"nadie": "BAR"}).index


def test_quien_lleva_partidos_en_el_mercado_sin_debutar_casi_no_cuenta():
    log = _log([(g, "BAR", "fijo", 25) for g in range(1, 7)] + [(6, "ASV", "otro", 20)])
    clubs = {"fijo": "BAR", "canterano": "BAR", "fichaje": "BAR", "sin_fecha": "BAR"}
    seen = {"fijo": "2026-09-20", "canterano": "2026-09-20", "fichaje": "2026-10-04T20:00:00Z"}
    waiting = playmodel.waiting_debut(log, clubs, seen)
    # Solo cuentan los partidos de su club desde que está en el mercado.
    assert waiting == {"canterano": 6, "fichaje": 2}

    def record(code):
        return {"personCode": code, "projectedIfPlays": 5.0, "projectedFp": 5.0, "playProb": 1.0,
                "isCoach": False, "playForm": {"missed": None}, "availability": None}

    canterano, fichaje = records = [record("canterano"), record("fichaje")]
    _apply_play_probability(records, None, waiting)
    assert canterano["projectedFp"] == pytest.approx(0.25)
    assert canterano["projectedIfPlays"] == 5.0
    assert canterano["playForm"]["waiting"] == 6
    # El recién llegado sigue contando entero.
    assert fichaje["projectedFp"] == 5.0 and fichaje["playProb"] == 1.0


def test_sin_parte_la_valoracion_cuenta_entera():
    """El caso que lo motivó: fichajes de diciembre y vueltas de lesión salían
    con la proyección recortada sin estar en ninguna lista."""
    def record(level, missed):
        return {"projectedIfPlays": 12.0, "projectedFp": 12.0, "playProb": 1.0, "isCoach": False,
                "playForm": {"missed": missed}, "availability": {"level": level} if level else None}

    records = [record(None, 0), record(None, 4), record("out", 1), record("probable", 1), record("doubt", 0), record("doubt", 7)]
    _apply_play_probability(records)
    sano, vuelve, baja, probable, duda_reciente, duda_larga = (r["projectedFp"] for r in records)
    assert sano == vuelve == 12.0
    assert baja == 0.0
    assert probable == pytest.approx(9.0)
    assert probable > duda_reciente > duda_larga > 0


def test_tabla_de_dudas_encogida_y_legible_desde_json():
    rows = pd.DataFrame({"round": 5, "missed": [5] * 40, "played": [False] * 40})
    table = playmodel.fit_doubt(rows)
    assert table[0] == playmodel.DOUBT_BY_MISSED[0]  # sin casos, el punto de partida
    assert 0 < table[3] < playmodel.DOUBT_BY_MISSED[3]
    assert playmodel.report_probability("doubt", 9, {str(k): v for k, v in table.items()}) == table[3]
    assert playmodel.report_probability("doubt", None, table) == 0.2
    assert playmodel.report_probability(None, 9, table) == 1.0
