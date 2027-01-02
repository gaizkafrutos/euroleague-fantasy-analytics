/* Tests unitarios de la lógica de `src/lib` que no depende del navegador:
 * formato, etiquetas de jornada, códigos de club y escalas.
 *
 * Sin dependencias nuevas: el runner es el de Node (`node --test`) y los
 * módulos se compilan al vuelo con el TypeScript que ya tiene el proyecto,
 * igual que hace `verify-squad.cjs`.
 *
 * Uso: npm test
 */
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const Module = require("node:module");
const { test } = require("node:test");
const ts = require("typescript");

const root = path.join(__dirname, "..");
const cache = new Map();

/** Carga un módulo de `src/` (TypeScript o JSON), resolviendo el alias `@/`. */
function load(request, from = path.join(root, "src", "lib")) {
  const base = request.startsWith("@/") ? path.join(root, "src", request.slice(2)) : path.resolve(from, request);
  const file = [base, `${base}.ts`, `${base}.tsx`].find((candidate) => fs.existsSync(candidate) && fs.statSync(candidate).isFile());
  if (!file) return require(request);
  if (cache.has(file)) return cache.get(file).exports;
  const mod = new Module(file);
  cache.set(file, mod);
  if (file.endsWith(".json")) {
    mod.exports = JSON.parse(fs.readFileSync(file, "utf8"));
    return mod.exports;
  }
  const compiled = ts.transpileModule(fs.readFileSync(file, "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true },
  }).outputText;
  mod.require = (next) => load(next, path.dirname(file));
  mod._compile(compiled, file);
  return mod.exports;
}

const format = load("@/lib/format");
const projection = load("@/lib/projection");
const clubs = load("@/lib/clubs");
const advanced = load("@/lib/advanced");
const squad = load("@/lib/squad");
const matchday = load("@/lib/matchday");
const data = load("@/lib/data");
const finder = load("@/lib/search");

/* ------------------------------------------------------------------ nombres */

test("el nombre se enseña con el de pila delante", () => {
  assert.equal(format.prettyName("VEZENKOV, SASHA"), "Sasha Vezenkov");
  assert.equal(format.prettyName("MILLER-MCINTYRE, CODI"), "Codi Miller-McIntyre");
  assert.equal(format.prettyName("BALDWIN IV, WADE"), "Wade Baldwin IV");
  assert.equal(format.prettyName("LAWSON, A.J."), "A.J. Lawson");
  assert.equal(format.prettyName(null), "—");
});

test("dos iniciales no son un nombre: TJ, RJ, KC", () => {
  assert.equal(format.prettyName("SHORTS, TJ"), "TJ Shorts");
  assert.equal(format.prettyName("COLE, RJ"), "RJ Cole");
  assert.equal(format.prettyName("JONES, KC"), "KC Jones");
});

test("pero un nombre de dos letras sigue siendo un nombre", () => {
  assert.equal(format.prettyName("KLINTMAN, BO"), "Bo Klintman");
  assert.equal(format.prettyName("BLAYZER, OZ"), "Oz Blayzer");
  assert.equal(format.prettyName("JEROME, TY"), "Ty Jerome");
});

test("sin nombre oficial se cae al del mercado", () => {
  assert.equal(format.displayName({ name: null, marketName: "T. Ennis" }), "T. Ennis");
});

/* ------------------------------------------------------------------ cifras */

test("las cifras van con coma y un decimal", () => {
  assert.equal(format.num(22.54), "22,5");
  assert.equal(format.num(22.54, 2), "22,54");
  assert.equal(format.num(147.44, 0), "147");
  assert.equal(format.num(null), "—");
  assert.equal(format.credits(16.7), "16,7 cr");
});

test("el signo va con lo que se enseña: nunca «−0,0»", () => {
  assert.equal(format.signed(0.26), "+0,3");
  assert.equal(format.signed(-1.24), "−1,2");
  assert.equal(format.signed(-0.04), "0,0");
  assert.equal(format.signed(0.04), "0,0");
  assert.equal(format.signed(-0.004, 2), "0,00");
  assert.equal(format.signed(-0.006, 2), "−0,01");
  assert.equal(format.signed(null), "—");
});

test("los porcentajes no llevan decimales salvo que se pidan", () => {
  assert.equal(format.percent(0.954), "95%");
  assert.equal(format.percent(0.1234, 1), "12,3%");
});

