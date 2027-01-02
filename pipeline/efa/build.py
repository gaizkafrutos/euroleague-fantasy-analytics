"""Ensamblado final: de datos crudos a los JSON que consume la web.

Salidas en `web/src/data/`:

  players.json   una fila por jugador, con precio, rendimiento y señales
  teams.json     clubes, rating y dificultad de calendario
  lineup.json    plantilla óptima para el presupuesto inicial
  meta.json      estado de los datos: frescura, cobertura, avisos
  matching.json  informe del cruce de identidades (transparencia)

La web importa estos ficheros en build time, así que no hay backend que
mantener ni base de datos que se duerma: el commit del pipeline es el deploy.
"""
from __future__ import annotations

import csv
import json
import logging
import math
from datetime import datetime, timezone
from typing import Any

import numpy as np
import pandas as pd

from efa import matchmodel, playmodel
from efa.advanced_build import apply_advanced
from efa.config import (
    CLUB_COLORS_PATH,
    CROSSWALK_PATH,
    PLAY_PROB_REPORT,
    PLAYER_OVERRIDES_PATH,
    PRIOR_SEASON_CODE,
    PRIOR_WEIGHT_GAMES,
    ROSTER_BUDGET,
    SEASON_CODE,
    UNMATCHED_REPORT_PATH,
    WEB_DATA_DIR,
    ensure_dirs,
    use_prior_season,
)
from efa.context import player_positions, season_boxscores, season_gamelog, season_label
from efa.demo import has_demo_data
from efa.gamelogs import build_coach_gamelog, build_gamelog, team_minutes_share
from efa.ingest.coach_photos import load_coach_photos
from efa.ingest.official import load_archive_people, load_reference
from efa.ingest.prices import last_check, latest_snapshot, load_snapshots
from efa.ingest.roster import current_round
from efa.matching import OfficialPlayer, PlayerMatcher, build_club_alias_map
from efa.metrics import (
    bargain_score,
    player_performance,
    price_history,
    project_fantasy_points,
    recent_series,
    schedule_difficulty,
    team_box_stats,
    team_strength,
    value_metrics,
)
from efa.optimizer import Candidate, normalize_position, optimize
from efa.projection import calibrate, production_projection
from efa.published import archive_predictions
from efa.thumbs import apply_thumbs

log = logging.getLogger(__name__)


# ---------------------------------------------------------------------------
# Utilidades de serialización
# ---------------------------------------------------------------------------
def clean(value: Any) -> Any:
    """Convierte NaN/NaT/numpy a algo que `json.dumps` acepte."""
    if value is None:
        return None
    if isinstance(value, (np.integer,)):
        return int(value)
    if isinstance(value, (np.floating, float)):
        number = float(value)
        return None if math.isnan(number) or math.isinf(number) else round(number, 4)
    if isinstance(value, (np.bool_, bool)):
        return bool(value)
    if isinstance(value, (pd.Timestamp, datetime)):
        return value.isoformat()
    if value is pd.NaT:
        return None
    if isinstance(value, dict):
        return {k: clean(v) for k, v in value.items()}
    if isinstance(value, (list, tuple)):
        return [clean(v) for v in value]
    if isinstance(value, float) and pd.isna(value):
        return None
    return value


def write_json(name: str, payload: Any) -> None:
    ensure_dirs()
    path = WEB_DATA_DIR / name
    path.write_text(json.dumps(clean(payload), ensure_ascii=False, indent=1), encoding="utf-8")
    size_kb = path.stat().st_size / 1024
    log.info("  %s (%.0f KB)", name, size_kb)


# ---------------------------------------------------------------------------
# Cruce de identidades
# ---------------------------------------------------------------------------
def load_overrides() -> dict[int, str]:
    """Correcciones manuales fantaking_id -> person_code."""
    if not PLAYER_OVERRIDES_PATH.exists():
        return {}
    # El fichero admite comentarios con `#`, para poder anotar por qué se
    # corrigió cada caso sin que eso rompa la lectura.
    frame = pd.read_csv(PLAYER_OVERRIDES_PATH, dtype={"person_code": str}, comment="#")
    if frame.empty or "person_code" not in frame.columns:
        return {}
    frame = frame[frame["person_code"].notna() & (frame["person_code"].str.strip() != "")]
    return {int(row.fantaking_id): str(row.person_code).strip() for row in frame.itertuples()}


def build_crosswalk(market: pd.DataFrame, reference: dict[str, Any]) -> pd.DataFrame:
    """Empareja cada fila del mercado con el censo oficial."""
    official = [OfficialPlayer.from_feed(entry) for entry in reference.get("players", [])]
    official += [OfficialPlayer.from_feed(entry) for entry in reference.get("coaches", [])]
    alias_map = build_club_alias_map(reference.get("clubs", []))

    # Respaldo para pretemporada: en septiembre el censo oficial está a medias
    # y sin esto el cruce se hunde justo cuando hay que montar el equipo.
    prior_reference = load_reference(PRIOR_SEASON_CODE)
    prior = [OfficialPlayer.from_feed(entry) for entry in prior_reference.get("players", [])]
    prior += [OfficialPlayer.from_feed(entry) for entry in prior_reference.get("coaches", [])]
    # Y el registro histórico, solo para los overrides que lo piden.
    prior += [OfficialPlayer.from_feed(entry) for entry in load_archive_people()]

    matcher = PlayerMatcher(official, alias_map, load_overrides(), prior_players=prior)
    rows = [
        (int(row.fantaking_id), str(row.name_), str(row.team))
        for row in market.rename(columns={"name": "name_"}).itertuples()
    ]
    results = matcher.match_all(rows)

    frame = pd.DataFrame(
        [
            {
                "fantaking_id": r.fantaking_id,
                "fantaking_name": r.fantaking_name,
                "fantaking_team": r.fantaking_team,
                "club_code": r.club_code,
                "person_code": r.person_code,
                "official_name": r.official_name,
                "match_method": r.method,
                "match_confidence": round(r.confidence, 1),
            }
            for r in results
        ]
    )

    CROSSWALK_PATH.parent.mkdir(parents=True, exist_ok=True)
    frame.to_csv(CROSSWALK_PATH, index=False, encoding="utf-8")

    # Solo se lleva al informe lo que de verdad pide un ojo humano: lo que no
    # cruzó, y lo que cruzó por una vía con margen de error. Un fichero de
    # revisión con doscientas filas correctas no lo revisa nadie.
    unmatched = frame[frame["person_code"].isna() | (frame["match_confidence"] < 90)]
    unmatched.to_csv(UNMATCHED_REPORT_PATH, index=False, encoding="utf-8")

    matched = int(frame["person_code"].notna().sum())
    log.info(
        "Cruce: %d/%d emparejados (%d dudosos en %s)",
        matched,
        len(frame),
        len(unmatched),
        UNMATCHED_REPORT_PATH.name,
    )
    return frame


