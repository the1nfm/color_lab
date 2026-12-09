(function (g) {
  'use strict';
  const CG = g.CG = g.CG || {};
  const EPS = CG.EPS;
  // MX-CIF квадродерево: отрезок хранится в самом глубоком узле, целиком содержащем его габарит (AABB).
  // Узлы нумеруются в префиксном порядке, отрезки поддерева лежат подряд => целый кластер принимается за O(1).
  class Quadtree {
    constructor(segs, n, maxDepth) {
      this.n = n; this.maxDepth = maxDepth;
      let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
      for (let i = 0; i < n; i++) {
        const o = 4 * i;
        x0 = Math.min(x0, segs[o], segs[o + 2]); x1 = Math.max(x1, segs[o], segs[o + 2]);
        y0 = Math.min(y0, segs[o + 1], segs[o + 3]); y1 = Math.max(y1, segs[o + 1], segs[o + 3]);
      }
      const side = Math.max(x1 - x0, y1 - y0, 1e-9) * (1 + 1e-9);
      const child = [-1, -1, -1, -1], bd = [x0, y0, x0 + side, y0 + side];
      const nodeOf = new Int32Array(n);
      for (let i = 0; i < n; i++) {
        const o = 4 * i;
        const ax = Math.min(segs[o], segs[o + 2]), bx = Math.max(segs[o], segs[o + 2]);
        const ay = Math.min(segs[o + 1], segs[o + 3]), by = Math.max(segs[o + 1], segs[o + 3]);
        let node = 0;
        for (let d = 0; d < maxDepth; d++) {
          const cx0 = bd[4 * node], cy0 = bd[4 * node + 1], cx1 = bd[4 * node + 2], cy1 = bd[4 * node + 3];
          const mx = (cx0 + cx1) / 2, my = (cy0 + cy1) / 2;
          let qx, qy;
          if (bx <= mx) qx = 0; else if (ax >= mx) qx = 1; else break;
          if (by <= my) qy = 0; else if (ay >= my) qy = 1; else break;
          const q = qy * 2 + qx;
          let ch = child[4 * node + q];
          if (ch < 0) {
            ch = bd.length / 4;
            child[4 * node + q] = ch;
            child.push(-1, -1, -1, -1);
            bd.push(qx ? mx : cx0, qy ? my : cy0, qx ? cx1 : mx, qy ? cy1 : my);
          }
          node = ch;
        }
        nodeOf[i] = node;
      }
      const m = bd.length / 4;
      const pre = new Int32Array(m), order = [];
      const stack = [0];
      while (stack.length) {
        const nd = stack.pop(); pre[nd] = order.length; order.push(nd);
        for (let q = 3; q >= 0; q--) if (child[4 * nd + q] >= 0) stack.push(child[4 * nd + q]);
      }
      const cnt = new Int32Array(m + 1);
      for (let i = 0; i < n; i++) cnt[pre[nodeOf[i]] + 1]++;
      const ownStart = new Int32Array(m + 1);
      for (let p = 0; p < m; p++) ownStart[p + 1] = ownStart[p] + cnt[p + 1];
      const fill = ownStart.slice(0, m), S = new Float64Array(4 * n);
      for (let i = 0; i < n; i++) {
        const p = pre[nodeOf[i]], k = fill[p]++;
        S[4 * k] = segs[4 * i]; S[4 * k + 1] = segs[4 * i + 1]; S[4 * k + 2] = segs[4 * i + 2]; S[4 * k + 3] = segs[4 * i + 3];
      }
      this.m = m; this.S = S; this.ownStart = ownStart;
      this.bx0 = new Float64Array(m); this.by0 = new Float64Array(m); this.bx1 = new Float64Array(m); this.by1 = new Float64Array(m);
      this.ch = new Int32Array(4 * m).fill(-1); this.segEnd = new Int32Array(m);
      for (let nd = 0; nd < m; nd++) {
        const p = pre[nd];
        this.bx0[p] = bd[4 * nd]; this.by0[p] = bd[4 * nd + 1]; this.bx1[p] = bd[4 * nd + 2]; this.by1[p] = bd[4 * nd + 3];
        for (let q = 0; q < 4; q++) if (child[4 * nd + q] >= 0) this.ch[4 * p + q] = pre[child[4 * nd + q]];
      }
      for (let p = m - 1; p >= 0; p--) {
        let e = ownStart[p + 1];
        for (let q = 0; q < 4; q++) { const c = this.ch[4 * p + q]; if (c >= 0) e = Math.max(e, this.segEnd[c]); }
        this.segEnd[p] = e;
      }
      this.stack = new Int32Array(4 * (maxDepth + 2) + 8);
    }
    // Возвращает число видимых отрезков, записанных в out (по 4 числа). Метрики — в info.
    query(w, clipFn, out, st, info) {
      const S = this.S, res = this._res || (this._res = new Float64Array(4));
      let sp = 0, k = 0, visited = 0, tested = 0, whole = 0, trivial = 0, rejected = 0;
      const stack = this.stack; stack[sp++] = 0;
      const xmin = w.xmin, xmax = w.xmax, ymin = w.ymin, ymax = w.ymax;
      while (sp) {
        const p = stack[--sp];
        if (this.bx1[p] < xmin - EPS || this.bx0[p] > xmax + EPS || this.by1[p] < ymin - EPS || this.by0[p] > ymax + EPS) continue;
        visited++;
        if (this.bx0[p] >= xmin && this.bx1[p] <= xmax && this.by0[p] >= ymin && this.by1[p] <= ymax) {
          const a = this.ownStart[p], b = this.segEnd[p];
          out.set(S.subarray(4 * a, 4 * b), 4 * k); k += b - a; whole += b - a; continue;
        }
        for (let s = this.ownStart[p], e = this.ownStart[p + 1]; s < e; s++) {
          const o = 4 * s, x1 = S[o], y1 = S[o + 1], x2 = S[o + 2], y2 = S[o + 3];
          const c1 = CG.outcode(x1, y1, w), c2 = CG.outcode(x2, y2, w);
          if (c1 & c2) { rejected++; continue; }
          if (!(c1 | c2)) { out[4 * k] = x1; out[4 * k + 1] = y1; out[4 * k + 2] = x2; out[4 * k + 3] = y2; k++; trivial++; continue; }
          tested++;
          if (clipFn(x1, y1, x2, y2, w, st, res)) { out[4 * k] = res[0]; out[4 * k + 1] = res[1]; out[4 * k + 2] = res[2]; out[4 * k + 3] = res[3]; k++; }
        }
        for (let q = 3; q >= 0; q--) { const c = this.ch[4 * p + q]; if (c >= 0) stack[sp++] = c; }
      }
      if (info) { info.nodes = visited; info.clipped = tested; info.whole = whole; info.trivial = trivial; info.rejected = rejected; info.visible = k; }
      return k;
    }
  }
  // Базовый перебор O(N) с AABB-предфильтром на битовых масках
  CG.bruteQuery = function (segs, n, w, clipFn, out, st, info) {
    const res = new Float64Array(4);
    let k = 0, tested = 0, rejected = 0, trivial = 0;
    for (let i = 0; i < n; i++) {
      const o = 4 * i, x1 = segs[o], y1 = segs[o + 1], x2 = segs[o + 2], y2 = segs[o + 3];
      const c1 = CG.outcode(x1, y1, w), c2 = CG.outcode(x2, y2, w);
      if (c1 & c2) { rejected++; continue; }
      if (!(c1 | c2)) { out[4 * k] = x1; out[4 * k + 1] = y1; out[4 * k + 2] = x2; out[4 * k + 3] = y2; k++; trivial++; continue; }
      tested++;
      if (clipFn(x1, y1, x2, y2, w, st, res)) { out[4 * k] = res[0]; out[4 * k + 1] = res[1]; out[4 * k + 2] = res[2]; out[4 * k + 3] = res[3]; k++; }
    }
    if (info) { info.nodes = 0; info.clipped = tested; info.whole = 0; info.trivial = trivial; info.rejected = rejected; info.visible = k; }
    return k;
  };
  CG.Quadtree = Quadtree;
  CG.rng = function (seed) {
    return function () {
      seed |= 0; seed = (seed + 0x6D2B79F5) | 0;
      let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  };
  CG.genSegments = function (n, world, maxLen, clustered, seed) {
    const rnd = CG.rng(seed || 1), a = new Float64Array(4 * n);
    const centers = [];
    for (let i = 0; i < 40; i++) centers.push([rnd() * world, rnd() * world, (0.02 + rnd() * 0.08) * world]);
    const gauss = () => Math.sqrt(-2 * Math.log(rnd() + 1e-12)) * Math.cos(2 * Math.PI * rnd());
    for (let i = 0; i < n; i++) {
      let x, y;
      if (clustered && rnd() < 0.7) { const c = centers[(rnd() * centers.length) | 0]; x = c[0] + gauss() * c[2]; y = c[1] + gauss() * c[2]; }
      else { x = rnd() * world; y = rnd() * world; }
      x = Math.min(Math.max(x, 0), world); y = Math.min(Math.max(y, 0), world);
      const ang = rnd() * 2 * Math.PI, len = rnd() * rnd() * maxLen * 2;
      a[4 * i] = x; a[4 * i + 1] = y;
      a[4 * i + 2] = Math.min(Math.max(x + Math.cos(ang) * len, 0), world);
      a[4 * i + 3] = Math.min(Math.max(y + Math.sin(ang) * len, 0), world);
    }
    return a;
  };
})(typeof window !== 'undefined' ? window : globalThis);