/* ------------------------------------------------------------------ fechas */

test("las horas son las de la península, no las del servidor", () => {
  // 00:50 UTC del 12 de noviembre es la 01:50 en Madrid (invierno).
  const winter = format.dateTime("2026-11-12T00:50:28Z");
  assert.match(winter, /12 de noviembre/);
  assert.match(winter, /01:50/);
  // En verano son dos horas, y un partido de las 22:30 UTC cae al día siguiente.
  const summer = format.dateTime("2026-06-30T22:30:00Z");
  assert.match(summer, /1 de julio/);
  assert.match(summer, /00:30/);
  assert.equal(format.dateShort("2026-06-30T22:30:00Z").replace(/\s+/g, " "), "1 jul");
  assert.equal(format.dateTime(null), "—");
  assert.equal(format.dateTime("no es una fecha"), "—");
});

/* ------------------------------------------------------------------ jornada */

const game = (extra) => ({
  date: "2026-11-13T19:30:00Z", turn: 3, turns: 3, opponent: "BAR", home: true,
  restDays: 8, doubleWeek: false, winProb: 0.7, expectedMargin: 6, ...extra,
});

test("el turno se dice solo si la jornada tiene varios días", () => {
  assert.equal(projection.turnLabel(game()), "T3");
  assert.equal(projection.turnLabel(game(), true), "turno 3");
  assert.equal(projection.turnLabel(game({ turn: 1, turns: 1 })), null);
  assert.equal(projection.turnLabel(null), null);
});

test("quien ya ha jugado la jornada lleva la de su próximo partido", () => {
  const ahead = game({ round: 12, ahead: true, turn: 1, turns: 2 });
  assert.equal(projection.turnLabel(ahead), "J12 · T1");
  assert.equal(projection.turnLabel(ahead, true), "jornada 12, turno 1");
  assert.equal(projection.turnLabel(game({ round: 12, ahead: true, turn: 1, turns: 1 })), "J12");
  // Datos anteriores al cambio, sin la marca: como antes.
  assert.equal(projection.turnLabel(game({ round: 11 })), "T3");
});

test("jornada en juego: se ha jugado algo y queda algo", () => {
  assert.deepEqual(projection.roundInPlay({ roundGames: 10, roundPlayed: 2 }), { played: 2, games: 10 });
  assert.equal(projection.roundInPlay({ roundGames: 10, roundPlayed: 0 }), null);
  assert.equal(projection.roundInPlay({ roundGames: 10, roundPlayed: 10 }), null);
  assert.equal(projection.roundInPlay({}), null);
  assert.equal(projection.roundInPlay(null), null);
});

test("el rival sale con el código que se lee, no con el de la API", () => {
  assert.equal(projection.fixtureLabel(game({ opponent: "ULK", home: false })), "@ FEN");
  assert.equal(projection.fixtureLabel(game({ opponent: "PAM" })), "vs VAL");
  assert.equal(projection.fixtureName(game({ opponent: "RED", home: false })), "@ Crvena Zvezda");
  assert.equal(projection.fixtureLabel(null), "—");
});

test("lo que ha hecho el óptimo publicado frente a lo que proyectaba", () => {
  const rounds = [
    { lineup: { projected: 150, real: 160 } },
    { lineup: { projected: 160, real: 120 } },
    { lineup: { projected: 152, real: 152 } },
    {},
  ];
  assert.deepEqual(projection.optimalTrack({ rounds }), { rounds: 3, projected: 154, real: 144 });
  // Con menos de tres jornadas no se saca una media.
  assert.equal(projection.optimalTrack({ rounds: rounds.slice(0, 2) }), null);
  assert.equal(projection.optimalTrack(null), null);
});

/* ------------------------------------------------------ parte de lesiones */

const player = (extra = {}) => ({ isCoach: false, availability: null, registered: true, ...extra });
const form = (missed) => ({ last5: 0, of5: 5, missed });