# ---------------------------------------------------------------------------
# Game log con línea base
# ---------------------------------------------------------------------------
def _pick_image(*sources: dict[str, Any] | None) -> str | None:
    """La foto puede venir en el registro de temporada o dentro de `person`."""
    for images in sources:
        if not images:
            continue
        url = images.get("headshot") or images.get("action")
        if url:
            return str(url)
    return None


def headshot_index(*seasons: str) -> dict[str, str]:
    """Fotos de jugador, con la temporada anterior como respaldo.

    El censo de la temporada nueva llega sin fotos hasta bien entrado
    septiembre. Las de la anterior sirven igual: es la misma persona y el mismo
    CDN oficial. Se recorren en el orden dado, así que la temporada actual gana
    en cuanto publique las suyas.
    """
    index: dict[str, str] = {}

    for season in seasons:
        reference = load_reference(season)
        for entry in list(reference.get("players", [])) + list(reference.get("coaches", [])):
            person = entry.get("person") or {}
            code = str(person.get("code") or "")
            url = _pick_image(entry.get("images"), person.get("images"))
            if code and url:
                index.setdefault(code, url)

    for season in seasons:
        for payload in season_boxscores(season).values():
            for side in ("local", "road"):
                for entry in (payload.get(side) or {}).get("players", []):
                    player = entry.get("player") or {}
                    person = player.get("person") or {}
                    code = str(person.get("code") or "")
                    url = _pick_image(player.get("images"), person.get("images"))
                    if code and url:
                        index.setdefault(code, url)

    # Los entrenadores: la API no trae su foto (ver ingest/coach_photos.py).
    for season in seasons:
        for code, url in load_coach_photos(season).items():
            index.setdefault(code, url)

    return index


def prior_season_performance() -> pd.DataFrame:
    """Media fantasy y partidos jugados del año pasado, por persona.

    Es la previa hacia la que se encoge la proyección en las primeras jornadas.
    """
    gamelog = season_gamelog(PRIOR_SEASON_CODE)
    if gamelog.empty:
        return pd.DataFrame(columns=["person_code", "prior_fp_avg", "prior_games"])
    perf = player_performance(gamelog)
    return perf[["person_code", "fp_avg", "games_played"]].rename(
        columns={"fp_avg": "prior_fp_avg", "games_played": "prior_games"}
    )


def club_games_played(gamelog: pd.DataFrame) -> dict[str, int]:
    """Partidos jugados por cada club en el game log."""
    if gamelog.empty or "club_code" not in gamelog.columns:
        return {}
    return {str(k): int(v) for k, v in gamelog.groupby("club_code")["game_code"].nunique().items()}


def resolve_gamelog(reference: dict[str, Any]) -> tuple[pd.DataFrame, dict[str, Any]]:
    """Game log de la temporada actual, o de la anterior si aún no hay partidos."""
    games = reference.get("games", [])
    boxscores = season_boxscores(SEASON_CODE)
    if boxscores:
        gamelog = build_gamelog(boxscores, games)
        if not gamelog.empty:
            return team_minutes_share(gamelog), {
                "source": SEASON_CODE,
                "isBaseline": False,
                "games": len(boxscores),
            }

    prior_boxscores = season_boxscores(PRIOR_SEASON_CODE)
    if prior_boxscores:
        gamelog = season_gamelog(PRIOR_SEASON_CODE)
        log.info(
            "Sin partidos en %s: se usa %s como línea base (%d partidos).",
            SEASON_CODE,
            PRIOR_SEASON_CODE,
            len(prior_boxscores),
        )
        return team_minutes_share(gamelog), {
            "source": PRIOR_SEASON_CODE,
            "isBaseline": True,
            "games": len(prior_boxscores),
        }

    return pd.DataFrame(), {"source": None, "isBaseline": False, "games": 0}


# ---------------------------------------------------------------------------
# Tabla maestra
# ---------------------------------------------------------------------------
MARKET_STAT_FIELDS = {
    "fpt": "fpt",
    "pts": "points",
    "reb": "rebounds",
    "ast": "assists",
    "stl": "steals",
    "tov": "turnovers",
    "blk": "blocksFavour",
    "blka": "blocksAgainst",
    "fd": "foulsDrawn",
    "pf": "foulsCommitted",
    "fg_missed": "missedFg",
    "ft_missed": "missedFt",
    "plus": "priceChangeReported",
}


