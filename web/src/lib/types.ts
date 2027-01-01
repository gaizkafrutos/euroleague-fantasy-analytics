/** Tipos del contrato de datos entre el pipeline Python y la web.
 *  Si cambias `efa/build.py`, cambia esto. */

export type Position = "G" | "F" | "C";

export interface PricePoint {
  t: string;
  q: number;
}

export interface Fixture {
  round: number;
  opponent: string;
  home: boolean;
  date: string | null;
  opponent_rating: number;
}

export interface GameLine {
  round: number | null;
  opponent: string | null;
  home: boolean;
  minutes: number;
  fp: number;
  played: boolean;
  /** Resultado y caja básica, para la tabla de partidos. Opcionales: un
   *  details.json anterior no los trae. */
  won?: boolean;
  margin?: number;
  pts?: number;
  reb?: number;
  ast?: number;
}

export interface Performance {
  games: number | null;
  gamesPlayed: number | null;
  minutesAvg: number | null;
  minutesRecent: number | null;
  minutesTrend: number | null;
  minutesShareRecent: number | null;
  minutesShareTrend: number | null;
  fpAvg: number | null;
  fpMedian: number | null;
  fpStd: number | null;
  fpFloor: number | null;
  fpCeiling: number | null;
  fpPerMin: number | null;
  /** Regularidad: 1 − σ/media de lo que ya puntuó (3+ partidos). */
  consistency: number | null;
  form: number | null;
  formDelta: number | null;
  lastFp: number | null;
  startedRate: number | null;
  dnpRate: number | null;
  /** Medias de caja. Opcionales: un players.json anterior al parche no las trae. */
  ptsAvg?: number | null;
  rebAvg?: number | null;
  astAvg?: number | null;
  pirAvg?: number | null;
  plusMinusAvg?: number | null;
  /** Minutos por partido de la temporada anterior. */
  minutesPrior?: number | null;
}

export interface MarketStats {
  fpt?: number | null;
  points?: number | null;
  rebounds?: number | null;
  assists?: number | null;
  steals?: number | null;
  turnovers?: number | null;
  blocksFavour?: number | null;
  blocksAgainst?: number | null;
  foulsDrawn?: number | null;
  foulsCommitted?: number | null;
  missedFg?: number | null;
  missedFt?: number | null;
  priceChangeReported?: number | null;
}

/** Disponibilidad para la próxima jornada: partes de lesiones (BasketNews,
 *  RotoWire, Basketball Sphere) + censo oficial.
 *  `out` no juega (el optimizador no lo ficha), `doubt` en el aire,
 *  `probable` se espera que juegue. Null = sin noticias. */
export type AvailabilityLevel = "out" | "doubt" | "probable";

export interface Availability {
  level: AvailabilityLevel;
  /** injury = lesión · coach = decisión técnica · roster = fuera de la
   *  convocatoria o sin inscribir · manual = corrección a mano. */
  kind: "injury" | "coach" | "roster" | "manual";
  /** Frase corta ya en castellano: "Baja hasta la J4". */
  label: string;
  untilRound: number | null;
  /** Comentario original del parte, en inglés. */
  detail: string;
  /** Estado y jornada tal y como los da la fuente: "Out · Round 2-4". */
  reported: string;
  source: string;
}