test("sin parte de lesiones se avisa de quien no juega, sin descontarle nada", () => {
  assert.equal(projection.absenceNote(player({ playForm: form(1) })), null);
  assert.match(projection.absenceNote(player({ playForm: form(4) })), /^Lleva 4 partidos sin jugar/);
  assert.equal(projection.absenceNote(player({ playForm: form(null) }), true), "sin debutar");
  // Con parte ya lo dice el parte; y los datos anteriores no traen `playForm`.
  assert.equal(projection.absenceNote(player({ availability: { level: "doubt" }, playForm: form(4) })), null);
  assert.equal(projection.absenceNote(player()), null);
  assert.equal(projection.playRisk(player({ playProb: 1 })), null);
});

test("no se recomienda a bajas, sin inscribir ni fuera de la rotación", () => {
  assert.equal(squad.isSignable(player({ playForm: form(2) })), true);
  assert.equal(squad.isSignable(player({ playForm: form(3) })), false);
  assert.equal(squad.isSignable(player({ playForm: form(null) })), false);
  assert.equal(squad.isSignable(player({ availability: { level: "out" } })), false);
  assert.equal(squad.isSignable(player({ registered: false })), false);
  assert.equal(squad.isSignable(player()), true);
});

test("el próximo partido de cada club cuadra con el de su rival", () => {
  for (const { code } of data.teams) {
    const match = matchday.clubMatch(code);
    if (!match) continue;
    assert.ok(match.next.winProb > 0 && match.next.winProb < 1);
    assert.equal(match.next.winProb > 0.5, match.next.expectedMargin > 0);
    if (match.coach) assert.equal(match.coach.club, code);
    const rival = matchday.clubMatch(match.next.opponent);
    if (rival?.next.opponent !== code) continue; // El rival ya está en otra jornada.
    assert.notEqual(rival.next.home, match.next.home);
    assert.ok(Math.abs(rival.next.winProb + match.next.winProb - 1) < 0.01);
  }
});

/* ------------------------------------------------------------------ clubes */

test("códigos y nombres de club", () => {
  assert.equal(clubs.clubAbbr("IST"), "EFE");
  assert.equal(clubs.clubAbbr("TEL"), "MTA");
  assert.equal(clubs.clubAbbr("BAR"), "BAR");
  assert.equal(clubs.clubName("MAD"), "Real Madrid");
  assert.equal(clubs.clubName("XXX"), "XXX");
  assert.equal(clubs.clubName(null), "—");
});

/* ------------------------------------------------------------------ escalas */

test("lo que concede un rival frente a la media, en cinco tramos", () => {
  assert.equal(advanced.sequentialClass(1.12), 5);
  assert.equal(advanced.sequentialClass(1.04), 4);
  assert.equal(advanced.sequentialClass(1.0), 3);
  assert.equal(advanced.sequentialClass(0.95), 2);
  assert.equal(advanced.sequentialClass(0.75), 1);
  assert.equal(advanced.sequentialClass(null), 3);
});

test("el umbral de revalorización sale del modelo de precio publicado", () => {
  const meta = load("@/data/meta.json");
  const model = meta.priceModel;
  const expected = (-model.c - model.b * 10) / model.a;
  assert.ok(Math.abs(advanced.breakEvenAt(10) - expected) < 1e-9);
  // Más caro, más puntos para mantener el precio.
  assert.ok(advanced.breakEvenAt(18) > advanced.breakEvenAt(6));
});

/* ---------------------------------------------------------------- búsqueda */

const people = [
  ["Sasha Vezenkov", "S. Vezenkov", "Olympiacos"],
  ["Facundo Campazzo", "F. Campazzo", "Real Madrid Baloncesto"],
  ["Codi Miller-McIntyre", "C. Miller-McIntyre", "Crvena Zvezda"],
  ["A.J. Lawson", "A. Lawson", "Dubai Basketball"],
  ["Nikola Đurišić", "N. Djurisic", "Crvena Zvezda"],
  ["Devon Hall", "D. Hall", "Baskonia"],
  ["Mario Realini", "M. Realini", "Dubai Basketball"],
].map(([name, market, club]) => ({ name, key: finder.searchKey([name, market], [club]) }));
const find = (query) => finder.search(people, query, (row) => row.key).map((row) => row.name);