def build_player_table(
    market: pd.DataFrame,
    crosswalk: pd.DataFrame,
    performance: pd.DataFrame,
    prices: pd.DataFrame,
    reference: dict[str, Any],
    images: dict[str, str] | None = None,
    *,
    baseline: bool = False,
    prior_performance: pd.DataFrame | None = None,
    club_games: dict[str, int] | None = None,
    v2: pd.DataFrame | None = None,
    play: pd.DataFrame | None = None,
) -> pd.DataFrame:
    """Une mercado, identidad, precio histórico y rendimiento en una sola tabla.

    `prior_performance` (media y partidos del año pasado) solo se usa para
    encoger la proyección mientras la temporada en curso tiene pocos partidos.
    """
    table = market.merge(crosswalk, on="fantaking_id", how="left", suffixes=("", "_cw"))

    if not prices.empty:
        table = table.merge(prices, on="fantaking_id", how="left", suffixes=("", "_hist"))
        if "quotation_hist" in table.columns:
            table["quotation"] = table["quotation"].fillna(table["quotation_hist"])
    else:
        # Sin histórico no hay variación que mostrar: nulo, no cero. Un cero
        # afirma que el precio no se ha movido, y eso no lo sabemos.
        table["quotation_open"] = table.get("quotation")
        table["price_delta_last"] = np.nan
        table["price_delta_total"] = np.nan
        table["price_points"] = [[] for _ in range(len(table))]
        table["snapshots"] = 0

    if not performance.empty:
        table = table.merge(performance, on="person_code", how="left")
    if prior_performance is not None and not prior_performance.empty:
        table = table.merge(prior_performance, on="person_code", how="left")
    if club_games is not None:
        table["club_games"] = table["club_code"].map(club_games).fillna(0)
        # Partidos sin jugar sobre los de su CLUB, no sobre las filas del acta:
        # quien se pierde una jornada por lesión no sale en el boxscore, y antes
        # Williams-Goss, con dos jornadas fuera, enseñaba "0 % sin jugar".
        played = pd.to_numeric(table.get("games_played"), errors="coerce").fillna(0.0)
        club = pd.to_numeric(table["club_games"], errors="coerce")
        table["dnp_rate"] = (1 - played / club).clip(lower=0.0, upper=1.0).round(3).where(club > 0)

    # Metadatos del jugador desde el censo oficial.
    people_index: dict[str, dict[str, Any]] = {}
    # El histórico va primero: el censo de la temporada lo pisa si coincide.
    archive = load_archive_people()
    for entry in archive + list(reference.get("players", [])) + list(reference.get("coaches", [])):
        person = entry.get("person") or {}
        code = str(person.get("code", ""))
        if not code:
            continue
        people_index[code] = {
            "image": _pick_image(entry.get("images"), person.get("images")),
            # La API da 0 cm a los entrenadores: es "sin dato", no una altura.
            "height": person.get("height") or None,
            "country": (person.get("country") or {}).get("code"),
            "birth_date": (person.get("birthDate") or "")[:10] or None,
            "official_position": entry.get("positionName"),
            "dorsal": entry.get("dorsal"),
            "person_type": entry.get("type"),
        }

    for column, key in (
        ("image", "image"),
        ("height", "height"),
        ("country", "country"),
        ("birth_date", "birth_date"),
        ("official_position", "official_position"),
        ("dorsal", "dorsal"),
        ("person_type", "person_type"),
    ):
        table[column] = table["person_code"].map(
            lambda code, k=key: people_index.get(str(code), {}).get(k) if pd.notna(code) else None
        )

    if images:
        # Ojo: una columna de solo None puede acabar como float64, y NaN es
        # truthy — un `or` aquí se quedaría con el NaN en vez de la foto.
        def resolve_image(row: pd.Series) -> str | None:
            current = row.get("image")
            if isinstance(current, str) and current:
                return current
            return images.get(str(row.get("person_code")))

        table["image"] = table.apply(resolve_image, axis=1)

    table["position_group"] = table.apply(
        lambda row: normalize_position(row.get("position")) or normalize_position(row.get("official_position")),
        axis=1,
    )
    table["is_coach"] = table["person_type"].eq("C") | table["position_group"].isna()

    table["projected_fp"] = project_fantasy_points(table, baseline=baseline)
    if v2 is not None and not v2.empty and not baseline:
        table = _apply_v2(table, v2, play)
    table = value_metrics(table)
    table["bargain_score"] = bargain_score(table)
    return table


def _apply_v2(table: pd.DataFrame, v2: pd.DataFrame, play: pd.DataFrame | None = None) -> pd.DataFrame:
    """Proyección v2: lo que rinde cada uno si juega.

    Sin datos para el v2 (ni temporada ni año pasado ni precio), se queda la de
    antes. Aquí nadie pierde nada por no haber jugado: solo el parte de lesiones
    baja la proyección (`_apply_play_probability`). `play` son sus apariciones
    recientes (`efa.playmodel.play_state`), que la web enseña como aviso.
    """
    out = table.merge(v2, on="person_code", how="left")
    out.index = table.index
    cond = pd.to_numeric(out["v2_projection"], errors="coerce")
    usable = cond.notna() & ~out["is_coach"].astype(bool)
    out["projected_if_plays"] = cond.where(usable).round(2)
    out["projected_fp"] = cond.where(usable, out["projected_fp"]).clip(lower=0).round(2)
    for column in ("v2_minutes", "v2_rate", "v2_opp", "v2_home", "v2_cal"):
        if column in out.columns:
            out[column] = out[column].where(usable)
    if play is not None and not play.empty:
        codes = out["person_code"].astype(str)
        for column in ("missed", "last5", "of5"):
            out[f"play_{column}"] = codes.map(play[column])
        # "Sin jugar" también se cuenta desde que debutó: a un fichaje de
        # diciembre le salía un 80 % por los partidos de antes de llegar.
        since = codes.map(play["games_since_debut"])
        out["dnp_rate"] = (1 - codes.map(play["appearances"]) / since).round(3).where(since > 0, out.get("dnp_rate"))
    return out


def player_records(
    table: pd.DataFrame,
    series: dict[str, list[dict[str, Any]]],
    difficulty: pd.DataFrame,
    clubs_index: dict[str, dict[str, Any]],
) -> list[dict[str, Any]]:
    """Convierte la tabla maestra en la lista de objetos que lee el front."""
    difficulty_index = {
        row["club_code"]: {"difficulty": row["difficulty"], "fixtures": row["fixtures"]}
        for _, row in difficulty.iterrows()
    } if not difficulty.empty else {}

    records: list[dict[str, Any]] = []
    for _, row in table.iterrows():
        person_code = row.get("person_code")
        club_code = row.get("club_code")
        club = clubs_index.get(str(club_code), {})
        schedule = difficulty_index.get(str(club_code), {})

        market_stats = {
            target: row.get(source)
            for source, target in MARKET_STAT_FIELDS.items()
            if source in table.columns
        }

        records.append(
            {
                "id": int(row["fantaking_id"]),
                "personCode": str(person_code) if pd.notna(person_code) else None,
                # Sin cruzar, `official_name` es NaN, y NaN es verdadero: el `or`
                # se quedaba con él y el jugador salía sin nombre.
                "name": row.get("official_name") if isinstance(row.get("official_name"), str) and row.get("official_name") else row.get("name"),
                "marketName": row.get("name"),
                "club": club_code,
                "clubName": club.get("name"),
                "clubShort": club_short(club) if club else None,
                "clubCrest": (club.get("images") or {}).get("crest"),
                "position": row.get("position_group"),
                "positionLabel": row.get("official_position") or row.get("position"),
                "isCoach": bool(row.get("is_coach")),
                "dorsal": row.get("dorsal"),
                "image": row.get("image"),
                "height": row.get("height"),
                "country": row.get("country"),
                "birthDate": row.get("birth_date"),
                "price": row.get("quotation"),
                "priceOpen": row.get("quotation_open"),
                "priceDeltaLast": row.get("price_delta_last"),
                "priceDeltaTotal": row.get("price_delta_total"),
                "priceSnapshots": row.get("snapshots"),
                "market": market_stats,
                "perf": {
                    "games": row.get("games"),
                    "gamesPlayed": row.get("games_played"),
                    "minutesAvg": row.get("minutes_avg"),
                    "minutesRecent": row.get("minutes_recent"),
                    "minutesTrend": row.get("minutes_trend"),
                    "minutesShareRecent": row.get("minutes_share_recent"),
                    "minutesShareTrend": row.get("minutes_share_trend"),
                    "fpAvg": row.get("fp_avg"),
                    "fpMedian": row.get("fp_median"),
                    "fpStd": row.get("fp_std"),
                    "fpFloor": row.get("fp_floor"),
                    "fpCeiling": row.get("fp_ceiling"),
                    "fpPerMin": row.get("fp_per_min"),
                    "consistency": row.get("consistency"),
                    "form": row.get("form"),
                    "formDelta": row.get("form_delta"),
                    "lastFp": row.get("last_fp"),
                    "startedRate": row.get("started_rate"),
                    "dnpRate": row.get("dnp_rate"),
                    "ptsAvg": row.get("pts_avg"),
                    "rebAvg": row.get("reb_avg"),
                    "astAvg": row.get("ast_avg"),
                    "pirAvg": row.get("pir_avg"),
                    "plusMinusAvg": row.get("plus_minus_avg"),
                },
                "projectedFp": row.get("projected_fp"),
                "projectedIfPlays": row.get("projected_if_plays"),
                "playProb": None if row.get("is_coach") else 1.0,
                # Sus últimos cinco partidos y los que lleva seguidos sin jugar,
                # desde que debutó. Es un aviso: no entra en la proyección.
                "playForm": {
                    "last5": row.get("play_last5"),
                    "of5": row.get("play_of5"),
                    "missed": row.get("play_missed"),
                },
                "expectedMinutes": row.get("v2_minutes"),
                "matchup": {
                    "opponentFactor": row.get("v2_opp"),
                    "homeFactor": row.get("v2_home"),
                    # Lo que la calibración multiplica a la cifra "si juega".
                    "calibration": row.get("v2_cal"),
                },
                "valuePerCredit": row.get("value_per_credit"),
                "valueProjected": row.get("value_projected"),
                "valueMarket": row.get("value_market"),
                "bargainScore": row.get("bargain_score"),
                "schedule": {"difficulty": schedule.get("difficulty")},
                "match": {
                    "method": row.get("match_method"),
                    "confidence": row.get("match_confidence"),
                },
            }
        )
    return records