export interface Player {
  id: number;
  personCode: string | null;
  /** Null en los que no cruzan con el censo oficial: ahí solo hay
   *  `marketName`. Era `string` y mentía, y la ficha reventaba al construir. */
  name: string | null;
  marketName: string | null;
  club: string | null;
  clubName: string | null;
  clubShort: string | null;
  clubCrest: string | null;
  /** Escudo reducido a WebP en `public/escudos/` (efa.thumbs). Null si no se
   *  pudo generar: entonces se usa `clubCrest`. */
  clubCrestThumb?: string | null;
  position: Position | null;
  positionLabel: string | null;
  isCoach: boolean;
  dorsal: string | null;
  /** Foto original de la CDN (750x1000, ~700 KB): solo para la ficha. */
  image: string | null;
  /** La misma foto a 96 px en WebP (`public/fotos/`, efa.thumbs), para los
   *  avatares. Null si no se pudo generar: entonces se usa `image`. */
  thumb?: string | null;
  height: number | null;
  country: string | null;
  birthDate: string | null;
  /** Lo que se paga: el precio pendiente si el juego aún no ha aplicado la
   *  revalorización de la jornada (ver `lib/data.ts`), si no el del juego. */
  price: number | null;
  /** Precio que enseña ahora mismo el juego, solo si difiere del pendiente. */
  priceGame?: number | null;
  /** Cotización estimada al cerrar la jornada, con precios desfasados. */
  pricePending?: number | null;
  pricePendingSource?: "juego" | "modelo";
  priceOpen: number | null;
  priceDeltaLast: number | null;
  priceDeltaTotal: number | null;
  priceSnapshots: number | null;
  market: MarketStats;
  perf: Performance;
  /** Puntos esperados la próxima jornada, ya multiplicados por la
   *  probabilidad de jugar (una baja proyecta 0, una duda la mitad). */
  projectedFp: number | null;
  /** Lo que haría si juega (modelo v2). Null en entrenadores. */
  projectedIfPlays?: number | null;
  /** Probabilidad de jugar. Baja de 1 si está en el parte de lesiones o si lleva
   *  tres o más partidos de su club sin debutar. */
  playProb?: number | null;
  /** Apariciones recientes, contadas desde que debutó: un aviso al lado de la
   *  cifra, que no la toca. `missed` null = aún no ha debutado; `waiting`, los
   *  partidos que ha jugado su club desde que está en el mercado sin debutar
   *  (solo cuando eso le descuenta la proyección). */
  playForm?: { last5: number | null; of5: number | null; missed: number | null; waiting?: number } | null;
  /** Minutos esperados si juega. */
  expectedMinutes?: number | null;
  /** Ajustes de contexto de la proyección: rival (1 = neutro) y campo. */
  matchup?: {
    opponentFactor: number | null;
    homeFactor: number | null;
    /** Lo que la calibración multiplica a la cifra "si juega" (ver metodología). */
    calibration?: number | null;
  } | null;
  valuePerCredit: number | null;
  valueProjected: number | null;
  valueMarket: number | null;
  bargainScore: number | null;
  /** Puntos que proyecta por encima de lo normal a su precio: lo que mide el índice. */
  valueOverPrice?: number | null;
  schedule: { difficulty: number | null; next?: NextGame | null };
  match: { method: string | null; confidence: number | null };
  /** Qué pasa con su precio si rinde lo proyectado. Null en entrenadores sin
   *  precio o en quien no tiene proyección. */
  outlook?: Outlook | null;
  /** Opcionales: un players.json anterior al parte de lesiones no los trae. */
  availability?: Availability | null;
  /** False si está en el mercado pero no inscrito en la Euroliga. */
  registered?: boolean;
}

/** El partido de su club en la jornada que viene. */
export interface NextGame {
  date: string;
  /** Jornada del partido: la vigente o, si su club ya la jugó, la siguiente. */
  round?: number;
  /** El partido es de una jornada posterior a la vigente (su club ya la jugó). */
  ahead?: boolean;
  /** Turno de la jornada (día): entre turnos se puede cambiar quinteto y capitán. */
  turn: number;
  turns: number;
  opponent: string;
  home: boolean;
  /** Días desde su último partido. */
  restDays: number | null;
  /** Dos partidos en la misma semana (lunes a domingo). */
  doubleWeek: boolean;
  winProb: number;
  expectedMargin: number;
}

export interface Outlook {
  /** Puntos fantasy con los que su precio no se mueve. */
  breakEven: number;
  /** Variación de precio esperada (créditos) si puntúa lo proyectado. */
  expectedChange: number;
  /** Probabilidad de superar el umbral, con una normal (proyección, sd). */
  riseProb: number;
  sd: number;
  /** Percentiles 25 y 75 de su puntuación (errores reales de su nivel de proyección). */
  floor: number;
  ceiling: number;
  /** La horquilla es de lo que hace SI juega: el riesgo de que no juegue va
   *  aparte, en `playProb`. Sin esta marca (datos anteriores a nov. de 2026)
   *  la horquilla lo llevaba mezclado. */
  bandIfPlays?: boolean;
  /** Percentil 90: el techo que importa para elegir capitán. */
  p90?: number;
}

/** [intentos, anotados] por zona, en el orden de `meta.league.zoneKeys`. */
export type ZoneCounts = Array<[number, number]>;

export interface ShotDetail {
  seasons: string[];
  zones: ZoneCounts;
  current: ZoneCounts;
  /** Tiros de esta temporada: [x, y, anotado, valor], en cm respecto al aro. */
  dots: Array<[number, number, number, number]>;
  profile: {
    attempts: number;
    pointsPerShot: number;
    threeRate: number;
    rimRate: number;
    fastbreak: number;
    secondChance: number;
  };
}

