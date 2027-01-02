"""Foto oficial de los entrenadores.

La API de la EuroLeague trae la de los jugadores, pero la de los entrenadores
llega vacía. Está en la web oficial: la plantilla de cada club los enseña con
el mismo código de persona que usa la API, así que no hay que cruzar nombres.

Son veinte páginas: se piden cada dos semanas, o cada tres días si a alguno le
falta la foto (un entrenador recién llegado tarda en tenerla). Si la página
cambia o no responde, se queda lo guardado y la web enseña el escudo.
"""
from __future__ import annotations

import datetime as dt
import html
import json
import logging
import re
import time
from collections.abc import Callable
from typing import Any

import requests

from efa.config import OFFICIAL_SITE, SEASON_CODE, season_dir

log = logging.getLogger(__name__)

FILE = "coach_photos.json"
RECHECK_ALL = dt.timedelta(days=14)
RECHECK_MISSING = dt.timedelta(days=3)
#: Solo fotos del servidor de medios de la EuroLeague.
PHOTO_HOST = "https://dynamic-crop-cdn.scoreplay.io/"

_ROSTER = re.compile(r'href="(/en/teams/[a-z0-9-]+/roster)"')
_CARD = re.compile(r'(?=data-testid="page-team__card-[A-Z0-9]+" data-type=")')
_CODE = re.compile(r'data-testid="page-team__card-([A-Z0-9]+)" data-type="coach"')
_PHOTO = re.compile(r'<img[^>]+?src="([^"]+)"')

Fetch = Callable[[str], str]


def _fetch(url: str) -> str:
    response = requests.get(
        url,
        timeout=40,
        headers={"User-Agent": "euroleague-fantasy-analytics/1.0 (personal, non-commercial)"},
    )
    response.raise_for_status()
    return response.text


def parse_roster(page: str) -> dict[str, str]:
    """{código de persona: foto} de los técnicos de una plantilla."""
    photos: dict[str, str] = {}
    for card in _CARD.split(page):
        code = _CODE.match(card)
        photo = _PHOTO.search(card) if code else None
        if not code or not photo:
            continue
        url = html.unescape(photo.group(1)).split("?")[0]
        if url.startswith(PHOTO_HOST):
            photos[code.group(1)] = f"{url}?w=750&fmt=webp"
    return photos


def load_coach_photos(season_code: str = SEASON_CODE) -> dict[str, str]:
    path = season_dir(season_code) / FILE
    return json.loads(path.read_text(encoding="utf-8"))["photos"] if path.exists() else {}


def ingest_coach_photos(
    coaches: list[dict[str, Any]],
    season_code: str = SEASON_CODE,
    *,
    fetch: Fetch = _fetch,
    now: dt.datetime | None = None,
    pause: float = 1.0,
) -> dict[str, int]:
    """Actualiza las fotos de `coaches` (el censo de la API) si toca."""
    path = season_dir(season_code) / FILE
    saved = json.loads(path.read_text(encoding="utf-8")) if path.exists() else {"photos": {}}
    now = now or dt.datetime.now(dt.UTC)
    wanted = {str(c["person"]["code"]) for c in coaches if c.get("active") and (c.get("person") or {}).get("code")}
    missing = wanted - set(saved["photos"])
    if "checkedAt" in saved:
        age = now - dt.datetime.fromisoformat(saved["checkedAt"])
        if age < (RECHECK_MISSING if missing else RECHECK_ALL):
            return {"photos": len(saved["photos"]), "fetched": 0}

    found: dict[str, str] = {}
    pages = sorted(set(_ROSTER.findall(fetch(f"{OFFICIAL_SITE}/en/teams/euroleague"))))
    for page in pages:
        try:
            found.update(parse_roster(fetch(OFFICIAL_SITE + page)))
        except requests.RequestException as exc:
            log.warning("Plantilla %s sin leer: %s", page, exc)
        time.sleep(pause)
    if not found:
        log.warning("La web oficial no da fotos de entrenadores: se quedan las guardadas.")

    photos = {code: url for code, url in {**saved["photos"], **found}.items() if code in wanted}
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(
        json.dumps({"checkedAt": now.isoformat(timespec="seconds"), "photos": dict(sorted(photos.items()))}, indent=1) + "\n",
        encoding="utf-8",
    )
    return {"photos": len(photos), "fetched": len(pages)}
