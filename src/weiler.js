(function (g) {
  'use strict';
  const CG = g.CG = g.CG || {};
  const EPS = CG.EPS;
  const cross = (ax, ay, bx, by) => ax * by - ay * bx;

  // Разбиение самопересекающегося контура на простые петли
  function splitLoops(ring) {
    const n = ring.length, ins = Array.from({ length: n }, () => []);
    let id = 0;
    for (let i = 0; i < n; i++) {
      for (let j = i + 1; j < n; j++) {
        if (j === i + 1 || (i === 0 && j === n - 1)) continue;
        const A = ring[i], Bp = ring[(i + 1) % n], C = ring[j], D = ring[(j + 1) % n];
        const d1x = Bp[0] - A[0], d1y = Bp[1] - A[1], d2x = D[0] - C[0], d2y = D[1] - C[1];
        const den = cross(d1x, d1y, d2x, d2y);
        if (Math.abs(den) < 1e-12) continue;
        const t = cross(C[0] - A[0], C[1] - A[1], d2x, d2y) / den;
        const u = cross(C[0] - A[0], C[1] - A[1], d1x, d1y) / den;
        if (t > 1e-9 && t < 1 - 1e-9 && u > 1e-9 && u < 1 - 1e-9) {
          const x = A[0] + t * d1x, y = A[1] + t * d1y;
          ins[i].push({ t, id, x, y }); ins[j].push({ t: u, id, x, y }); id++;
        }
      }
    }
    if (!id) return [ring];
    const seq = [];
    for (let i = 0; i < n; i++) {
      seq.push({ x: ring[i][0], y: ring[i][1], id: -1 });
      ins[i].sort((a, b) => a.t - b.t).forEach(q => seq.push({ x: q.x, y: q.y, id: q.id }));
    }
    const stack = [], pos = new Map(), loops = [];
    for (const node of seq) {
      if (node.id >= 0 && pos.has(node.id)) {
        const p = pos.get(node.id), loop = stack.splice(p);
        for (const q of loop) if (q.id >= 0) pos.delete(q.id);
        loops.push(loop.map(q => [q.x, q.y]));
        stack.push(node); pos.set(node.id, stack.length - 1);
      } else { stack.push(node); if (node.id >= 0) pos.set(node.id, stack.length - 1); }
    }
    if (stack.length) loops.push(stack.map(q => [q.x, q.y]));
    return loops;
  }

  // Внутренняя точка контура (смещение от середины самого длинного ребра внутрь)
  function innerPoint(r) {
    let best = 0, bl = -1;
    for (let i = 0; i < r.length; i++) {
      const a = r[i], b = r[(i + 1) % r.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (l > bl) { bl = l; best = i; }
    }
    const a = r[best], b = r[(best + 1) % r.length];
    const s = CG.signedArea(r) >= 0 ? 1 : -1, h = Math.max(bl * 1e-4, 1e-6);
    return [(a[0] + b[0]) / 2 - s * (b[1] - a[1]) / bl * h, (a[1] + b[1]) / 2 + s * (b[0] - a[0]) / bl * h];
  }

  // Подготовка субъекта: чистка, разбиение самопересечений, ориентация внешних (CCW) и дыр (CW) по вложенности
  CG.prepareSubject = function (rings) {
    let loops = [];
    for (const r0 of rings) {
      const r = CG.cleanRing(r0);
      if (r.length < 3) continue;
      for (const l of splitLoops(r)) {
        const c = CG.cleanRing(l);
        if (c.length >= 3 && Math.abs(CG.signedArea(c)) > 1e-12) loops.push(c);
      }
    }
    const pts = loops.map(innerPoint);
    return loops.map((l, i) => {
      let depth = 0;
      for (let j = 0; j < loops.length; j++) if (j !== i && CG.pointInRing(pts[i][0], pts[i][1], loops[j])) depth++;
      const ccw = CG.signedArea(l) > 0;
      return (depth % 2 === 0) === ccw ? l : l.slice().reverse();
    });
  };

  function minSeparation(rings, clip, v) {
    let m = Infinity;
    const nc = clip.length;
    for (const r of rings) {
      const n = r.length;
      for (let i = 0; i < n; i++) {
        const a = r[i], b = r[(i + 1) % n];
        const ax = a[0] + v[0], ay = a[1] + v[1], bx = b[0] + v[0], by = b[1] + v[1];
        for (let j = 0; j < nc; j++) {
          const c = clip[j], d = clip[(j + 1) % nc];
          m = Math.min(m, CG.distPointSeg(ax, ay, c[0], c[1], d[0], d[1]), CG.distPointSeg(c[0], c[1], ax, ay, bx, by));
        }
      }
    }
    return m;
  }

  // Вайлер–Атертон. subject — набор контуров (вогнутые, дыры, самопересечения), clip — простой многоугольник.
  // Возвращает контуры результата (внешние CCW, дыры CW). Заполнять по правилу even-odd.
  CG.weilerAtherton = function (subjectRings, clipRing0) {
    const clip = CG.ensureCCW(CG.cleanRing(clipRing0));
    const subj = CG.prepareSubject(subjectRings);
    if (clip.length < 3 || !subj.length) return [];
    // Символическое возмущение: общий сдвиг субъекта, исключающий вершины на границе окна
    let v = [0, 0], best = -1;
    for (let k = 0; k < 40; k++) {
      const ang = 0.7 + k * 2.399963, mag = 5e-7 * (1 + 0.15 * k);
      const cand = [Math.cos(ang) * mag, Math.sin(ang) * mag];
      const sep = minSeparation(subj, clip, cand);
      if (sep > best) { best = sep; v = cand; }
      if (sep > 4 * EPS) break;
    }
    const S = subj.map(r => r.map(p => [p[0] + v[0], p[1] + v[1]]));
    const subjLists = S.map(r => r.map(p => ({ x: p[0], y: p[1], inter: false, orig: true })));
    const clipLists = clip.map(p => ({ x: p[0], y: p[1], inter: false }));
    const subjIns = S.map(r => r.map(() => []));
    const clipIns = clip.map(() => []);
    let count = 0;
    for (let ri = 0; ri < S.length; ri++) {
      const r = S[ri], n = r.length;
      for (let i = 0; i < n; i++) {
        const a = r[i], b = r[(i + 1) % n];
        const d1x = b[0] - a[0], d1y = b[1] - a[1];
        for (let j = 0; j < clip.length; j++) {
          const c = clip[j], d = clip[(j + 1) % clip.length];
          const d2x = d[0] - c[0], d2y = d[1] - c[1];
          const den = cross(d1x, d1y, d2x, d2y);
          if (Math.abs(den) < 1e-14) continue;
          const t = cross(c[0] - a[0], c[1] - a[1], d2x, d2y) / den;
          const u = cross(c[0] - a[0], c[1] - a[1], d1x, d1y) / den;
          if (t > 0 && t < 1 && u > 0 && u < 1) {
            const x = a[0] + t * d1x, y = a[1] + t * d1y;
            const sn = { x, y, inter: true, entering: cross(d2x, d2y, d1x, d1y) > 0, visited: false };
            const cn = { x, y, inter: true, visited: false };
            sn.twin = cn; cn.twin = sn;
            subjIns[ri][i].push({ t, node: sn }); clipIns[j].push({ t: u, node: cn });
            count++;
          }
        }
      }
    }
    const link = arr => { arr.forEach((n, i) => { n.next = arr[(i + 1) % arr.length]; }); };
    const subjFull = S.map((r, ri) => {
      const arr = [];
      r.forEach((p, i) => { arr.push(subjLists[ri][i]); subjIns[ri][i].sort((a, b) => a.t - b.t).forEach(q => arr.push(q.node)); });
      link(arr); return arr;
    });
    const clipFull = [];
    clip.forEach((p, j) => { clipFull.push(clipLists[j]); clipIns[j].sort((a, b) => a.t - b.t).forEach(q => clipFull.push(q.node)); });
    link(clipFull);

    const out = [];
    const finish = pts => {
      const r = CG.cleanRing(pts.map(n => (n.orig ? [n.x - v[0], n.y - v[1]] : [n.x, n.y])));
      if (r.length < 3) return;
      const a = Math.abs(CG.signedArea(r)), per = CG.perimeter(r);
      if (a < 1e-12 || 2 * a / per < 4e-6) return; // сливер от возмущения
      out.push(r);
    };
    if (count) {
      for (const list of subjFull) {
        for (const start of list) {
          if (!start.inter || !start.entering || start.visited) continue;
          const pts = []; let cur = start, guard = 0, ok = true;
          do {
            pts.push(cur); cur.visited = true; cur.twin.visited = true;
            cur = cur.next;
            while (!cur.inter) { pts.push(cur); cur = cur.next; if (++guard > 1e6) { ok = false; break; } }
            if (!ok) break;
            pts.push(cur); cur.visited = true; cur.twin.visited = true;
            cur = cur.twin.next;
            while (!cur.inter) { pts.push(cur); cur = cur.next; if (++guard > 1e6) { ok = false; break; } }
            if (!ok) break;
            cur = cur.twin; cur.twin.visited = true;
            if (cur !== start && cur.visited) { ok = false; break; }
          } while (cur !== start);
          if (ok) finish(pts);
        }
      }
    }
    // контуры без пересечений
    const crossed = new Set();
    subjFull.forEach((list, i) => { if (list.some(n => n.inter)) crossed.add(i); });
    subjFull.forEach((list, i) => {
      if (crossed.has(i)) return;
      const r = S[i];
      if (CG.pointInRing(r[0][0], r[0][1], clip)) finish(list);
    });
    if (!count) {
      let cnt = 0;
      for (const r of S) if (CG.pointInRing(clip[0][0], clip[0][1], r)) cnt++;
      if (cnt % 2 === 1) out.push(clip.map(p => [p[0], p[1]]));
    }
    return out;
  };
})(typeof window !== 'undefined' ? window : globalThis);