def player_details(
    table: pd.DataFrame,
    series: dict[str, list[dict[str, Any]]],
    difficulty: pd.DataFrame,
) -> dict[str, dict[str, Any]]:
    """Series largas por jugador, en su propio fichero.

    El listado de mercado carga 350 filas; el historial de precios y el game log
    solo hacen falta en la ficha individual. Separarlos mantiene la página
    principal ligera según crece el histórico.
    """
    fixtures_index = (
        {row["club_code"]: row["fixtures"] for _, row in difficulty.iterrows()}
        if not difficulty.empty
        else {}
    )

    details: dict[str, dict[str, Any]] = {}
    for _, row in table.iterrows():
        person_code = row.get("person_code")
        price_points = row.get("price_points")
        details[str(int(row["fantaking_id"]))] = {
            "priceHistory": price_points if isinstance(price_points, list) else [],
            "recent": series.get(str(person_code), []) if pd.notna(person_code) else [],
            "fixtures": fixtures_index.get(str(row.get("club_code")), []),
        }
    return details


# ---------------------------------------------------------------------------
# Orquestación
# ---------------------------------------------------------------------------
def build(*, budget: float = ROSTER_BUDGET) -> dict[str, Any]:
    """Genera todos los JSON de la web. Solo sale a la red para las miniaturas
    de fotos nuevas o cambiadas (efa.thumbs)."""
    ensure_dirs()
    reference = load_reference(SEASON_CODE)
    if not reference.get("clubs"):
        raise RuntimeError(
            "Faltan datos oficiales. Ejecuta primero `efa ingest-official`."
        )

    market = latest_snapshot()
    has_prices = not market.empty
    if not has_prices:
        log.warning(
            "No hay ningún snapshot de precios en data/raw/prices/. "
            "Se construye la web solo con datos oficiales."
        )
        market = _market_from_official(reference)

    gamelog, gamelog_meta = resolve_gamelog(reference)
    performance = player_performance(gamelog)
    series = recent_series(gamelog)

    crosswalk = build_crosswalk(market, reference)
    prices = price_history(load_snapshots()) if has_prices else pd.DataFrame()

    images = headshot_index(SEASON_CODE, PRIOR_SEASON_CODE)
    games = reference.get("games", [])
    round_now = current_round(games)
    prior_reference = load_reference(PRIOR_SEASON_CODE)
    baseline = bool(gamelog_meta.get("isBaseline"))
    # Pasadas las primeras jornadas, la temporada anterior ya no entra en ningún
    # cálculo (ver PRIOR_SEASON_ROUNDS). Sus identidades siguen sirviendo.
    use_prior = baseline or use_prior_season(int(gamelog["round"].nunique()) if not gamelog.empty else 0)
    prior_games = prior_reference.get("games", []) if use_prior else []

    # Proyección v2: minutos x producción por minuto x rival x cancha. Solo con
    # temporada en curso: en la línea base el "historial" ya es el año pasado.
    v2 = None
    pre = market.merge(crosswalk[["fantaking_id", "person_code", "club_code"]], on="fantaking_id", how="left")
    if not baseline:
        v2 = production_projection(
            pre, gamelog, season_gamelog(PRIOR_SEASON_CODE) if use_prior else None, games, round_now,
            player_positions([reference, prior_reference], pre[["person_code", "position"]].itertuples(index=False)),
        )

    # Calibración del último backtest: encoge la proyección "si juega" hacia la
    # media lo que los datos dicen que se pasa (ver projection.fit_calibration).
    calibration = _load_calibration() if v2 is not None and not use_prior else None
    if calibration and v2 is not None and not v2.empty:
        raw = pd.to_numeric(v2["v2_projection"], errors="coerce")
        v2["v2_projection"] = calibrate(raw, calibration).round(2)
        # Cuánto cambia la cifra, para que la ficha lo enseñe como un paso más.
        v2["v2_cal"] = (v2["v2_projection"] / raw).where(raw > 0).round(3)

    # Apariciones recientes: un aviso, y lo que distingue a unas dudas de otras.
    clubs_now = pre.dropna(subset=["person_code", "club_code"]).drop_duplicates("person_code")
    club_of = dict(zip(clubs_now["person_code"].astype(str), clubs_now["club_code"].astype(str), strict=True))
    play = playmodel.play_state(gamelog, club_of)
    # Desde cuándo está cada uno en el mercado: distingue al recién fichado del
    # canterano que lleva media temporada inscrito sin debutar.
    first_seen = (
        {
            str(person): points[0]["t"]
            for person, points in clubs_now[["person_code", "fantaking_id"]]
            .merge(prices[["fantaking_id", "price_points"]], on="fantaking_id")[["person_code", "price_points"]]
            .itertuples(index=False)
            if points
        }
        if not prices.empty and not baseline
        else {}
    )
    waiting = playmodel.waiting_debut(gamelog, club_of, first_seen)

    table = build_player_table(
        market,
        crosswalk,
        performance,
        prices,
        reference,
        images,
        baseline=bool(gamelog_meta.get("isBaseline")),
        prior_performance=prior_season_performance() if use_prior and not baseline else None,
        club_games=club_games_played(gamelog),
        v2=v2,
        play=play,
    )

    strength = team_strength(games, prior=team_strength(prior_games))
    # Un solo diferencial por club. Había dos: el de puntos por partido (el que
    # movía el calendario) y el de puntos por 100 posesiones (el de la página de
    # Equipos): Efes era −2,9 en un sitio y −4,5 en otro. Manda el de 100
    # posesiones, que no premia a quien juega rápido. En las primeras jornadas,
    # mientras la referencia es el año pasado, se queda el de antes.
    if not use_prior and not strength.empty:
        per100 = team_box_stats(season_boxscores(SEASON_CODE), games)
        if not per100.empty:
            by_club = dict(zip(per100["club_code"], per100["net_rating"], strict=False))
            strength["net_rating"] = strength["club_code"].map(by_club).fillna(strength["net_rating"])
    difficulty = schedule_difficulty(games, strength, from_round=round_now, horizon=3)

    clubs_index = {club["code"]: club for club in reference.get("clubs", [])}
    records = player_records(table, series, difficulty, clubs_index)
    injuries_meta = _apply_availability(
        records, market, reference, next_round=round_now, games=games
    )
    _apply_play_probability(records, _load_doubt_table(), waiting)
    match = matchmodel.fit(games, prior_games, club_values=matchmodel.roster_values(pre))
    schedule_meta = _apply_schedule(records, games, round_now, match)

    coach_log = build_coach_gamelog(season_boxscores(SEASON_CODE), games)
    prior_coach_log = (
        build_coach_gamelog(season_boxscores(PRIOR_SEASON_CODE), prior_games) if use_prior else None
    )
    if coach_log.empty:
        # Igual que con los jugadores: si la temporada en curso no tiene
        # partidos, la referencia es la anterior.
        coach_log, prior_coach_log = prior_coach_log, None
    _apply_coach_projections(records, coach_log, prior_coach_log)
    _apply_coach_match(records, games, round_now, match)

    matched = int(table["person_code"].notna().sum())
    meta = {
        "season": SEASON_CODE,
        "seasonLabel": f"Euroliga {season_label(SEASON_CODE)}",
        "generatedAt": datetime.now(timezone.utc).isoformat(),
        "currentRound": round_now,
        "totalRounds": max((int(g["round"]) for g in games if g.get("round")), default=0),
        "hasPrices": has_prices,
        "isDemo": has_demo_data(),
        "priceSnapshots": int(prices["snapshots"].max()) if not prices.empty else 0,
        "lastPriceCapture": market["captured_at"].max().isoformat()
        if has_prices and hasattr(market["captured_at"].max(), "isoformat")
        else None,
        # La última vez que el mercado se comprobó (aunque no cambiara).
        "lastPriceCheck": _later(last_check(), market["captured_at"].max()) if has_prices else None,
        "performanceSource": gamelog_meta,
        "teamStrengthSource": strength["source"].iloc[0] if not strength.empty else None,
        "players": len(records),
        "matched": matched,
        "matchRate": round(matched / len(records), 3) if records else 0.0,
        "budget": budget,
        "coachGames": int(len(coach_log)),
        "matchModel": {"homeAdvantage": round(match.home, 2), "marginSd": round(match.sd, 2)},
        "modelBacktest": _load_backtest(),
        "projectionCalibration": calibration,
        "formulaCheck": _load_formula_check(),
        "schedule": schedule_meta,
        "injuries": injuries_meta,
        "warnings": _warnings(has_prices, gamelog_meta, matched, len(records)),
    }

    # Índices de equipo desde los boxscores de la misma temporada que sirve de
    # referencia para los jugadores, para que la ficha de club y la de jugador
    # no cuenten cosas distintas.
    box_season = gamelog_meta.get("source") or SEASON_CODE
    box_games = games if box_season == SEASON_CODE else prior_reference.get("games", [])
    team_box = team_box_stats(season_boxscores(box_season), box_games)

    teams = _team_records(
        reference.get("clubs", []),
        strength,
        difficulty,
        team_box,
        load_club_colors(),
    )

    details = player_details(table, series, difficulty)
    apply_advanced(
        records=records,
        details=details,
        teams=teams,
        meta=meta,
        market=market,
        crosswalk=crosswalk,
        reference=reference,
        round_now=round_now,
        history=load_snapshots() if has_prices else None,
    )

    # Después de la capa avanzada: con precios desfasados, el óptimo se paga al
    # precio pendiente, no a uno que el juego ya ha dejado atrás.
    lineup = _build_optimal_lineup(records, budget=budget)

    # Lo que se publica antes del primer partido de la jornada se guarda para
    # evaluarlo cuando se juegue (efa.published).
    archived = archive_predictions(records, games, round_now)
    if archived:
        log.info("Predicción de la J%d guardada en %s", round_now, archived)

    # Avatares de 30-36 px: miniaturas propias en vez de los PNG de 750 KB.
    apply_thumbs(records)
    # El original de un entrenador es de un servidor que la web no autoriza
    # (CSP): se publica la copia propia o nada.
    for record in records:
        if record.get("isCoach"):
            record["image"] = None

    write_json("players.json", records)
    write_json("details.json", details)
    write_json("teams.json", teams)
    write_json("lineup.json", lineup)
    write_json("meta.json", meta)
    write_json(
        "matching.json",
        crosswalk.sort_values(["match_confidence", "fantaking_id"], kind="stable").to_dict(orient="records"),
    )

    return meta


