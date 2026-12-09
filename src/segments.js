(function (g) {
  'use strict';
  const CG = g.CG = g.CG || {};
  const EPS = CG.EPS;
  const L = 1, R = 2, B = 4, T = 8;
  // Код области (битовая маска) с допуском EPS
  function outcode(x, y, w) {
    let c = 0;
    if (x < w.xmin - EPS) c |= L; else if (x > w.xmax + EPS) c |= R;
    if (y < w.ymin - EPS) c |= B; else if (y > w.ymax + EPS) c |= T;
    return c;
  }
  CG.outcode = outcode;
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  function store(res, x1, y1, x2, y2, w) {
    res[0] = clamp(x1, w.xmin, w.xmax); res[1] = clamp(y1, w.ymin, w.ymax);
    res[2] = clamp(x2, w.xmin, w.xmax); res[3] = clamp(y2, w.ymin, w.ymax);
    return true;
  }
  // Сазерленд–Коэн: пересечение через явное уравнение прямой y = y0 + k (x - x0)
  function cohenSutherland(x1, y1, x2, y2, w, st, res) {
    let c1 = outcode(x1, y1, w), c2 = outcode(x2, y2, w);
    if (c1 & c2) return false;
    if (!(c1 | c2)) return store(res, x1, y1, x2, y2, w);
    const x0 = x1, y0 = y1, dx = x2 - x1, dy = y2 - y1;
    const vertical = Math.abs(dx) < EPS;
    const k = vertical ? 0 : dy / dx;
    if (!vertical) st.div++;
    for (let it = 0; it < 12; it++) {
      if (c1 & c2) return false;
      if (!(c1 | c2)) return store(res, x1, y1, x2, y2, w);
      const c = c1 || c2;
      let x, y;
      if (c & T) { y = w.ymax; x = vertical ? x0 : x0 + (y - y0) / k; if (!vertical) st.div++; }
      else if (c & B) { y = w.ymin; x = vertical ? x0 : x0 + (y - y0) / k; if (!vertical) st.div++; }
      else if (c & R) { x = w.xmax; y = y0 + k * (x - x0); st.mul++; }
      else { x = w.xmin; y = y0 + k * (x - x0); st.mul++; }
      if (c === c1) { x1 = x; y1 = y; c1 = outcode(x, y, w); }
      else { x2 = x; y2 = y; c2 = outcode(x, y, w); }
    }
    return false;
  }
  // Лианг–Барски: параметрическое задание P(t) = P1 + t (P2 - P1)
  function liangBarsky(x1, y1, x2, y2, w, st, res) {
    const dx = x2 - x1, dy = y2 - y1;
    const p = [-dx, dx, -dy, dy];
    const q = [x1 - w.xmin, w.xmax - x1, y1 - w.ymin, w.ymax - y1];
    const s = Math.abs(dx) + Math.abs(dy);
    const tEps = s > EPS ? EPS / s : 0;
    if (s > EPS) st.div++;
    let t0 = 0, t1 = 1;
    for (let i = 0; i < 4; i++) {
      if (Math.abs(p[i]) < EPS) { if (q[i] < -EPS) return false; continue; }
      const r = q[i] / p[i]; st.div++;
      if (p[i] < 0) { if (r > t1 + tEps) return false; if (r > t0) t0 = r; }
      else { if (r < t0 - tEps) return false; if (r < t1) t1 = r; }
      if (t0 > t1 + tEps) return false;
    }
    if (t1 < t0) t1 = t0 = (t0 + t1) / 2;
    const ax = t0 > 0 ? (st.mul++, x1 + t0 * dx) : x1, ay = t0 > 0 ? (st.mul++, y1 + t0 * dy) : y1;
    const bx = t1 < 1 ? (st.mul++, x1 + t1 * dx) : x2, by = t1 < 1 ? (st.mul++, y1 + t1 * dy) : y2;
    return store(res, ax, ay, bx, by, w);
  }
  // Средняя точка: бисекция до границы окна, без умножений и делений (деление на 2 = сдвиг)
  const tmp = new Float64Array(2);
  function nearestVisible(ax, ay, bx, by, w, st) {
    if (!outcode(ax, ay, w)) { tmp[0] = ax; tmp[1] = ay; return true; }
    let lx = ax, ly = ay, hx = bx, hy = by;
    for (let it = 0; it < 80; it++) {
      if (Math.abs(hx - lx) < EPS * 0.5 && Math.abs(hy - ly) < EPS * 0.5) break;
      const mx = (lx + hx) / 2, my = (ly + hy) / 2; st.half += 2;
      if (outcode(lx, ly, w) & outcode(mx, my, w)) { lx = mx; ly = my; } else { hx = mx; hy = my; }
    }
    if (outcode(hx, hy, w)) return false;
    tmp[0] = hx; tmp[1] = hy; return true;
  }
  function midpoint(x1, y1, x2, y2, w, st, res) {
    const c1 = outcode(x1, y1, w), c2 = outcode(x2, y2, w);
    if (c1 & c2) return false;
    if (!(c1 | c2)) return store(res, x1, y1, x2, y2, w);
    if (!nearestVisible(x1, y1, x2, y2, w, st)) return false;
    const ax = tmp[0], ay = tmp[1];
    if (!nearestVisible(x2, y2, x1, y1, w, st)) return false;
    return store(res, ax, ay, tmp[0], tmp[1], w);
  }
  // Сайрус–Бек: отсечение выпуклым многоугольником
  CG.prepareConvex = function (ring) {
    const r = CG.ensureCCW(CG.cleanRing(ring));
    const edges = [];
    for (let i = 0; i < r.length; i++) {
      const a = r[i], b = r[(i + 1) % r.length];
      const ex = b[0] - a[0], ey = b[1] - a[1], l = Math.hypot(ex, ey);
      if (l < EPS) continue;
      edges.push({ px: a[0], py: a[1], nx: -ey / l, ny: ex / l });
    }
    return { ring: r, edges, convex: CG.isConvex(r) };
  };
  function cyrusBeck(x1, y1, x2, y2, P, st, res) {
    const dx = x2 - x1, dy = y2 - y1, s = Math.abs(dx) + Math.abs(dy);
    const tEps = s > EPS ? EPS / s : 0;
    let t0 = 0, t1 = 1;
    for (const e of P.edges) {
      const num = e.nx * (x1 - e.px) + e.ny * (y1 - e.py), den = e.nx * dx + e.ny * dy;
      st.mul += 4;
      if (Math.abs(den) < EPS) { if (num < -EPS) return false; continue; }
      const t = -num / den; st.div++;
      if (den > 0) { if (t > t0) t0 = t; } else if (t < t1) t1 = t;
      if (t0 > t1 + tEps) return false;
    }
    if (t1 < t0) t1 = t0 = (t0 + t1) / 2;
    res[0] = x1 + t0 * dx; res[1] = y1 + t0 * dy; res[2] = x1 + t1 * dx; res[3] = y1 + t1 * dy; st.mul += 4;
    return true;
  }
  CG.algorithms = { cs: cohenSutherland, lb: liangBarsky, mp: midpoint };
  CG.algNames = { cs: 'Сазерленд–Коэн (явная прямая)', lb: 'Лианг–Барски (параметрический)', mp: 'Средняя точка', cb: 'Сайрус–Бек (выпуклое окно)' };
  CG.cyrusBeck = cyrusBeck;
  const dummy = { mul: 0, div: 0, half: 0 };
  const res4 = new Float64Array(4);
  // Обёртка: возвращает [x1,y1,x2,y2] или null
  CG.clipSeg = function (alg, x1, y1, x2, y2, w, st) {
    st = st || dummy;
    const ok = alg === 'cb' ? cyrusBeck(x1, y1, x2, y2, w, st, res4) : CG.algorithms[alg](x1, y1, x2, y2, w, st, res4);
    return ok ? [res4[0], res4[1], res4[2], res4[3]] : null;
  };
})(typeof window !== 'undefined' ? window : globalThis);
