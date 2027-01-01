"""Lo que puntúan los que elegiría la web, decisión a decisión (efa.decisions)."""
from __future__ import annotations

import pandas as pd
import pytest

from efa.decisions import round_decisions, summarize


def _players(rows):
    return pd.DataFrame(
        rows, columns=["position", "price", "availability", "projectedFp", "meanPlay", "real", "riseProb", "change"]
    )


def test_solo_se_comparan_jugadores_intercambiables():
    players = _players([
        ("G", 8.0, None, 12, 9, 20, 0.1, -0.1),
        ("G", 8.5, None, 10, 11, 14, 0.5, 0.1),
        # Otro puesto, otro precio y una baja: no son alternativa de nadie.
        ("F", 8.2, None, 30, 30, 0, 0.5, 0.1),
        ("G", 15.0, None, 1, 1, 50, 0.5, 0.1),
        ("G", 8.1, "out", 0, 0, 0, 0.0, -0.1),
    ])
    sign = round_decisions(players)["sign"]
    # La web prefería al primero (+6); la media, al segundo (−6).
    assert sign == {"model": 6.0, "baseline": -6.0, "hit": 1.0}


def test_vender_mira_quien_baja_y_deja_fuera_el_suelo_de_precio():
    players = _players([
        ("G", 8.0, None, 1, 1, 0, 0.05, -0.1),
        ("G", 8.0, None, 1, 1, 0, 0.10, 0.0),
        ("F", 9.0, None, 1, 1, 0, 0.40, 0.2),
        ("F", 4.0, None, 1, 1, 0, 0.01, 0.0),
    ])
    assert round_decisions(players)["sell"] == {"low": [1, 2], "high": [0, 1]}


def test_entrenadores_y_resumen_con_intervalo():
    coaches = pd.DataFrame({
        "projectedFp": range(10), "mean": list(range(10))[::-1], "real": [10.0 * (i >= 5) for i in range(10)],
    })
    players = _players([("G", 8.0, None, i, i, i, 0.2, 0.0) for i in range(12)])
    one = round_decisions(players, coaches)
    assert one["coach"] == {"model": 10.0, "baseline": 0.0}
    total = summarize([one, one, one])
    assert total["rounds"] == 3
    assert total["coach"]["diff"] == total["coach"]["low"] == total["coach"]["high"] == 10.0
    assert total["coach"]["wins"] == 3
    assert total["captain"]["diff"] == pytest.approx(0.0)
    assert summarize([]) is None
