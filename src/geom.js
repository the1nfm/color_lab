(function (g) {
  'use strict';
  const CG = g.CG = g.CG || {};
  CG.EPS = 1e-7;
  CG.newStats = () => ({ mul: 0, div: 0, half: 0 });
  CG.signedArea = function (r) {
    let s = 0;
    for (let i = 0, n = r.length; i < n; i++) { const a = r[i], b = r[(i + 1) % n]; s += a[0] * b[1] - b[0] * a[1]; }
    return s / 2;
  };
  CG.perimeter = function (r) {
    let s = 0;
    for (let i = 0, n = r.length; i < n; i++) { const a = r[i], b = r[(i + 1) % n]; s += Math.hypot(b[0] - a[0], b[1] - a[1]); }
    return s;
  };
  CG.pointInRing = function (x, y, r) {
    let inside = false;
    for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
      const xi = r[i][0], yi = r[i][1], xj = r[j][0], yj = r[j][1];
      if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) inside = !inside;
    }
    return inside;
  };
  CG.distPointSeg = function (px, py, ax, ay, bx, by) {
    const dx = bx - ax, dy = by - ay, l2 = dx * dx + dy * dy;
    let t = l2 > 0 ? ((px - ax) * dx + (py - ay) * dy) / l2 : 0;
    t = t < 0 ? 0 : t > 1 ? 1 : t;
    return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
  };
  CG.cleanRing = function (r, eps) {
    eps = eps === undefined ? CG.EPS : eps;
    const o = [];
    for (const p of r) {
      const q = o[o.length - 1];
      if (!q || Math.abs(q[0] - p[0]) > eps || Math.abs(q[1] - p[1]) > eps) o.push([p[0], p[1]]);
    }
    while (o.length > 1 && Math.abs(o[0][0] - o[o.length - 1][0]) <= eps && Math.abs(o[0][1] - o[o.length - 1][1]) <= eps) o.pop();
    return o;
  };
  CG.ensureCCW = r => (CG.signedArea(r) < 0 ? r.slice().reverse() : r.slice());
  CG.isConvex = function (r) {
    const n = r.length;
    if (n < 3) return false;
    let sign = 0;
    for (let i = 0; i < n; i++) {
      const a = r[i], b = r[(i + 1) % n], c = r[(i + 2) % n];
      const cr = (b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0]);
      if (Math.abs(cr) <= CG.EPS) continue;
      const s = cr > 0 ? 1 : -1;
      if (sign === 0) sign = s; else if (s !== sign) return false;
    }
    return sign !== 0;
  };
  CG.rectToRing = w => [[w.xmin, w.ymin], [w.xmax, w.ymin], [w.xmax, w.ymax], [w.xmin, w.ymax]];
})(typeof window !== 'undefined' ? window : globalThis);
