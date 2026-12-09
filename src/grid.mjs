// Pixel grid detection for AI "fake pixel art". Ported unchanged from PixelSnap (https://pixelsnap.wuyoung877.workers.dev/),
// MIT License, (c) 2026 junwen0521. Works on { width, height, data: Uint8ClampedArray RGBA }.
class ImageData {
  constructor(w, h) { this.width = w; this.height = h; this.data = new Uint8ClampedArray(w * h * 4); }
}

function edgeProfile(img, vertical) {
  var W = img.width, H = img.height, d = img.data;
  var n = vertical ? H : W, other = vertical ? W : H, stepO = Math.max(1, Math.floor(other / 384));
  var prof = new Float64Array(n + 1);
  for (var i = 1; i < n; i++) {
    var s = 0;
    for (var o = 0; o < other; o += stepO) {
      var a = vertical ? ((i * W + o) * 4) : ((o * W + i) * 4);
      var b = vertical ? (((i - 1) * W + o) * 4) : ((o * W + i - 1) * 4);
      var aa = d[a + 3], ab = d[b + 3];
      if (aa < 128 && ab < 128) continue;
      var m = Math.max(Math.abs(d[a] - d[b]), Math.abs(d[a + 1] - d[b + 1]), Math.abs(d[a + 2] - d[b + 2]), Math.abs(aa - ab));
      if (m > 24) s += m; // ignore JPEG / dithering noise inside a cell
    }
    prof[i] = s;
  }
  return prof;
}
function edgePeaks(prof) {
  var n = prof.length - 1, mean = 0, cnt = 0, pk = [];
  for (var i = 1; i < n; i++) if (prof[i] > 0) { mean += prof[i]; cnt++; }
  if (!cnt) return pk;
  mean /= cnt;
  for (i = 1; i < n; i++) {
    var v = prof[i];
    if (v < mean * 0.35) continue;
    if (v >= prof[i - 1] && v > prof[i + 1]) {
      // sub-pixel centre of the blurred edge
      var l = prof[i - 1], r = prof[i + 1], den = l - 2 * v + r, off = den < 0 ? 0.5 * (l - r) / den : 0;
      pk.push({ x: i + Math.max(-0.5, Math.min(0.5, off)), w: v });
    }
  }
  return pk;
}
function explain(pk, total, p) {
  // best phase for period p using a weighted circular histogram (bins of 0.25 px)
  var bins = Math.max(4, Math.round(p * 4)), h = new Float64Array(bins), tol = Math.max(0.5, 0.14 * p);
  for (var i = 0; i < pk.length; i++) { var ph = pk[i].x % p; h[Math.floor(ph / p * bins) % bins] += pk[i].w; }
  var win = Math.max(1, Math.round(tol / p * bins)), best = -1, bo = 0, run = 0, j;
  for (j = -win; j <= win; j++) run += h[(j + bins) % bins];
  for (var c = 0; c < bins; c++) {
    if (run > best) { best = run; bo = c; }
    run += h[(c + win + 1) % bins] - h[(c - win + bins) % bins];
  }
  return { p: p, o: (bo + 0.5) / bins * p, e: best / total, cover: Math.min(1, (2 * win + 1) / bins) };
}
function axisCurve(img, vertical) {
  var n = vertical ? img.height : img.width, prof = edgeProfile(img, vertical), pk = edgePeaks(prof);
  var total = 0; pk.forEach(function (q) { total += q.w; });
  var maxP = Math.min(128, n / 5), curve = [];
  if (pk.length < 4 || !total) return { n: n, prof: prof, pk: pk, curve: curve };
  for (var p = 2; p <= maxP; p = Math.round((p + (p < 16 ? 0.05 : 0.1)) * 100) / 100) curve.push(explain(pk, total, p));
  return { n: n, prof: prof, pk: pk, curve: curve };
}
function pickPeriod(ax, ay) {
  // square cells: combine both axes; choose the largest p that explains >= 88% of the best
  var bx = {}, by = {}, best = 0, i, cands = [];
  ax.curve.forEach(function (c) { bx[c.p] = c; });
  ay.curve.forEach(function (c) { by[c.p] = c; });
  ax.curve.forEach(function (c) {
    var d = by[c.p]; if (!d) return;
    var e = (c.e + d.e) / 2, lift = e / Math.max(0.05, (c.cover + d.cover) / 2);
    if (lift < 2.2) return;
    cands.push({ p: c.p, e: e, lift: lift, x: c, y: d }); if (e > best) best = e;
  });
  if (!cands.length || best < 0.45) return null;
  for (i = cands.length - 1; i >= 0; i--) if (cands[i].e >= best * 0.88) return cands[i];
  return null;
}
function refineAxis(ax, p0) {
  // per-axis refinement within ±6% of the shared period
  var best = null;
  ax.curve.forEach(function (c) { if (Math.abs(c.p - p0) <= p0 * 0.06 + 0.05 && (!best || c.e > best.e + 0.01 || (Math.abs(c.e - best.e) <= 0.01 && c.p > best.p))) best = c; });
  return best;
}
function snapLines(ax, g) {
  // grid lines o + k p, each moved to the strongest real edge within ±35% of a cell
  var n = ax.n, p = g.p, lines = [], k0 = Math.ceil((0 - g.o) / p), j = 0, pk = ax.pk;
  for (var k = k0; g.o + k * p < n + p * 0.5; k++) {
    var t = g.o + k * p, win = p * 0.35, bx = null, bw = 0;
    while (j < pk.length && pk[j].x < t - win) j++;
    for (var q = j; q < pk.length && pk[q].x <= t + win; q++) if (pk[q].w > bw) { bw = pk[q].w; bx = pk[q].x; }
    var x = bx !== null ? bx : t;
    if (x <= 0 || x >= n) continue;
    if (lines.length && x - lines[lines.length - 1] < p * 0.5) continue;
    lines.push(x);
  }
  var out = [];
  if (!lines.length || lines[0] >= p * 0.6) out.push(0);
  lines.forEach(function (x) { out.push(x); });
  if (n - out[out.length - 1] >= p * 0.6) out.push(n);
  else out[out.length - 1] = n;
  return out;
}
function detectGrid(img) {
  var ax = axisCurve(img, false), ay = axisCurve(img, true);
  var c = pickPeriod(ax, ay); if (!c) return null;
  var gx = refineAxis(ax, c.p) || c.x, gy = refineAxis(ay, c.p) || c.y;
  return { x: { p: gx.p, o: gx.o, lines: snapLines(ax, gx) }, y: { p: gy.p, o: gy.o, lines: snapLines(ay, gy) }, confidence: c.e };
}
function gridResample(img, W, H, gx, gy) {
  var xs = gx.lines, ys = gy.lines, cw = xs.length - 1, ch = ys.length - 1;
  var out = new ImageData(Math.max(1, cw), Math.max(1, ch)), d = img.data;
  for (var cy = 0; cy < ch; cy++) for (var cx = 0; cx < cw; cx++) {
    var x0 = xs[cx], x1 = xs[cx + 1], y0 = ys[cy], y1 = ys[cy + 1];
    // sample the centre 60% of the cell; take the dominant colour, not the average
    var xa = Math.floor(x0 + (x1 - x0) * 0.2), xb = Math.max(xa + 1, Math.ceil(x0 + (x1 - x0) * 0.8));
    var ya = Math.floor(y0 + (y1 - y0) * 0.2), yb = Math.max(ya + 1, Math.ceil(y0 + (y1 - y0) * 0.8));
    var buckets = {}, bestK = null, bestN = 0, opaque = 0, n = 0;
    for (var y = ya; y < yb && y < H; y++) for (var x = xa; x < xb && x < W; x++) {
      var i = (y * W + x) * 4; n++;
      if (d[i + 3] < 128) continue;
      opaque++;
      var k = (d[i] >> 4) + "," + (d[i + 1] >> 4) + "," + (d[i + 2] >> 4);
      var bk = buckets[k] || (buckets[k] = [0, 0, 0, 0]);
      bk[0] += d[i]; bk[1] += d[i + 1]; bk[2] += d[i + 2]; bk[3]++;
      if (bk[3] > bestN) { bestN = bk[3]; bestK = k; }
    }
    var o = (cy * cw + cx) * 4, B = buckets[bestK];
    if (B && opaque * 2 >= n) { out.data[o] = Math.round(B[0] / B[3]); out.data[o + 1] = Math.round(B[1] / B[3]); out.data[o + 2] = Math.round(B[2] / B[3]); out.data[o + 3] = 255; }
  }
  return out;
}


export { detectGrid, gridResample, ImageData };
