// probe.mjs — load the game in headless Chrome, wait, dump yard state.
import { spawn } from "node:child_process";
const [url, waitMs] = process.argv.slice(2);
const CHROME = process.env.HOME + "/.cache/ms-playwright/chromium-1148/chrome-linux/chrome";
const PORT = 19500 + Math.floor(Math.random() * 300);
const chrome = spawn(CHROME, ["--headless=new", "--no-sandbox", "--disable-gpu", `--remote-debugging-port=${PORT}`, `--user-data-dir=/tmp/chrome-probe-${PORT}`, "about:blank"], { stdio: "ignore" });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const getJson = async (path) => {
  for (let i = 0; i < 50; i++) {
    try { const res = await fetch(`http://127.0.0.1:${PORT}${path}`); if (res.ok) return await res.json(); } catch {}
    await sleep(200);
  }
  throw new Error("no devtools");
};
let ws;
try {
  const targets = await getJson("/json/list");
  const page = targets.find((t) => t.type === "page");
  ws = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
  let id = 0; const pending = new Map();
  ws.onmessage = (m) => { const msg = JSON.parse(m.data); if (msg.id && pending.has(msg.id)) { pending.get(msg.id)(msg); pending.delete(msg.id); } };
  const send = (method, params = {}) => new Promise((resolve, reject) => { const mid = ++id; pending.set(mid, (msg) => msg.error ? reject(new Error(JSON.stringify(msg.error))) : resolve(msg.result)); ws.send(JSON.stringify({ id: mid, method, params })); });
  await send("Page.enable"); await send("Runtime.enable");
  await send("Emulation.setDeviceMetricsOverride", { width: 1280, height: 720, deviceScaleFactor: 1, mobile: false });
  await send("Page.navigate", { url });
  await sleep(Number(waitMs || 2000));
  const expr = `(() => { const y = window.__crashyard?.yard; if (!y) return 'no yard'; const bs = y.world.bodies.map(b => ({k:b.kind, x:Math.round(b.x), y:Math.round(b.y), vx:Math.round(b.vx), vy:Math.round(b.vy), s:b.static, sl:b.sleeping})); return JSON.stringify({n: bs.length, score: y.score, bodies: bs.slice(0, 25)}); })()`;
  const r = await send("Runtime.evaluate", { expression: expr, returnByValue: true });
  console.log(r.result.value);
} finally { try { ws?.close(); } catch {} chrome.kill("SIGKILL"); }