export interface OnOff {
  onNet: number | null;
  offNet: number | null;
  onOrtg: number | null;
  onDrtg: number | null;
  offOrtg: number | null;
  offDrtg: number | null;
  diff: number | null;
  onPoss: number;
  offPoss: number;
}

export interface CourtDetail {
  seasons: string[];
  games: number;
  minutes: number;
  /** Q1, Q2, Q3, Q4 y prórrogas, por partido. */
  periodMinutes: number[];
  clutchMinutes: number;
  clutchGames: number;
  usage: number | null;
  onOff: OnOff;
}

export type MixKey =
  | "points"
  | "rebounds"
  | "assists"
  | "steals"
  | "blocks"
  | "foulsDrawn"
  | "winBonus"
  | "missedFg"
  | "missedFt"
  | "turnovers"
  | "foulsCommitted"
  | "blocksAgainst";

export interface MixDetail {
  season: string;
  games: number;
  /** Media por partido, ya con signo: las acciones que restan van en negativo. */
  parts: Record<MixKey, number>;
}

export interface OfficialMetric {
  key: string;
  label: string;
  value: number;
  format: "pct";
  percentile: number | null;
  higherIsBetter: boolean;
}

export interface OfficialDetail {
  season: string;
  games: number;
  minutes: number;
  doubleDoubles: number;
  starts: number;
  position: string | null;
  poolSize: number;
  metrics: OfficialMetric[];
}

/** Series largas, en su propio fichero para no engordar el listado. */
export interface PlayerDetail {
  priceHistory: PricePoint[];
  recent: GameLine[];
  fixtures: Fixture[];
  shots?: ShotDetail;
  court?: CourtDetail;
  mix?: MixDetail;
  official?: OfficialDetail;
}

export type DetailsIndex = Record<string, PlayerDetail>;

/** Índices reconstruidos desde los boxscores. `null` cuando el club no tiene
 *  histórico — un recién llegado no es un equipo con ceros. */
export interface TeamBox {
  games: number | null;
  wins: number | null;
  losses: number | null;
  ppg: number | null;
  papg: number | null;
  offRating: number | null;
  defRating: number | null;
  netRating: number | null;
  pace: number | null;
  efg: number | null;
  tovRate: number | null;
  orbRate: number | null;
  ftRate: number | null;
  astPerGame: number | null;
  threeRate: number | null;
}

/** Colores derivados del escudo, fijados en data/overrides/club_colors.csv.
 *  `halo` pinta el fondo del retrato; `stat*` los aros de estadística. */
export interface ClubColors {
  halo: string | null;
  statDark: string | null;
  statLight: string | null;
}

export interface Team {
  code: string;
  name: string | null;
  short: string | null;
  country: string | null;
  crest: string | null;
  offense: number | null;
  defense: number | null;
  netRating: number | null;
  winRate: number | null;
  games: number | null;
  ratingSource: string | null;
  difficulty: number | null;
  fixtures: Fixture[];
  box?: TeamBox | null;
  colors?: ClubColors | null;
  allowed?: Allowed | null;
  upcoming?: Upcoming[];
  quarters?: {
    current: QuarterSplit | null;
    prior: QuarterSplit | null;
    currentSeason: string;
    priorSeason: string;
  };
  lineups?: TeamLineup[];
}

/** Puntos fantasy por partido que sacan contra él los rivales de cada puesto,
 *  encogidos hacia el año pasado. `index`: 1,10 = un 10 % más que la media. */
export interface Allowed {
  games: number;
  G: number | null;
  F: number | null;
  C: number | null;
  all: number | null;
  index: { G: number | null; F: number | null; C: number | null; all: number | null };
}

export interface Upcoming {
  round: number;
  opponent: string;
  home: boolean;
  date: string | null;
}

export interface QuarterSplit {
  games: number;
  for: number[];
  against: number[];
  overtimes: number;
}

export interface TeamLineup {
  players: string[];
  names: string[];
  ids: Array<number | null>;
  minutes: number;
  games: number;
  pointsFor: number;
  pointsAgainst: number;
  possessions: number;
  net: number | null;
}

export interface LineupPlayer {
  key: string;
  /** Null en los entrenadores: no cruzan con el censo oficial. */
  name: string | null;
  position: Position;
  club: string;
  price: number;
  projection: number;
}

