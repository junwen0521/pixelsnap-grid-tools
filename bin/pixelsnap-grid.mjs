#!/usr/bin/env node
// pixelsnap-grid: find the real pixel grid in an AI-generated "pixel art" PNG and rebuild it one pixel per cell.
import { readFileSync, writeFileSync } from "node:fs";
import { decodePng, encodePng } from "../src/png.mjs";
import { detectGrid, gridResample } from "../src/grid.mjs";

const args = process.argv.slice(2), flag = (n) => { const i = args.indexOf(n); if (i < 0) return null; const v = args[i + 1]; args.splice(i, v && !v.startsWith("--") ? 2 : 1); return v && !v.startsWith("--") ? v : true; };
if (!args.length || args.includes("-h") || args.includes("--help")) {
  console.log("usage: pixelsnap-grid <input.png> [--out fixed.png] [--scale N] [--json]\n\n  --out FILE   write the rebuilt image (one pixel per detected cell)\n  --scale N    enlarge the written image by a whole number N (nearest-neighbour)\n  --json       print the result as JSON\n\nexit code 0 = grid found, 2 = no clear grid, 1 = error");
  process.exit(args.length ? 0 : 1);
}
const out = flag("--out"), scale = Math.max(1, Math.min(32, Math.round(+flag("--scale") || 1))), asJson = flag("--json");
const file = args[0];
try {
  const img = decodePng(readFileSync(file));
  const g = detectGrid(img);
  if (!g) {
    if (asJson) console.log(JSON.stringify({ file, width: img.width, height: img.height, found: false }));
    else console.error("No clear pixel grid found in " + file + " (photo, painting, heavily blurred, rotated, or too few cells).");
    process.exit(2);
  }
  const cells = { w: g.x.lines.length - 1, h: g.y.lines.length - 1 };
  const res = { file, width: img.width, height: img.height, found: true, cellWidth: +g.x.p.toFixed(3), cellHeight: +g.y.p.toFixed(3), offsetX: +g.x.o.toFixed(3), offsetY: +g.y.o.toFixed(3), cells, confidence: +g.confidence.toFixed(3) };
  if (out) { writeFileSync(out, encodePng(gridResample(img, img.width, img.height, g.x, g.y), scale)); res.out = out; res.outScale = scale; }
  if (asJson) console.log(JSON.stringify(res, null, 2));
  else console.log("Pixel grid found: about " + res.cellWidth + " x " + res.cellHeight + " px per cell -> " + cells.w + " x " + cells.h + " real pixels" + (out ? "\nwritten: " + out + (scale > 1 ? " (x" + scale + ")" : "") : ""));
} catch (e) { console.error("error: " + e.message); process.exit(1); }