def _market_from_official(reference: dict[str, Any]) -> pd.DataFrame:
    """Tabla de mercado mínima cuando aún no hay ningún snapshot de precios.

    Permite que el repo compile y la web se despliegue antes de la primera
    captura. Precio a nulo: la interfaz lo señala en vez de inventarlo.
    """
    rows = []
    for index, entry in enumerate(reference.get("players", [])):
        person = entry.get("person") or {}
        club = entry.get("club") or {}
        rows.append(
            {
                "fantaking_id": -(index + 1),
                "name": person.get("name", ""),
                "team": club.get("name", ""),
                "position": entry.get("positionName", ""),
                "quotation": np.nan,
                "fpt": np.nan,
                "captured_at": pd.Timestamp.now(tz="UTC"),
            }
        )
    return pd.DataFrame(rows)


def _later(check: str | None, captured: Any) -> str | None:
    """La más reciente entre la última comprobación y la última captura guardada."""
    stamps = [pd.to_datetime(v, utc=True, errors="coerce") for v in (check, captured) if v is not None]
    stamps = [t for t in stamps if not pd.isna(t)]
    return max(stamps).isoformat() if stamps else None


def _usable_number(value: Any) -> float | None:
    """float() que descarta NaN — `float('nan')` es truthy y se cuela en los filtros."""
    try:
        number = float(value)
    except (TypeError, ValueError):
        return None
    return None if math.isnan(number) or math.isinf(number) else number


