/** El Safari del simulador de iPhone, manejado con Appium (puerto 4723). */
import { execFileSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { request } from "node:http";

export const OUT = process.argv[2];
export const BASE = process.env.BASE ?? "https://hoopiq-fantasy.vercel.app";
mkdirSync(OUT, { recursive: true });
export const wait = (ms) => new Promise((done) => setTimeout(done, ms));

const { devices } = JSON.parse(execFileSync("xcrun", ["simctl", "list", "devices", "available", "-j"]));
const IOS = process.env.IOS;
const runtime = Object.keys(devices).filter((key) => key.includes(IOS ? `iOS-${IOS}` : "iOS") && devices[key].length).sort().at(-1);
const MODEL = process.env.MODEL ?? "iPhone 17";
export const phone = devices[runtime].find((item) => item.name === MODEL) ?? devices[runtime].find((item) => item.name.startsWith("iPhone"));
console.log(runtime, phone.name, BASE);

const A = "http://127.0.0.1:4723";
/** Con `node:http` y no `fetch`, que corta a los cinco minutos: la primera vez hay que
 *  compilar el agente de Apple. */
export const call = (method, path, body) => new Promise((done, fail) => {
  const data = body ? JSON.stringify(body) : undefined;
  const ask = request(A + path, { method, headers: { "content-type": "application/json", ...(data ? { "content-length": Buffer.byteLength(data) } : {}) } }, (answer) => {
    const parts = [];
    answer.on("data", (part) => parts.push(part));
    answer.on("end", () => {
      const { value } = JSON.parse(Buffer.concat(parts).toString());
      if (answer.statusCode >= 400) fail(new Error(`${path}: ${value?.message}`));
      else done(value);
    });
  });
  ask.on("error", fail);
  ask.end(data);
});
for (let k = 0; k < 60; k++) {
  if (await fetch(A + "/status").then((r) => r.ok, () => false)) break;
  await wait(1000);
}
const ask = {
  capabilities: {
    alwaysMatch: {
      platformName: "iOS",
      browserName: "Safari",
      "appium:automationName": "XCUITest",
      "appium:udid": phone.udid,
      "appium:wdaLaunchTimeout": 900000,
      "appium:wdaConnectionTimeout": 900000,
      "appium:simulatorStartupTimeout": 600000,
      "appium:webviewConnectTimeout": 60000,
      "appium:newCommandTimeout": 600,
      "appium:connectHardwareKeyboard": false,
      "appium:forceSimulatorSoftwareKeyboardPresence": true,
      "appium:safariInitialUrl": BASE + "/mercado",
    },
    firstMatch: [{}],
  },
};
// La primera vez el simulador va lento y el depurador de Safari no siempre contesta.
const start = async (left) => call("POST", "/session", ask).catch(async (error) => {
  console.log("sin sesión:", String(error.message).slice(0, 160));
  if (!left) throw error;
  await wait(20000);
  return start(left - 1);
});
const session = await start(3);
export const S = `/session/${session.sessionId}`;
export const js = (script, args = []) => call("POST", `${S}/execute/sync`, { script, args });
export const context = (name) => call("POST", `${S}/context`, { name });
await wait(8000);
const contexts = await call("GET", `${S}/contexts`);
console.log("contextos", contexts);
export const WEB = contexts.find((name) => name.startsWith("WEBVIEW"));

export async function finger(points) {
  // points: [x, y, ms que tarda en llegar]
  const actions = [{ type: "pointerMove", duration: 0, x: points[0][0], y: points[0][1] }, { type: "pointerDown", button: 0 }];
  for (const [x, y, ms] of points.slice(1)) actions.push(x === null ? { type: "pause", duration: ms } : { type: "pointerMove", duration: ms, x, y });
  actions.push({ type: "pointerUp", button: 0 });
  await call("POST", `${S}/actions`, { actions: [{ type: "pointer", id: "dedo", parameters: { pointerType: "touch" }, actions }] });
}


export async function shot(name) {
  await context("NATIVE_APP");
  writeFileSync(`${OUT}/${name}.png`, Buffer.from(await call("GET", `${S}/screenshot`), "base64"));
}
export async function open(path, ms = 4500) {
  await context(WEB);
  await call("POST", `${S}/url`, { url: BASE + path });
  for (let k = 0; k < 30; k++) {
    if (await js(`return document.readyState === "complete" && location.href.startsWith("${BASE}") && Boolean(document.querySelector("main h1, main .mk, main section"))`).catch(() => false)) break;
    await wait(1000);
  }
  await wait(ms);
  await clear();
  await context(WEB);
}
/** El globo de bienvenida de Safari 26 se queda con los toques. */
let cleared = false;
async function clear() {
  if (cleared || !phone.name.includes("17")) return;
  await context("NATIVE_APP");
  const found = await call("POST", `${S}/element`, { using: "-ios predicate string", value: 'type == "XCUIElementTypeButton" AND label == "Close" AND visible == 1' }).catch(() => null);
  if (found) { await call("POST", `${S}/element/${Object.values(found)[0]}/click`, {}); await wait(1200); cleared = true; }
  console.log("globo de Safari:", Boolean(found));
}
/** Busca por su nombre accesible, como VoiceOver, y devuelve el elemento nativo. */
export async function native(label, type = "*") {
  await context("NATIVE_APP");
  const found = await call("POST", `${S}/element`, { using: "-ios predicate string", value: `${type === "*" ? "" : `type == "XCUIElementType${type}" AND `}label == "${label}" AND visible == 1` });
  return Object.values(found)[0];
}
export async function tap(label, type) {
  const id = await native(label, type);
  const box = await call("GET", `${S}/element/${id}/rect`);
  await finger([[Math.round(box.x + box.width / 2), Math.round(box.y + box.height / 2)], [null, null, 60]]);
  return box;
}
export const type = async (text) => {
  await context("NATIVE_APP");
  await call("POST", `${S}/execute/sync`, { script: "mobile: keys", args: [{ keys: [...text] }] });
};
export const end = () => call("DELETE", S).catch(() => {});
