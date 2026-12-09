// Бенчмарк: node bench.js  (результат: results/bench.json)
['geom', 'segments', 'convex', 'weiler', 'quadtree', 'parser'].forEach(m => require('./src/' + m + '.js'));
const CG = globalThis.CG, fs = require('fs');
const now = () => Number(process.hrtime.bigint()) / 1e6;
const median = a => { const b = a.slice().sort((x, y) => x - y); return b[b.length >> 1]; };
const pct = (a, p) => { const b = a.slice().sort((x, y) => x - y); return b[Math.min(b.length - 1, Math.floor(p * b.length))]; };
const WORLD = 1000;
function windows(cnt, w, h, seed) {
  const r = CG.rng(seed), a = [];
  for (let i = 0; i < cnt; i++) { const x = r() * (WORLD - w), y = r() * (WORLD - h); a.push({ xmin: x, ymin: y, xmax: x + w, ymax: y + h }); }
  return a;
}
function timeQueries(run, wins, warm = 20) {
  for (let i = 0; i < warm; i++) run(wins[i % wins.length]);
  const t = [];
  for (const w of wins) { const t0 = now(); run(w); t.push(now() - t0); }
  return { median: median(t), mean: t.reduce((s, v) => s + v, 0) / t.length, p95: pct(t, 0.95), max: Math.max(...t) };
}
const R = {};
const st = CG.newStats(), lb = CG.algorithms.lb;
const N = 500000;
const out = new Float64Array(4 * 1000000);
for (const dist of ['uniform', 'clustered']) {
  const segs = CG.genSegments(N, WORLD, 6, dist === 'clustered', 42);
  const wins = windows(300, 120, 80, 9);
  const brute = timeQueries(w => CG.bruteQuery(segs, N, w, lb, out, st), wins.slice(0, 80), 5);
  const rows = [];
  for (let d = 0; d <= 12; d++) {
    const t0 = now(); const qt = new CG.Quadtree(segs, N, d); const build = now() - t0;
    const info = {};
    const q = timeQueries(w => qt.query(w, lb, out, st, info), wins);
    let nodes = 0, clipped = 0, whole = 0;
    for (const w of wins.slice(0, 50)) { qt.query(w, lb, out, st, info); nodes += info.nodes; clipped += info.clipped; whole += info.whole; }
    rows.push({ depth: d, build_ms: build, nodes_total: qt.m, ...q, visited_nodes: nodes / 50, clipped: clipped / 50, whole: whole / 50 });
    console.error(dist, 'depth', d, q.median.toFixed(3));
  }
  R['depth_' + dist] = { brute, rows };
}
{
  const rows = [];
  for (const n of [50000, 100000, 200000, 500000, 1000000]) {
    const segs = CG.genSegments(n, WORLD, 6, true, 42);
    const qt = new CG.Quadtree(segs, n, 8), wins = windows(200, 120, 80, 5);
    const a = timeQueries(w => qt.query(w, lb, out, st), wins), b = timeQueries(w => CG.bruteQuery(segs, n, w, lb, out, st), wins.slice(0, 60), 3);
    rows.push({ n, qt_median: a.median, qt_p95: a.p95, brute_median: b.median });
    console.error('density', n);
  }
  R.density = rows;
}
{
  const segs = CG.genSegments(N, WORLD, 6, true, 42), qt = new CG.Quadtree(segs, N, 8), rows = [];
  for (const side of [20, 50, 100, 200, 350, 500]) {
    const wins = windows(150, side, side * 0.66, 3);
    const a = timeQueries(w => qt.query(w, lb, out, st), wins), b = timeQueries(w => CG.bruteQuery(segs, N, w, lb, out, st), wins.slice(0, 40), 3);
    rows.push({ side, area_pct: 100 * side * side * 0.66 / (WORLD * WORLD), qt_median: a.median, brute_median: b.median });
  }
  R.window = rows;
  const times = [];
  for (let f = 0; f < 600; f++) {
    const a = f * 0.02, cx = 500 + 380 * Math.sin(a * 0.7), cy = 500 + 380 * Math.sin(a * 1.1 + 1);
    const w = { xmin: cx - 60, xmax: cx + 60, ymin: cy - 40, ymax: cy + 40 };
    const t0 = now(); qt.query(w, lb, out, st); times.push(now() - t0);
  }
  R.frames = { mean: times.reduce((s, v) => s + v, 0) / times.length, p95: pct(times, 0.95), p99: pct(times, 0.99), max: Math.max(...times), count: times.length };
}
{
  const segs = CG.genSegments(N, WORLD, 60, false, 8), w = { xmin: 300, ymin: 300, xmax: 600, ymax: 500 };
  const res = new Float64Array(4), ops = {};
  for (const a of ['cs', 'lb', 'mp']) {
    const s = CG.newStats(); let vis = 0, t0 = now();
    for (let i = 0; i < N; i++) { if (CG.algorithms[a](segs[4*i], segs[4*i+1], segs[4*i+2], segs[4*i+3], w, s, res)) vis++; }
    const tAll = now() - t0;
    const s2 = CG.newStats(); let need = 0; t0 = now();
    for (let i = 0; i < N; i++) {
      const c1 = CG.outcode(segs[4*i], segs[4*i+1], w), c2 = CG.outcode(segs[4*i+2], segs[4*i+3], w);
      if ((c1 & c2) || !(c1 | c2)) continue; need++;
      CG.algorithms[a](segs[4*i], segs[4*i+1], segs[4*i+2], segs[4*i+3], w, s2, res);
    }
    ops[a] = { visible: vis, all: { mul: s.mul, div: s.div, half: s.half, ms: tAll }, needClip: need, clipOnly: { mul: s2.mul, div: s2.div, half: s2.half, ms: now() - t0 } };
  }
  R.ops = ops;
}
R.meta = { node: process.version, N, world: WORLD, date: new Date().toISOString() };
fs.mkdirSync('results', { recursive: true });
fs.writeFileSync('results/bench.json', JSON.stringify(R, null, 1));
