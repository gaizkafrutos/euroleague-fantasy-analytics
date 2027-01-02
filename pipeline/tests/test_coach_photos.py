"""Fotos de entrenadores: qué se lee de la web oficial y cuándo se vuelve a pedir."""
from __future__ import annotations

import datetime as dt

import pytest

from efa.ingest import coach_photos
from efa.ingest.coach_photos import ingest_coach_photos, load_coach_photos, parse_roster

CDN = "https://dynamic-crop-cdn.scoreplay.io/459"
PAGE = f"""
<div data-testid="page-team__card-011111" data-type="player"><img src="{CDN}/jugador.png?w=750&amp;fmt=webp"></div>
<div data-testid="page-team__card-WBC" data-type="coach"><div data-testid="page-team__card-WBC__body">
  <img src="{CDN}/wbc.png?w=750&amp;fmt=webp" srcSet="x 96w"></div></div>
<div data-testid="page-team__card-AJV" data-type="coach"><p>sin foto</p></div>
<div data-testid="page-team__card-ZZZ" data-type="coach"><img src="https://otro.sitio/zzz.png"></div>
"""
COACHES = [
    {"active": True, "person": {"code": "WBC"}},
    {"active": True, "person": {"code": "AJV"}},
    {"active": False, "person": {"code": "OLD"}},
]
DAY = dt.datetime(2027, 1, 1, tzinfo=dt.UTC)


@pytest.fixture
def site(tmp_path, monkeypatch):
    monkeypatch.setattr(coach_photos, "season_dir", lambda season: tmp_path)
    calls: list[str] = []

    def fetch(url: str) -> str:
        calls.append(url)
        return '<a href="/en/teams/panathinaikos-athens/roster">' if url.endswith("/euroleague") else PAGE

    return fetch, calls


def test_solo_tecnicos_con_foto_del_servidor_oficial():
    assert parse_roster(PAGE) == {"WBC": f"{CDN}/wbc.png?w=750&fmt=webp"}


def test_se_guarda_y_no_se_vuelve_a_pedir_cada_dos_horas(site):
    fetch, calls = site
    ingest_coach_photos(COACHES, fetch=fetch, now=DAY, pause=0)
    assert load_coach_photos() == {"WBC": f"{CDN}/wbc.png?w=750&fmt=webp"}
    assert len(calls) == 2
    ingest_coach_photos(COACHES, fetch=fetch, now=DAY + dt.timedelta(hours=2), pause=0)
    assert len(calls) == 2
    # A uno le falta: se mira otra vez a los tres días, no a las dos semanas.
    ingest_coach_photos(COACHES, fetch=fetch, now=DAY + dt.timedelta(days=3), pause=0)
    assert len(calls) == 4


def test_si_la_pagina_cambia_se_queda_lo_guardado(site):
    fetch, _ = site
    ingest_coach_photos(COACHES, fetch=fetch, now=DAY, pause=0)
    ingest_coach_photos(COACHES, fetch=lambda url: "<html></html>", now=DAY + dt.timedelta(days=20), pause=0)
    assert "WBC" in load_coach_photos()