test("se busca sin tildes, por apellido, con guiones y con iniciales", () => {
  assert.deepEqual(find("vez"), ["Sasha Vezenkov"]);
  assert.deepEqual(find("VEZENKOV sasha"), ["Sasha Vezenkov"]);
  assert.deepEqual(find("durisic"), ["Nikola Đurišić"]);
  assert.deepEqual(find("Đuri"), ["Nikola Đurišić"]);
  assert.deepEqual(find("mcint"), ["Codi Miller-McIntyre"]);
  assert.deepEqual(find("aj law"), ["A.J. Lawson"]);
  assert.deepEqual(find("a.j."), ["A.J. Lawson"]);
});

test("el nombre va antes que el club, y se pueden juntar", () => {
  assert.deepEqual(find("real"), ["Mario Realini", "Facundo Campazzo"]);
  assert.deepEqual(find("campazzo real"), ["Facundo Campazzo"]);
  assert.deepEqual(find("campazzo zvezda"), []);
});

test("«basket» no llena la lista de media liga", () => {
  assert.deepEqual(find("bask"), ["Devon Hall"]);
  assert.deepEqual(find("dubai basketball"), ["A.J. Lawson", "Mario Realini"]);
});

test("con una letra no se busca todavía", () => {
  assert.deepEqual(find("v"), []);
  assert.deepEqual(find("  "), []);
});

