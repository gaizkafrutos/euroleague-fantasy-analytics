"""¿En qué decisiones ayuda lo que publica la web?

El error medio no contesta a eso: con resultados tan asimétricos (muchos ceros y
pocas noches de 30), una fórmula que se queda corta a propósito falla menos y no
elige mejor. Aquí se mide cada decisión por lo que puntuaron los elegidos:

  sign     fichar: entre dos jugadores del mismo puesto y precio parecido, los
           puntos que saca el que prefiere la web al descartado;
  captain  capitán: media real de los cinco que más proyectan;
  coach    entrenador: lo mismo con los banquillos;
  sell     vender: cuántos bajan de precio entre los que la web da por perdidos
           y entre los que más opciones tienen de subir.

La referencia es lo que haría cualquiera sin modelo: la media de la temporada
(por la misma probabilidad de jugar, en los jugadores).
"""
from __future__ import annotations

from typing import Any

import numpy as np
import pandas as pd

#: Dos jugadores "se pueden cambiar" si son del mismo puesto y cuestan parecido.
PRICE_GAP = 1.0
#: Por debajo están los que no juegan: compararlos no es una decisión de nadie.
MIN_PRICE = 5.0
TOP = 5
#: Probabilidad de subir por debajo y por encima de la que se miran las bajadas.
SELL_LOW, SELL_HIGH = 0.15, 0.35
#: Una décima menos ya es bajar; el margen es por los decimales.
PRICE_MOVE = 0.04

SAMPLES = 2000
SEED = 20270101


def _pairs(frame: pd.DataFrame, columns: tuple[str, str]) -> dict[str, float] | None:
    """Puntos de diferencia entre el preferido y el descartado, por columna."""
    data = frame[(frame["price"] >= MIN_PRICE) & (frame["availability"] != "out")]
    if len(data) < 2:
        return None
    first, second = np.triu_indices(len(data), 1)
    position, price = data["position"].to_numpy(), data["price"].to_numpy(dtype=float)
    swap = (position[first] == position[second]) & (np.abs(price[first] - price[second]) <= PRICE_GAP)
    first, second = first[swap], second[swap]
    if not len(first):
        return None
    real = data["real"].to_numpy(dtype=float)
    gap = real[first] - real[second]
    model, base = (data[c].to_numpy(dtype=float) for c in columns)
    chosen = np.sign(model[first] - model[second])
    decided = (chosen != 0) & (gap != 0)
    return {
        "model": float((gap * chosen).mean()),
        "baseline": float((gap * np.sign(base[first] - base[second])).mean()),
        "hit": float((np.sign(gap[decided]) == chosen[decided]).mean()) if decided.any() else float("nan"),
    }


def _top(frame: pd.DataFrame, columns: tuple[str, str]) -> dict[str, float] | None:
    data = frame.dropna(subset=[*columns, "real"])
    if len(data) < 2 * TOP:
        return None
    return {
        key: float(data.nlargest(TOP, column)["real"].mean())
        for key, column in zip(("model", "baseline"), columns, strict=True)
    }


def round_decisions(players: pd.DataFrame, coaches: pd.DataFrame | None = None) -> dict[str, Any]:
    """Las cuatro decisiones de una jornada.

    `players`: position, price, availability, projectedFp, meanPlay, real y, si
    se conocen, riseProb y change. `coaches`: projectedFp, mean y real.
    """
    data = players.assign(price=pd.to_numeric(players["price"], errors="coerce")).dropna(
        subset=["price", "projectedFp", "meanPlay"]
    )
    out: dict[str, Any] = {
        "sign": _pairs(data, ("projectedFp", "meanPlay")),
        "captain": _top(data, ("projectedFp", "meanPlay")),
        "coach": _top(coaches, ("projectedFp", "mean")) if coaches is not None and len(coaches) else None,
    }
    if {"riseProb", "change"} <= set(data.columns):
        # En el suelo de 4 créditos no se puede bajar; de una baja ya se sabe.
        moves = data[(data["price"] > 4.0) & (data["availability"] != "out")].dropna(subset=["riseProb", "change"])
        fell = moves["change"] < -PRICE_MOVE
        low, high = moves["riseProb"] < SELL_LOW, moves["riseProb"] >= SELL_HIGH
        out["sell"] = {
            "low": [int(fell[low].sum()), int(low.sum())],
            "high": [int(fell[high].sum()), int(high.sum())],
        }
    return out


def summarize(rounds: list[dict[str, Any]]) -> dict[str, Any] | None:
    """Todas las jornadas juntas, con el intervalo del 95 % de la ventaja.

    Se remuestrean JORNADAS: lo que pasa en una misma noche no es independiente.
    """
    if not rounds:
        return None
    rng = np.random.default_rng(SEED)
    out: dict[str, Any] = {"rounds": len(rounds)}
    for key in ("sign", "captain", "coach"):
        rows = [r[key] for r in rounds if r.get(key)]
        if len(rows) < 3:
            continue
        model, base = (np.array([row[side] for row in rows]) for side in ("model", "baseline"))
        gap = model - base
        picks = rng.integers(0, len(gap), (SAMPLES, len(gap)))
        low, high = np.percentile(gap[picks].mean(axis=1), [2.5, 97.5])
        out[key] = {
            "rounds": len(rows),
            "model": round(float(model.mean()), 2),
            "baseline": round(float(base.mean()), 2),
            "diff": round(float(gap.mean()), 2),
            "low": round(float(low), 2),
            "high": round(float(high), 2),
            "wins": int((gap > 0).sum()),
        }
        hits = [row["hit"] for row in rows if "hit" in row and not np.isnan(row["hit"])]
        if hits:
            out[key]["hit"] = round(float(np.mean(hits)), 3)
    sells = [r["sell"] for r in rounds if r.get("sell")]
    if sells:
        out["sell"] = {}
        for side in ("low", "high"):
            fell, total = (sum(s[side][i] for s in sells) for i in (0, 1))
            if total:
                out["sell"][side] = {"n": total, "fell": round(fell / total, 3)}
    return out