def _apply_availability(
    records: list[dict[str, Any]],
    market: pd.DataFrame,
    reference: dict[str, Any],
    *,
    next_round: int,
    games: list[dict[str, Any]] | None = None,
) -> dict[str, Any]:
    """Disponibilidad de cada jugador para SU próximo partido: el de la jornada
    vigente o, si su club ya la ha jugado, el de la siguiente.

    Dos fuentes, en este orden de prioridad:
      1. El parte de lesiones de BasketNews (más correcciones manuales).
      2. El censo oficial: quien está en el mercado de Fantaking pero no
         inscrito en la Euroliga esta temporada no puede jugar hasta que lo
         inscriban. Fantaking los lista igual (Heidegger, Jaiteh, Bourdillon…).

    La proyección NO se toca: sigue siendo lo que rinde cuando juega. Lo que
    cambia es que el optimizador no ficha a quien está de baja y la web avisa.
    """
    from efa.ingest.injuries import availability_index
    from efa.projection import next_games

    alias_map = build_club_alias_map(reference.get("clubs", []))
    club_round = {
        club: int(game.get("round") or next_round) for club, game in next_games(games or [], next_round).items()
    }
    round_by_id = {
        int(record["id"]): club_round[str(record.get("club"))]
        for record in records
        if str(record.get("club")) in club_round
    }
    index, summary = availability_index(market, alias_map, next_round, round_by_id=round_by_id)
    registered = {
        str((entry.get("person") or {}).get("code"))
        for entry in reference.get("players", [])
        if entry.get("active", True)
    }

    unregistered = 0
    for record in records:
        if record.get("isCoach"):
            record["availability"] = None
            record["registered"] = True
            continue
        is_registered = record.get("personCode") in registered
        record["registered"] = is_registered
        status = index.get(int(record["id"]))
        if status is None and not is_registered:
            unregistered += 1
            status = {
                "level": "doubt",
                "kind": "roster",
                "label": "Sin inscribir en la Euroliga",
                "untilRound": None,
                "detail": "Está en el mercado del Fantasy pero no en el censo oficial de la temporada.",
                "reported": "",
                "source": "censo oficial",
            }
        record["availability"] = status

    summary["nextRound"] = next_round
    summary["unregistered"] = unregistered
    summary["flagged"] = {
        level: sum(1 for r in records if (r.get("availability") or {}).get("level") == level)
        for level in ("out", "doubt", "probable")
    }
    log.info(
        "Disponibilidad: %d bajas, %d dudas (%d sin inscribir) · parte %s",
        summary["flagged"]["out"],
        summary["flagged"]["doubt"],
        unregistered,
        summary.get("updatedAt"),
    )
    return summary


def _apply_play_probability(
    records: list[dict[str, Any]],
    doubt: dict[Any, float] | None = None,
    waiting: dict[str, int] | None = None,
) -> None:
    """Proyección = lo que rinde si juega × la probabilidad de que juegue.

    Baja quien está en el parte (baja, duda o probable) o sin inscribir, y quien
    lleva tres o más partidos de su club sin debutar (`waiting`); al resto se le
    deja la cifra entera (`efa.playmodel`).
    """
    for record in records:
        if record.get("isCoach"):
            continue
        status = (record.get("availability") or {}).get("level")
        waited = (waiting or {}).get(str(record.get("personCode")), 0)
        undebuted = not status and waited >= playmodel.UNDEBUTED_GAMES
        if status not in PLAY_PROB_REPORT and not undebuted:
            continue
        cond = _usable_number(record.get("projectedIfPlays"))
        if cond is None:
            # Sin proyección v2 (no cruza con el censo): la que tenga es "si juega".
            cond = _usable_number(record.get("projectedFp"))
            if cond is None:
                continue
            record["projectedIfPlays"] = cond
        if undebuted:
            prob = playmodel.UNDEBUTED_PROB
            # La web lo dice al lado de la cifra: es el motivo del descuento.
            record["playForm"] = {**(record.get("playForm") or {}), "waiting": waited}
        else:
            prob = playmodel.report_probability(status, (record.get("playForm") or {}).get("missed"), doubt)
        record["playProb"] = prob
        record["projectedFp"] = round(cond * prob, 2)


def _apply_schedule(
    records: list[dict[str, Any]],
    games: list[dict[str, Any]],
    round_now: int,
    match: matchmodel.MatchModel,
) -> dict[str, Any]:
    """Para cada club, su próximo partido sin jugar (el de la jornada, o el de la
    siguiente si ya jugó): turno, descanso, semana doble y probabilidad de
    ganar. Se copia en `schedule` de cada jugador."""
    from efa.projection import next_games

    def when(game: dict[str, Any]) -> pd.Timestamp | None:
        stamp = pd.to_datetime(game.get("utcDate"), utc=True, errors="coerce")
        return None if pd.isna(stamp) else stamp

    def round_days(number: int) -> list[Any]:
        return sorted({when(g).date() for g in games if int(g.get("round") or 0) == number and when(g) is not None})

    in_round = [g for g in games if int(g.get("round") or 0) == round_now and when(g) is not None]
    days = sorted({when(g).date() for g in in_round})
    last_played: dict[str, pd.Timestamp] = {}
    all_dates: dict[str, list[pd.Timestamp]] = {}
    for game in games:
        stamp = when(game)
        if stamp is None:
            continue
        for side in ("local", "road"):
            club = ((game.get(side) or {}).get("club") or {}).get("code")
            if not club:
                continue
            all_dates.setdefault(club, []).append(stamp)
            if game.get("played") and (club not in last_played or stamp > last_played[club]):
                last_played[club] = stamp

    clubs: dict[str, dict[str, Any]] = {}
    for club, game in next_games(games, round_now).items():
        stamp = when(game)
        if stamp is None:
            continue
        local = ((game.get("local") or {}).get("club") or {}).get("code")
        road = ((game.get("road") or {}).get("club") or {}).get("code")
        home = str(local) == club
        rival = road if home else local
        if not rival:
            continue
        number = int(game.get("round") or 0)
        game_days = days if number == round_now else round_days(number)
        week_start = (stamp - pd.Timedelta(days=stamp.weekday())).normalize()
        in_week = [d for d in all_dates.get(club, []) if week_start <= d < week_start + pd.Timedelta(days=7)]
        rest = (stamp - last_played[club]).days if club in last_played and last_played[club] < stamp else None
        clubs[club] = {
            "date": stamp.isoformat(),
            "round": number,
            # Su club ya ha jugado la jornada vigente: este partido es de la siguiente.
            "ahead": number > round_now,
            "turn": game_days.index(stamp.date()) + 1,
            "turns": len(game_days),
            "opponent": rival,
            "home": home,
            "restDays": rest,
            "doubleWeek": len(in_week) >= 2,
            "winProb": round(match.win_prob(club, rival, home), 3),
            "expectedMargin": round(match.margin(club, rival, home), 1),
        }
    for record in records:
        info = clubs.get(str(record.get("club")))
        if info:
            record.setdefault("schedule", {}).update({"next": info})
    from efa.fixtures import round_progress

    progress = round_progress(games, round_now)
    return {
        "round": round_now,
        "turns": len(days),
        "doubleWeekClubs": sorted(c for c, i in clubs.items() if i["doubleWeek"]),
        # Con la jornada a medias, quien ya ha jugado proyecta el partido de la
        # siguiente: la web tiene que poder decirlo.
        "roundGames": progress["games"],
        "roundPlayed": progress["played"],
        "aheadClubs": sorted(c for c, i in clubs.items() if i["round"] > round_now),
    }


