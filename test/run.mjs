// node test/run.mjs : synthetic checks (no fixtures needed)
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, writeFileSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os"; import { join } from "node:path";
import { decodePng, encodePng } from "../src/png.mjs";
import { detectGrid, gridResample } from "../src/grid.mjs";

// deterministic fake "AI pixel art": a 24x24 sprite drawn with 12.6 px cells, blurred and noisy
let seed = 7; const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 2 ** 32; };
const PAL = [[20, 20, 40], [200, 60, 60], [240, 200, 80], [60, 160, 90], [60, 100, 200], [230, 230, 235]];
const N = 24, CELL = 12.6, S = Math.round(N * CELL);
const base = Array.from({ length: N * N }, (_, i) => { const x = i % N, y = Math.floor(i / N); return (Math.floor(x / 4) + Math.floor(y / 3) * 2 + (rnd() < 0.15 ? 1 : 0)) % PAL.length; });
const big = { width: S, height: S, data: new Uint8ClampedArray(S * S * 4) };
for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const c = PAL[base[Math.floor(y / CELL) * N + Math.floor(x / CELL)]], o = (y * S + x) * 4; big.data.set([c[0], c[1], c[2], 255], o); }
const blur = new Uint8ClampedArray(big.data);
for (let y = 1; y < S - 1; y++) for (let x = 1; x < S - 1; x++) for (let k = 0; k < 3; k++) { let s = 0; for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) s += big.data[((y + j) * S + x + i) * 4 + k]; blur[(y * S + x) * 4 + k] = s / 9 + (rnd() - 0.5) * 10; }
big.data.set(blur);

const g = detectGrid(big);
assert.ok(g, "grid found");
assert.ok(Math.abs(g.x.p - CELL) < 0.4 && Math.abs(g.y.p - CELL) < 0.4, "cell size " + g.x.p + " x " + g.y.p);
const out = gridResample(big, S, S, g.x, g.y);
assert.ok(Math.abs(out.width - N) <= 1 && Math.abs(out.height - N) <= 1, "output " + out.width + "x" + out.height);
let ok = 0; const W = Math.min(out.width, N), H = Math.min(out.height, N);
for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const o = (y * out.width + x) * 4, c = PAL[base[y * N + x]]; if (Math.abs(out.data[o] - c[0]) + Math.abs(out.data[o + 1] - c[1]) + Math.abs(out.data[o + 2] - c[2]) < 40) ok++; }
assert.ok(ok / (W * H) > 0.93, "pixel match " + (ok / (W * H)).toFixed(3));
console.log("ok   detect: " + g.x.p.toFixed(2) + " px cells -> " + out.width + "x" + out.height + ", " + (100 * ok / (W * H)).toFixed(1) + "% pixels recovered");

// PNG round trip + CLI
const dir = mkdtempSync(join(tmpdir(), "psg-")), src = join(dir, "fake.png"), fixed = join(dir, "fixed.png");
writeFileSync(src, encodePng(big));
const back = decodePng(readFileSync(src)); assert.equal(back.width, S); assert.deepEqual([...back.data.slice(0, 64)], [...big.data.slice(0, 64)]);
const res = JSON.parse(execFileSync("node", ["bin/pixelsnap-grid.mjs", src, "--out", fixed, "--scale", "4", "--json"], { cwd: new URL("..", import.meta.url).pathname }).toString());
assert.ok(res.found && Math.abs(res.cells.w - N) <= 1); assert.equal(decodePng(readFileSync(fixed)).width, res.cells.w * 4);
let code = 0; try { const flat = join(dir, "flat.png"); writeFileSync(flat, encodePng({ width: 64, height: 64, data: new Uint8ClampedArray(64 * 64 * 4).fill(128) })); execFileSync("node", ["bin/pixelsnap-grid.mjs", flat], { cwd: new URL("..", import.meta.url).pathname, stdio: "pipe" }); } catch (e) { code = e.status; }
assert.equal(code, 2, "flat image: exit code 2");
console.log("ok   cli: json output, --out/--scale, exit code 2 when no grid");

// Aseprite JSON -> .tres
const json = join(dir, "hero.json");
writeFileSync(json, JSON.stringify({ frames: [0, 1, 2, 3].map((i) => ({ filename: "f" + i, frame: { x: i * 34, y: 0, w: 32, h: 32 }, duration: i < 2 ? 100 : 200 })), meta: { image: "hero.png", frameTags: [{ name: "idle", from: 0, to: 1, direction: "forward" }, { name: "run", from: 2, to: 3, direction: "forward" }] } }));
execFileSync("node", ["tools/aseprite-json-to-tres.mjs", json, join(dir, "hero.tres"), "--res-dir", "res://sprites"], { cwd: new URL("..", import.meta.url).pathname });
const tres = readFileSync(join(dir, "hero.tres"), "utf8");
for (const s of ['type="SpriteFrames"', 'path="res://sprites/hero.png"', 'Rect2(68, 0, 32, 32)', '&"idle"', '&"run"', '"speed": 10.0', '"speed": 5.0', "load_steps=6"]) assert.ok(tres.includes(s), "tres has " + s);
console.log("ok   aseprite json -> tres: 2 animations, regions, speeds");
