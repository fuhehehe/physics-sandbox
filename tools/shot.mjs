// shot.mjs — Crashyard screenshot helper: drives headless Chrome over CDP,
// waits for window.__shotReady, then captures a JPEG.
// Usage: node shot.mjs <url> <out.jpg> [width] [height] [quality]
import { spawn } from "node:child_process";
import { writeFileSync } from "node:fs";

const [url, out, wArg, hArg, qArg] = process.argv.slice(2);
const width = Number(wArg || 1280);
const height = Number(hArg || 720);
const quality = Number(qArg || 85);

const CHROME = process.env.HOME + "/.cache/ms-playwright/chromium-1148/chrome-linux/chrome";
const PORT = 19400 + Math.floor(Math.random() * 400);
const chrome = spawn(CHROME, [
  "--headless=new", "--no-sandbox", "--disable-gpu", "--hide-scrollbars",
  `--remote-debugging-port=${PORT}`, `--user-data-dir=/tmp/chrome-shot-profile-${PORT}`,
  "about:blank",
], { stdio: "ignore" });

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const getJson = async (path) => {
  for (let i = 0; i < 50; i++) {
    try {
      const res = await fetch(`http://127.0.0.1:${PORT}${path}`);
      if (res.ok) return await res.json();
    } catch { /* not up yet */ }
    await sleep(200);
  }
  throw new Error("chrome devtools did not come up");
};

let ws;
try {
  const targets = await getJson("/json/list");
  const page = targets.find((t) => t.type === "page");
  ws = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
  let id = 0;
  const pending = new Map();
  const errors = [];
  ws.onmessage = (m) => {
    const msg = JSON.parse(m.data);
    if (msg.id && pending.has(msg.id)) { pending.get(msg.id)(msg); pending.delete(msg.id); }
    else if (msg.method === "Runtime.exceptionThrown") {
      errors.push(msg.params.exceptionDetails?.exception?.description || JSON.stringify(msg.params.exceptionDetails));
    } else if (msg.method === "Runtime.consoleAPICalled" && msg.params.type === "error") {
      errors.push(msg.params.args.map((a) => a.value ?? a.description ?? "").join(" "));
    }
  };
  const send = (method, params = {}) => new Promise((resolve, reject) => {
    const mid = ++id;
    pending.set(mid, (msg) => msg.error ? reject(new Error(JSON.stringify(msg.error))) : resolve(msg.result));
    ws.send(JSON.stringify({ id: mid, method, params }));
  });
  await send("Page.enable");
  await send("Runtime.enable");
  await send("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 1, mobile: false });
  await send("Page.navigate", { url });
  let ready = false;
  for (let i = 0; i < 100; i++) {
    await sleep(200);
    const r = await send("Runtime.evaluate", { expression: "window.__shotReady === true", returnByValue: true });
    if (r.result.value === true) { ready = true; break; }
  }
  if (!ready) throw new Error("page never became ready (window.__shotReady not set)");
  if (errors.length) console.log("page errors:\n" + errors.join("\n"));
  const shot = await send("Page.captureScreenshot", { format: "jpeg", quality });
  writeFileSync(out, Buffer.from(shot.data, "base64"));
  console.log(`wrote ${out}`);
} finally {
  try { ws?.close(); } catch {}
  chrome.kill("SIGKILL");
}