/* Contraste WCAG de dos colores #rrggbb. */
function contrast(a, b) {
  const light = (hex) => {
    const [r, g, bl] = [1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16) / 255).map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
    return 0.2126 * r + 0.7152 * g + 0.0722 * bl;
  };
  const [hi, lo] = [light(a), light(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

test("el texto se lee sobre el color de los 20 clubes", () => {
  const { CLUB_COLORS } = load("@/lib/club-colors");
  assert.equal(Object.keys(CLUB_COLORS).length, 20);
  for (const [club, { bg, ink }] of Object.entries(CLUB_COLORS)) {
    assert.ok(contrast(bg, ink) >= 4.5, `${club}: ${contrast(bg, ink).toFixed(2)}`);
  }
});

test("los textos de la paleta cumplen AA sobre los tres fondos", () => {
  const read = (file) => fs.readFileSync(path.join(root, "src/app/styles", file), "utf8");
  const css = read("01-tokens.css");
  const token = (name) => css.match(new RegExp(`--${name}: (#[0-9a-f]{6});`))[1];
  const check = (ink, bg) => assert.ok(contrast(token(ink), token(bg)) >= 4.5, `${ink} sobre ${bg}`);
  for (const ink of ["ink", "ink-2", "ink-3", "brand-ink", "pos", "neg"]) {
    for (const bg of ["bg", "bg-raised", "bg-sunken"]) check(ink, bg);
  }
  for (const step of [1, 2, 3, 4, 5]) check(`seq-ink-${step}`, `seq-${step}`);
  check("on-brand", "brand");
  check("on-brand-mark", "pos");
  check("on-slate", "slate");
  // Barras, puntos y bordes: 3:1 sobre el fondo de la página.
  assert.ok(contrast(token("line-strong"), token("bg")) >= 3, "marcas de los gráficos");

  // Iconos, tarjeta y barra del navegador no leen el CSS: que no se separen de él.
  const { BRAND_RASTER, BAR } = load("@/lib/brand");
  assert.equal(BRAND_RASTER.bg, token("brand"));
  assert.equal(BAR.page, token("bg"));
  assert.equal(BAR.home, token("noche"));
  for (const ink of ["ink", "ink2", "ink3", "brand"]) assert.ok(contrast(BRAND_RASTER[ink], BRAND_RASTER.bg) >= 4.5, `tarjeta: ${ink}`);
});

/* ------------------------------------------------------------------ duelo */
const duel = load("@/lib/duel");
const fighter = (over) => ({
  id: 1, name: "Ana Uno", surname: "Uno", club: "X", position: "G", isCoach: false, price: 10, projectedFp: 12, valueProjected: 1.2,
  expectedMinutes: 25, difficulty: 50, riseProb: 0.4, extra: 0, availability: null, out: false, fit: true, next: null, ...over,
});

test("duelo: el que proyecta más y cuesta menos gana", () => {
  const result = duel.verdict(fighter({}), fighter({ surname: "Dos", projectedFp: 9, price: 11 }));
  assert.equal(result.pick, 0);
  assert.equal(result.title, "Ficha a Uno");
  assert.match(result.lines.join(" "), /3,0 puntos más y encima cuesta 1,0 crédito menos/);
  assert.match(result.lines.join(" "), /59 de cada 100/);
});

test("duelo: con menos de un punto están igualados y decide el precio", () => {
  const result = duel.verdict(fighter({}), fighter({ surname: "Dos", projectedFp: 11.4, price: 8 }));
  assert.equal(result.pick, 1);
  assert.match(result.title, /Igualados: ficha a Dos/);
  const same = duel.verdict(fighter({}), fighter({ surname: "Dos", projectedFp: 11.6 }));
  assert.equal(same.pick, null);
  assert.equal(same.title, "Igualados");
});

test("duelo: el caro que puntúa más no se vende como ganador absoluto", () => {
  const result = duel.verdict(fighter({ price: 16, projectedFp: 17, extra: -1 }), fighter({ surname: "Dos", extra: 2 }));
  assert.equal(result.title, "Uno si buscas puntos, Dos si te faltan créditos");
  assert.equal(result.pick, 1);
});

test("duelo: bajas y entrenadores", () => {
  const out = fighter({ out: true, projectedFp: 0, availability: "Baja indefinida" });
  assert.equal(duel.verdict(out, fighter({ surname: "Dos" })).pick, 1);
  assert.equal(duel.verdict(out, out).pick, null);
  assert.equal(duel.verdict(fighter({ isCoach: true }), fighter({})).pick, null);
  assert.ok(!duel.rounds(out, fighter({})).some((round) => round.key === "minutos"), "un lesionado no gana por minutos");
});

test("duelo: la franja se corre hacia el que pierde, también cuando gana el menor", () => {
  const list = duel.rounds(fighter({ difficulty: 20 }), fighter({ difficulty: 80 }));
  const calendar = list.find((round) => round.key === "calendario");
  assert.equal(calendar.winner, 0);
  assert.ok(calendar.share > 0.5);
  assert.equal(list.find((round) => round.key === "puntos").winner, null);
});

test("duelo: los rivales son del mismo puesto y nunca él mismo", () => {
  const all = [fighter({}), fighter({ id: 2, price: 10.5 }), fighter({ id: 3, position: "C" }), fighter({ id: 4, fit: false }), fighter({ id: 5, price: 20 })];
  assert.deepEqual(duel.rivals(all[0], all, 1).map((row) => row.id), [2]);
});

/* ------------------------------------------------------- perfil de equipo */
const profile = load("@/lib/team-profile");
const box = (over) => ({ games: 10, offRating: 110, defRating: 110, pace: 75, efg: 55, tovRate: 15, orbRate: 30, ftRate: 30, astPerGame: 19, threeRate: 40, ppg: 85, papg: 85, ...over });
const league = Array.from({ length: 20 }, (_, i) => box({ pace: 70 + i, tovRate: 10 + i, efg: 50 + i }));

test("perfil: el puesto cuenta al revés donde menos es mejor", () => {
  const all = profile.standings(league[0], league);
  assert.equal(all.find((item) => item.key === "pace").rank, 20);
  assert.equal(all.find((item) => item.key === "tovRate").rank, 1);
  assert.equal(all.find((item) => item.key === "tovRate").trait.name, "Cuida el balón");
  assert.equal(all.find((item) => item.key === "efg").trait.name, "Falla mucho");
});

test("perfil: solo destaca lo que se sale de la mitad de la tabla", () => {
  const middle = profile.standings(league[10], league).filter((item) => ["pace", "tovRate", "efg"].includes(item.key));
  assert.deepEqual(profile.traits(middle), []);
  const edge = profile.standings(league[19], league).filter((item) => ["pace", "tovRate", "efg"].includes(item.key));
  assert.equal(profile.traits(edge).length, 3);
});

test("perfil: quién se lleva los puntos del equipo", () => {
  const person = (club, position, fpAvg) => ({ club, position, isCoach: false, perf: { fpAvg, gamesPlayed: 10 } });
  const teams = ["A", "B"].map((code) => ({ code, box: box({}) }));
  const made = profile.output(teams[0], teams, [person("A", "G", 30), person("A", "C", 10), person("B", "G", 10), person("B", "C", 10)]);
  assert.equal(made.total, 40);
  assert.equal(made.rank, 1);
  assert.equal(made.best, "G");
  assert.equal(made.star.share, 0.75);
});