def _apply_coach_match(
    records: list[dict[str, Any]],
    games: list[dict[str, Any]],
    round_now: int,
    match: matchmodel.MatchModel,
) -> int:
    """Entrenador: puntos esperados de su próximo partido con el modelo de partido.

    Su puntuación solo depende del margen, así que el rival y el campo mandan.
    En la 2025-26 esto se equivocaba 9,69 puntos de media frente a 10,68 de su
    media histórica. Sin partido en la jornada se queda la media.
    """
    applied = 0
    for record in records:
        if not record.get("isCoach"):
            continue
        nxt = (record.get("schedule") or {}).get("next")
        if not nxt:
            continue
        record["projectedFp"] = round(match.coach_points(str(record.get("club")), nxt["opponent"], nxt["home"]), 2)
        record["playProb"] = 1.0
        applied += 1
    return applied


def _load_calibration() -> dict[str, float] | None:
    """La recta de calibración del último `efa backtest`, si la hay."""
    from efa.config import PROCESSED_DIR

    try:
        data = json.loads((PROCESSED_DIR / "projection_backtest.json").read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return None
    calibration = (data.get("current") or {}).get("calibration")
    if not isinstance(calibration, dict) or "slope" not in calibration or "intercept" not in calibration:
        return None
    return {key: float(calibration[key]) for key in ("slope", "intercept", "n") if key in calibration}


def _load_doubt_table() -> dict[Any, float] | None:
    """Lo que juegan las dudas según los partidos que llevan fuera, del último
    `efa backtest`. Sin él, la tabla de respaldo de `efa.playmodel`."""
    from efa.config import PROCESSED_DIR

    try:
        return json.loads((PROCESSED_DIR / "projection_backtest.json").read_text(encoding="utf-8")).get("doubtByMissed")
    except (OSError, ValueError):
        return None


def _load_formula_check() -> dict[str, Any] | None:
    """El último `efa verify`: cuántos jugadores cuadran al decimal con el juego."""
    from efa.verify import load_report  # aquí y no arriba: verify importa de build

    return load_report()


def _load_backtest() -> dict[str, Any] | None:
    """El último `efa backtest`, sin los cuantiles crudos (la web no los usa)."""
    from efa.config import PROCESSED_DIR

    path = PROCESSED_DIR / "projection_backtest.json"
    if not path.exists():
        return None
    data = json.loads(path.read_text(encoding="utf-8"))
    for part in ("season", "current"):
        if isinstance(data.get(part), dict):
            data[part].pop("residualQuantiles", None)
    return data


def _apply_coach_projections(
    records: list[dict[str, Any]],
    coach_log: pd.DataFrame,
    prior_log: pd.DataFrame | None = None,
) -> int:
    """Proyección del entrenador: su media histórica de puntos fantasy.

    Puntúa al 100 % y cuesta entre 5 y 10 de los 100 créditos, así que dejarlo
    en 0 era elegirlo a ciegas. Su puntuación no sale de estadísticas suyas
    sino del margen con el que gane o pierda su equipo (+10/+20/+25 y
    −5/−10/−20), de modo que la media de lo que lleva hecho es la mejor
    estimación disponible. Si no hay histórico suyo se usa el del banquillo de
    su club: los entrenadores cambian, el equipo no tanto.
    """
    if coach_log is None or coach_log.empty:
        return 0

    by_person = coach_log.groupby("person_code")["fantasy_points"].mean()
    by_club = coach_log.groupby("club_code")["fantasy_points"].mean()

    # Con la temporada recién empezada, la media de uno o dos partidos es el
    # resultado de uno o dos partidos (+20 o −10). Igual que con los jugadores,
    # se encoge hacia el año pasado: el suyo si entrenó, si no el de su club.
    has_prior = prior_log is not None and not prior_log.empty
    prior_person = prior_log.groupby("person_code")["fantasy_points"].mean() if has_prior else None
    prior_club = prior_log.groupby("club_code")["fantasy_points"].mean() if has_prior else None
    games_person = coach_log.groupby("person_code")["fantasy_points"].size()
    games_club = coach_log.groupby("club_code")["fantasy_points"].size()

    applied = 0
    for record in records:
        if not record.get("isCoach"):
            continue
        person = str(record.get("personCode"))
        club = str(record.get("club"))
        value, games = by_person.get(person), games_person.get(person, 0)
        if value is None or pd.isna(value):
            value, games = by_club.get(club), games_club.get(club, 0)
        if value is None or pd.isna(value):
            continue
        if has_prior:
            prior = prior_person.get(person)
            if prior is None or pd.isna(prior):
                prior = prior_club.get(club)
            if prior is not None and not pd.isna(prior):
                weight = games / (games + PRIOR_WEIGHT_GAMES)
                value = weight * float(value) + (1 - weight) * float(prior)
        record["projectedFp"] = round(float(value), 2)
        applied += 1

    log.info("Proyección de entrenador aplicada a %d fichas", applied)
    return applied


def _build_optimal_lineup(records: list[dict[str, Any]], *, budget: float) -> dict[str, Any]:
    candidates = []
    coaches = []
    for record in records:
        price = _usable_number(record.get("pricePending")) or _usable_number(record.get("price"))
        projection = _usable_number(record.get("projectedFp"))
        if price is None or price <= 0:
            continue
        if record["isCoach"]:
            # El entrenador compite por el mismo presupuesto: es obligatorio y
            # cuesta entre 5 y 10 créditos. Antes se optimizaban los diez con
            # los 100 enteros y salía una plantilla que no se podía alinear.
            coaches.append(
                Candidate(
                    key=str(record["id"]),
                    name=record["name"] or "",
                    position="E",
                    club_code=record["club"] or "",
                    price=price,
                    projection=projection or 0.0,
                )
            )
            continue
        if record["position"] not in {"G", "F", "C"} or projection is None:
            continue
        # Ni de baja ni sin inscribir: el óptimo tiene que poder alinearse.
        availability = record.get("availability") or {}
        if availability.get("level") == "out" or record.get("registered") is False:
            continue
        # Su proyección se enseña entera, pero sin parte que lo explique y con
        # tres partidos seguidos sin jugar (o sin debutar), recomendarlo no: de
        # esos jugó uno de cada cuatro en J6–J18.
        missed = _usable_number((record.get("playForm") or {}).get("missed"))
        if not availability and (missed is None or missed >= 3):
            continue
        candidates.append(
            Candidate(
                key=str(record["id"]),
                name=record["name"] or "",
                position=record["position"],
                club_code=record["club"] or "",
                price=price,
                projection=projection,
            )
        )
    if len(candidates) < 10:
        return {"available": False, "reason": "Faltan precios o proyecciones para optimizar."}

    lineup = optimize(candidates, budget=budget, coaches=coaches)
    if lineup is None:
        return {"available": False, "reason": "No hay ninguna combinación válida dentro del presupuesto."}

    payload = lineup.as_dict()
    payload["available"] = True
    payload["budget"] = budget
    return payload


#: Nombre corto con el que se conoce a cada club cuando el de la API se queda a
#: medias: "Real" y "Crvena" no los dice nadie, y a "Barca" le falta la cedilla.
CLUB_SHORT_NAMES = {"MAD": "Real Madrid", "RED": "Crvena Zvezda", "BAR": "Barça"}


def club_short(club: dict[str, Any]) -> str | None:
    """Nombre corto de un club del censo oficial."""
    return CLUB_SHORT_NAMES.get(str(club.get("code"))) or club.get("editorialName") or club.get("abbreviatedName")


BOX_FIELDS = {
    "box_games": "games",
    "wins": "wins",
    "losses": "losses",
    "ppg": "ppg",
    "papg": "papg",
    "off_rating": "offRating",
    "def_rating": "defRating",
    "net_rating": "netRating",
    "pace": "pace",
    "efg": "efg",
    "tov_rate": "tovRate",
    "orb_rate": "orbRate",
    "ft_rate": "ftRate",
    "ast_pg": "astPerGame",
    "three_rate": "threeRate",
}


def load_club_colors() -> dict[str, dict[str, str]]:
    """Colores de club fijados a mano, con el mismo formato que los overrides
    de jugador: las líneas que empiezan por # se ignoran.

    No se extraen del escudo en cada build a propósito. Serían veinte descargas
    de imagen y una dependencia de tratamiento de imagen dentro del Action, para
    un dato que solo cambia cuando un club rediseña su escudo. Se calculó una
    vez y vive en el repo.
    """
    if not CLUB_COLORS_PATH.exists():
        return {}
    colors: dict[str, dict[str, str]] = {}
    with CLUB_COLORS_PATH.open(encoding="utf-8") as handle:
        rows = csv.DictReader(line for line in handle if not line.lstrip().startswith("#"))
        for row in rows:
            code = (row.get("code") or "").strip()
            if not code:
                continue
            colors[code] = {
                "halo": (row.get("halo") or "").strip() or None,
                "statDark": (row.get("stat_dark") or "").strip() or None,
                "statLight": (row.get("stat_light") or "").strip() or None,
            }
    return colors


def _team_records(
    clubs: list[dict[str, Any]],
    strength: pd.DataFrame,
    difficulty: pd.DataFrame,
    box: pd.DataFrame | None = None,
    colors: dict[str, dict[str, str]] | None = None,
) -> list[dict[str, Any]]:
    strength_index = strength.set_index("club_code").to_dict(orient="index") if not strength.empty else {}
    difficulty_index = difficulty.set_index("club_code").to_dict(orient="index") if not difficulty.empty else {}
    box_index = (
        box.set_index("club_code").to_dict(orient="index")
        if box is not None and not box.empty
        else {}
    )
    colors = colors or {}

    out = []
    for club in clubs:
        code = club["code"]
        stats = strength_index.get(code, {})
        schedule = difficulty_index.get(code, {})
        box_row = box_index.get(code)
        out.append(
            {
                "code": code,
                "name": club.get("name"),
                "short": club_short(club),
                "country": (club.get("country") or {}).get("code"),
                "crest": (club.get("images") or {}).get("crest"),
                "offense": stats.get("offense"),
                "defense": stats.get("defense"),
                "netRating": stats.get("net_rating"),
                "winRate": stats.get("win_rate"),
                "games": stats.get("games"),
                "ratingSource": stats.get("source"),
                "difficulty": schedule.get("difficulty"),
                "fixtures": schedule.get("fixtures", []),
                # Nulo, no ceros: un club recién llegado no tiene histórico y la
                # web tiene que poder decirlo.
                "box": (
                    {target: _usable_number(box_row.get(source)) for source, target in BOX_FIELDS.items()}
                    if box_row
                    else None
                ),
                "colors": colors.get(code),
            }
        )
    return out


def _warnings(has_prices: bool, gamelog_meta: dict[str, Any], matched: int, total: int) -> list[str]:
    notes: list[str] = []
    if not has_prices:
        notes.append(
            "Sin snapshot de precios: ejecuta `efa snapshot` con tu FANTAKING_TOKEN."
        )
    if gamelog_meta.get("isBaseline"):
        notes.append(
            f"La temporada {season_label(SEASON_CODE)} aún no tiene partidos jugados: "
            f"el rendimiento mostrado es la línea base de la {season_label(gamelog_meta['source'])}."
        )
    if has_demo_data():
        notes.append(
            "Este despliegue lleva precios de DEMOSTRACIÓN, derivados del rendimiento "
            "real pero inventados. No los uses para decidir un fichaje."
        )
    if total and matched / total < 0.95:
        missing = total - matched
        notes.append(
            f"{missing} de {total} jugadores del mercado no están todavía en el censo "
            "oficial de la EuroLeague. En pretemporada es normal: los clubes aún están "
            "inscribiendo plantillas y el censo se completa solo conforme avanzan los "
            "días. Esos jugadores se muestran con precio pero sin histórico. "
            "El detalle está en data/processed/unmatched_players.csv."
        )
    return notes