export interface Lineup {
  available: boolean;
  reason?: string;
  method?: string;
  budget?: number;
  totalPrice?: number;
  /** Suma llana de los diez. NO es lo que se puntúa. */
  totalProjection?: number;
  /** Lo que de verdad puntuaría: capitán ×2, banquillo ×0,5, entrenador. */
  scoredProjection?: number;
  captain?: string | null;
  /** Claves de los cinco del quinteto; el capitán sale de aquí. */
  starters?: string[];
  /** El sexto hombre, que también puntúa al 100 %. */
  sixth?: string | null;
  /** Los cuatro que puntúan a la mitad. */
  bench?: string[];
  coach?: LineupPlayer | null;
  players?: LineupPlayer[];
}

export interface Meta {
  season: string;
  seasonLabel: string;
  generatedAt: string;
  currentRound: number;
  totalRounds: number;
  hasPrices: boolean;
  priceSnapshots: number;
  lastPriceCapture: string | null;
  /** Última vez que se consultó el mercado, aunque no hubiera cambios. */
  lastPriceCheck?: string | null;
  performanceSource: { source: string | null; isBaseline: boolean; games: number };
  teamStrengthSource: string | null;
  players: number;
  matched: number;
  matchRate: number;
  budget: number;
  coachGames: number;
  warnings: string[];
  priceFreshness?: PriceFreshness;
  matchModel?: { homeAdvantage: number; marginSd: number };
  schedule?: {
    round: number;
    turns: number;
    doubleWeekClubs: string[];
    /** Partidos de la jornada vigente y cuántos se han jugado. */
    roundGames?: number;
    roundPlayed?: number;
    /** Clubes que ya han jugado la vigente: su próximo partido es de la siguiente. */
    aheadClubs?: string[];
  };
  /** Último `efa verify`: cuántos jugadores cuadran al decimal con el juego. */
  formulaCheck?: FormulaCheck | null;
  modelBacktest?: ModelBacktest | null;
  injuries?: InjuriesMeta;
  priceModel?: PriceModel;
  league?: LeagueRef;
}

export interface FormulaCheck {
  ok: boolean;
  checkedAt: string | null;
  players: number;
  exact: number;
  exactShare: number;
  /** Parte de jugadores a 0,15 puntos o menos de la media del juego: la que decide `ok`. */
  closeShare?: number;
  meanAbsoluteError: number;
  coaches: { coaches: number; maxAbsError: number } | null;
  /** Jugadores a los que el juego apuntó menos faltas que el acta oficial. */
  foulGap: { players: number; fouls: number } | null;
  /** Clubes que acababan de jugar al comprobar: se comparan en la siguiente. */
  settlingClubs?: string[];
}

export interface BacktestScore {
  mae: number;
  rmse: number;
  bias: number;
}

/** `efa backtest`: cada partido predicho solo con los anteriores. */
export interface ModelBacktest {
  generatedAt: string;
  /** Parámetros del modelo v2 (projection.PARAMS). */
  params?: { minutes_prior_games?: number; league_minutes_scale?: boolean } & Record<string, number | boolean>;
  season?: {
    code: string;
    n: number;
    v2: BacktestScore;
    mean?: BacktestScore;
    byGames?: Record<string, { n: number; v2: number; mean?: number }>;
    zQuantiles?: Record<string, number>;
  };
  current?: {
    code: string;
    n: number;
    rounds?: number;
    v2: BacktestScore;
    mean?: BacktestScore;
    prior_mean?: BacktestScore;
    byGames?: Record<string, { n: number; v2: number; mean?: number }>;
    zQuantiles?: Record<string, number>;
    /** Error medio quitando cada pieza del modelo: rival, campo, las dos, y
     *  con los minutos de toda la temporada en vez de los recientes. */
    ablation?: { noOpponent?: number; noHome?: number; plain?: number; seasonMinutes?: number };
    /** Primera jornada predicha con los parámetros ya fijados. */
    frozenFromRound?: number;
    /** El error solo desde esa jornada: lo único que el modelo no había visto. */
    afterFreeze?: { n: number; rounds?: number; v2: BacktestScore; mean?: BacktestScore };
    /** Las horquillas, probadas hacia delante: parte de resultados dentro del
     *  p25–p75 (tendría que ser 0,5) y por encima del p90 (0,1). */
    bandCheck?: { n: number; inside: number; aboveP90: number };
    /** El modelo con la calibración aplicada hacia delante. */
    v2c?: BacktestScore;
    /** Recta real ~ proyectado con la que se calibra la proyección publicada. */
    calibration?: { slope: number; intercept: number; n: number };
    /** Sesgo (proyectado − real) de quien proyecta 15 o más, sin y con calibración. */
    topBias?: { n: number; raw: number; calibrated: number };
  };
  coach?: { code: string; n: number; model: number; mean: number | null };
  /** Lo que publicó la web antes de cada jornada frente a lo que pasó. */
  published?: PublishedBacktest;
}

