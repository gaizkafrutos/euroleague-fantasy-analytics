"""La comprobación de la fórmula contra el juego: qué cuenta como cuadrar."""
import json

import pandas as pd

from efa import verify


def _frames(market_pf: float, fouls: list[int]):
    market = pd.DataFrame(
        [{"fantaking_id": 1, "fpt": 10.0, "pts": 10.0, "pf": market_pf}]
    )
    crosswalk = pd.DataFrame([{"fantaking_id": 1, "person_code": "A", "club_code": "X"}])
    gamelog = pd.DataFrame(
        [
            {"person_code": "A", "played": True, "points": 10.0, "fouls_committed": f}
            for f in fouls
        ]
    )
    return market, crosswalk, gamelog


def test_un_redondeo_de_la_media_no_es_un_descuadre():
    # 7 faltas en 3 partidos: 2,333 de media, que el juego enseña como 2,3.
    market, crosswalk, gamelog = _frames(2.3, [2, 2, 3])
    assert verify._actions(market, crosswalk, gamelog)["pf"]["playersOff"] == 0
    assert verify._foul_gap(market, crosswalk, gamelog) == {"players": 0, "fouls": 0}


def test_una_falta_que_el_juego_no_conto_se_cuenta_aparte():
    # El acta dice 3+3+3 = 9; el juego, 2,7 de media (8 en total): una menos.
    market, crosswalk, gamelog = _frames(2.7, [3, 3, 3])
    assert verify._actions(market, crosswalk, gamelog)["pf"]["playersOff"] == 1
    assert verify._foul_gap(market, crosswalk, gamelog) == {"players": 1, "fouls": 1}


def test_faltas_de_mas_en_el_juego_no_son_el_hueco_conocido():
    market, crosswalk, gamelog = _frames(3.3, [3, 3, 3])
    assert verify._foul_gap(market, crosswalk, gamelog)["players"] == 0


def test_el_resumen_se_guarda_sin_la_lista_de_casos(tmp_path, monkeypatch):
    monkeypatch.setattr(verify, "PROCESSED_DIR", tmp_path)
    verify.save_report({"ok": True, "skipped": False, "players": 10, "exact": 9, "worstMatches": [1, 2]})
    saved = json.loads((tmp_path / verify.REPORT_NAME).read_text(encoding="utf-8"))
    assert saved["exact"] == 9 and "worstMatches" not in saved
    assert verify.load_report()["players"] == 10


def test_una_comprobacion_saltada_no_pisa_la_anterior(tmp_path, monkeypatch):
    monkeypatch.setattr(verify, "PROCESSED_DIR", tmp_path)
    verify.save_report({"ok": True, "skipped": False, "players": 10})
    verify.save_report({"ok": False, "skipped": True, "reason": "sin captura"})
    assert verify.load_report()["players"] == 10


def test_los_clubes_que_acaban_de_jugar_se_dejan_para_la_siguiente_captura():
    """El juego puntúa en directo y el acta oficial sale al acabar: con la
    captura pegada a los partidos, las dos fuentes no hablan de lo mismo."""

    def game(date, local, road, played=True):
        return {"utcDate": date, "played": played, "local": {"club": {"code": local}}, "road": {"club": {"code": road}}}

    games = [
        game("2026-11-06T19:30:00Z", "VIR", "DUB"),
        game("2026-11-11T19:45:00Z", "PAR", "BAS"),
        game("2026-11-12T19:05:00Z", "TEL", "HTA"),
        # En juego al capturar: la API aún no lo da por jugado, el juego ya puntúa.
        game("2026-11-12T20:00:00Z", "MAD", "RED", played=False),
        game("2026-11-13T19:30:00Z", "ASV", "BES", played=False),
    ]
    # A las 21:57 del 12: los de esta noche (acabado o en juego) no se comparan;
    # los de ayer (26 h antes) sí, y los de mañana no han empezado.
    assert verify.clubs_settling(games, "2026-11-12T21:57:54Z") == {"TEL", "HTA", "MAD", "RED"}
    # A las 00:50 del 12, cinco horas después de los partidos del 11.
    assert verify.clubs_settling(games, "2026-11-12T00:50:28Z") == {"PAR", "BAS"}
    assert verify.clubs_settling(games, "2026-11-10T09:00:00Z") == set()
    assert verify.clubs_settling([], "2026-11-12T21:57:54Z") == set()
    assert verify.clubs_settling(games, None) == set()


