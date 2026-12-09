// Records a demo video of the checker with headless Chromium (CDP screencast) + ffmpeg. No npm deps.
import { spawn, execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const CHROME = process.argv[2], FFMPEG = process.argv[3], OUT = process.argv[4], URL0 = process.argv[5];
const FR = path.join(path.dirname(OUT), "frames"); fs.rmSync(FR, { recursive: true, force: true }); fs.mkdirSync(FR, { recursive: true });
const prof = path.join(path.dirname(OUT), "prof"); fs.rmSync(prof, { recursive: true, force: true });
const ch = spawn(CHROME, ["--headless=new", "--remote-debugging-port=9333", "--window-size=1280,800", `--user-data-dir=${prof}`, "--no-first-run", "--lang=ko-KR", "about:blank"], { stdio: "ignore" });
const sleep = ms => new Promise(r => setTimeout(r, ms));
let ws;
for (let i = 0; i < 40; i++) { try { const l = await (await fetch("http://127.0.0.1:9333/json")).json(); const p = l.find(x => x.type === "page"); if (p) { ws = p.webSocketDebuggerUrl; break; } } catch {} await sleep(250); }
const sock = new WebSocket(ws); await new Promise(r => sock.onopen = r);
let id = 0; const pend = new Map(); const frames = [];
sock.onmessage = ev => { const m = JSON.parse(ev.data);
  if (m.id && pend.has(m.id)) { pend.get(m.id)(m.result); pend.delete(m.id); }
  if (m.method === "Page.screencastFrame") { const f = path.join(FR, `${String(frames.length).padStart(5, "0")}.jpg`); fs.writeFileSync(f, Buffer.from(m.params.data, "base64")); frames.push({ f, t: Date.now() }); send("Page.screencastFrameAck", { sessionId: m.params.sessionId }); } };
const send = (method, params = {}) => new Promise(r => { const i = ++id; pend.set(i, r); sock.send(JSON.stringify({ id: i, method, params })); });
const ev = expr => send("Runtime.evaluate", { expression: expr, awaitPromise: true });
await send("Page.enable"); await send("Emulation.setDeviceMetricsOverride", { width: 1280, height: 800, deviceScaleFactor: 1, mobile: false });
await send("Page.navigate", { url: URL0 }); await sleep(2500);
let rec = true;
(async () => { while (rec) { const r = await send("Page.captureScreenshot", { format: "jpeg", quality: 80 }); const f = path.join(FR, `${String(frames.length).padStart(5, "0")}.jpg`); fs.writeFileSync(f, Buffer.from(r.data, "base64")); frames.push({ f, t: Date.now() }); await sleep(100); } })();
await sleep(2500);
// pick devnet and type the address slowly
await ev(`document.getElementById('net').selectedIndex=1; document.getElementById('net').dispatchEvent(new Event('change'))`);
const addr = "BVjf2xnRVvpLscmDPYbQbhstbFeEVJX3vvPTfsWjFV6e";
for (let i = 1; i <= addr.length; i += 3) { await ev(`document.getElementById('addr').value=${JSON.stringify(addr.slice(0, i))}`); await sleep(60); }
await ev(`document.getElementById('addr').value=${JSON.stringify(addr)}`); await sleep(800);
await ev(`document.getElementById('f').requestSubmit()`);
for (let i = 0; i < 60; i++) { const r = await ev(`document.getElementById('status').textContent`); if (/완료|오류/.test(r.result.value)) break; await sleep(500); }
await sleep(3000);
for (let y = 0; y <= 900; y += 30) { await ev(`window.scrollTo(0, ${y})`); await sleep(60); }
await sleep(4000);
for (let y = 900; y <= 1500; y += 30) { await ev(`window.scrollTo(0, ${y})`); await sleep(60); }
await sleep(4000);
rec = false; await sleep(400); sock.close(); ch.kill();
// concat with real durations
const lines = []; for (let i = 0; i < frames.length; i++) { const d = i + 1 < frames.length ? (frames[i + 1].t - frames[i].t) / 1000 : 2; lines.push(`file '${frames[i].f.replace(/\\/g, "/")}'`, `duration ${Math.max(0.02, d).toFixed(3)}`); }
lines.push(`file '${frames[frames.length - 1].f.replace(/\\/g, "/")}'`);
const list = path.join(path.dirname(OUT), "list.txt"); fs.writeFileSync(list, lines.join("\n"));
execFileSync(FFMPEG, ["-y", "-f", "concat", "-safe", "0", "-i", list, "-vf", "fps=30,scale=1280:-2,format=yuv420p", "-c:v", "libx264", "-preset", "veryfast", OUT], { stdio: "ignore" });
console.log("frames", frames.length, "->", OUT);