export interface PublishedScore {
  mae: number;
  rmse?: number;
  bias: number;
  spearman: number;
}

export interface ErrorGap {
  diff: number;
  low: number;
  high: number;
}

/** Puntos de los elegidos por la web y por la media, con el intervalo del 95 %
 *  de la diferencia (remuestreo por jornada). */
export interface DecisionGap {
  rounds: number;
  model: number;
  baseline: number;
  diff: number;
  low: number;
  high: number;
  wins: number;
}

export interface PublishedBacktest {
  rounds: Array<{
    round: number;
    n: number;
    model: PublishedScore;
    mean: PublishedScore;
    /** La media de cada jugador por la misma probabilidad de jugar que el modelo. */
    meanPlay?: PublishedScore;
    biasExpensiveIfPlays?: number | null;
    playProb?: Record<string, { n: number; predicted: number | null; real: number }>;
    bandCoverage?: number;
    riseBrier?: number;
    riseBrierConstant?: number;
    changeMae?: number;
    changeMaeZero?: number;
    /** El once óptimo de lo publicado: lo que proyectaba, lo que puntuó y el
     *  mejor posible sabiendo ya los resultados. */
    lineup?: {
      projected: number;
      real: number;
      best: number | null;
      withCoach: boolean;
      /** Lo que puntuó el once que habría salido de la línea base. */
      baseline?: number;
    };
  }>;
  total: {
    n: number;
    model: Partial<PublishedScore>;
    mean: Partial<PublishedScore>;
    meanPlay?: Partial<PublishedScore>;
    /** Diferencia de error con cada línea base e intervalo del 95 %
     *  (remuestreo por jugador). Negativo: el modelo se equivoca menos. */
    versus?: {
      players?: number;
      mean?: { mae: ErrorGap; rmse: ErrorGap };
      meanPlay?: { mae: ErrorGap; rmse: ErrorGap };
    };
    /** Lo que puntuaron los que elegiría la web, decisión a decisión. */
    decisions?: {
      rounds: number;
      sign?: DecisionGap & { hit?: number };
      captain?: DecisionGap;
      coach?: DecisionGap;
      sell?: { low?: { n: number; fell: number }; high?: { n: number; fell: number } };
    } | null;
    lineupWins?: { rounds: number; model: number; modelAvg: number; baselineAvg: number } | null;
    playProb?: Record<string, { n: number; predicted: number | null; real: number }>;
  };
}

/** ¿El último snapshot lleva ya la revalorización de la última jornada? */
export interface PriceFreshness {
  stale: boolean;
  capturedAt: string | null;
  lastGameAt: string | null;
  round: number | null;
  reason: string | null;
  /** Jugadores con precio pendiente distinto del del juego. */
  pending: number;
  /** Partidos de esa jornada y cuántos se habían jugado al construir los datos. */
  roundGames?: number | null;
  roundPlayed?: number | null;
}

/** plus = a·puntos + b·precio + c, ajustado sobre el último snapshot. */
export interface PriceModel {
  a: number;
  b: number;
  c: number;
  r2: number;
  n: number;
  source: string;
}

export interface LeagueRef {
  zones: ZoneCounts;
  zoneKeys: string[];
  zoneLabels: string[];
  allowed: { G: number; F: number; C: number; all: number };
  shotSeasons: string[];
  seasonLabels: Record<string, string>;
}

export interface InjuriesMeta {
  source: string | null;
  url?: string | null;
  /** Hora de la última actualización del parte, según la propia fuente. */
  updatedAt?: string | null;
  fetchedAt?: string | null;
  rows: number;
  matched: number;
  unmatched: string[];
  nextRound?: number;
  unregistered?: number;
  flagged?: { out: number; doubt: number; probable: number };
  /** Cada parte por separado, en orden de prioridad. */
  sources?: Array<{
    source: string;
    url?: string | null;
    updatedAt?: string | null;
    fetchedAt?: string | null;
    rows: number;
    matched: number;
    flagged: number;
  }>;
}

export interface MatchRow {
  fantaking_id: number;
  fantaking_name: string;
  fantaking_team: string;
  club_code: string | null;
  person_code: string | null;
  official_name: string | null;
  match_method: string;
  match_confidence: number;
}