def test_la_media_de_un_entrenador_que_acaba_en_cinco_cuadra(monkeypatch):
    """3,25 de media: el juego enseña 3,3 y `round` de Python daba 3,2. En la J20
    eran siete entrenadores a la vez y la web decía que había cambiado el baremo."""
    log = pd.DataFrame({"club_code": ["X"] * 4, "person_code": ["E"] * 4, "fantasy_points": [10, 10, -5, -2]})
    monkeypatch.setattr(verify, "load_reference", lambda code: {"games": []})
    monkeypatch.setattr(verify, "season_boxscores", lambda code: {})
    monkeypatch.setattr(verify, "build_coach_gamelog", lambda boxes, games: log)
    crosswalk = pd.DataFrame([{"fantaking_id": 1, "person_code": "E", "club_code": "X"}])

    def error(fpt):
        return verify._coaches(pd.DataFrame([{"fantaking_id": 1, "fpt": fpt}]), crosswalk)["maxAbsError"]

    assert error(3.3) <= verify.COACH_ROUNDING
    assert error(3.2) <= verify.COACH_ROUNDING
    # Una décima de verdad sí es un descuadre.
    assert error(3.4) > verify.COACH_ROUNDING


def _verification(monkeypatch, offsets):
    """`run_verification` con 40 jugadores cuya media se aparta `offsets` de la del juego."""
    n = len(offsets)
    fpt = [5.0 + i % 20 for i in range(n)]
    ids = list(range(n))
    market = pd.DataFrame({
        "fantaking_id": ids, "name": "x", "team": "X", "fpt": fpt,
        "captured_at": pd.Timestamp("2027-01-01", tz="UTC"),
    })
    performance = pd.DataFrame({
        "person_code": [str(i) for i in ids], "fp_avg": [a + b for a, b in zip(fpt, offsets, strict=True)],
        "games_played": 20,
    })
    crosswalk = pd.DataFrame({"fantaking_id": ids, "person_code": [str(i) for i in ids], "club_code": "X"})
    log = pd.DataFrame({"person_code": ["0"], "played": [True]})
    monkeypatch.setattr(verify, "load_reference", lambda code: {"games": []})
    monkeypatch.setattr(verify, "latest_snapshot", lambda: market)
    monkeypatch.setattr(verify, "resolve_gamelog", lambda ref: (log, {}))
    monkeypatch.setattr(verify, "player_performance", lambda g: performance)
    monkeypatch.setattr(verify, "build_crosswalk", lambda m, r: crosswalk)
    monkeypatch.setattr(verify, "_coaches", lambda m, c: None)
    return verify.run_verification()


def test_faltas_sueltas_no_son_un_cambio_de_baremo(monkeypatch):
    # Uno de cada cuatro, con una décima de media de diferencia: no cuadran al
    # decimal, pero nadie diría que el baremo es otro.
    result = _verification(monkeypatch, [0.1 if i % 4 == 0 else 0.0 for i in range(40)])
    assert result["exactShare"] == 0.75 and result["closeShare"] == 1.0
    assert result["ok"]


def test_un_cambio_de_baremo_salta(monkeypatch):
    # Un punto más por tapón: a tres de cada diez les sube la media dos décimas.
    result = _verification(monkeypatch, [0.2 if i % 10 < 3 else 0.0 for i in range(40)])
    assert result["meanAbsoluteError"] <= verify.MAX_MEAN_ABS_ERROR
    assert not result["ok"]
