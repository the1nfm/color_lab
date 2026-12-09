(function () {
  'use strict';
  const CG = window.CG, $ = id => document.getElementById(id);
  const cv = $('cv'), ctx = cv.getContext('2d');

  const SAMPLE = `# Классический формат: n, n строк X1 Y1 X2 Y2, затем окно Xmin Ymin Xmax Ymax
15
-3 -1 12 8
-2 4 3 4
2 2 5 4
-3 8 3 -2
5 -3 5 9
0 -2 0 8
-1 6 9 6
-4 2 -1 7
7 1 8 3
0 0 0 0
6 5 6 5
6 -1 6 -1
-2 -2 9 8
6 0 12 0
-1 -1 7 5
0 0 6 5
`;
  const POLY = body => '0\n0 0 10 10\n' + body;
  const PRESETS = {
    convex: POLY('POLYGON 5 -3 2 4 -4 12 3 9 10 1 9'),
    concave: POLY('POLYGON 8 1 -5 4 -5 4 10.5 6 10.5 6 -5 9 -5 9 12 1 12'),
    hole: POLY('POLYGON 4 -5 -5 15 -5 15 15 -5 15\nPOLYGON 4 3 3 3 7 7 7 7 3\nPOLYGON 4 8 3 8 7 14 7 14 3'),
    eight: POLY('POLYGON 4 -2 -2 12 12 12 -2 -2 12'),
    star: POLY('POLYGON 5 5 -3 9 11 -2 4 12 4 1 11'),
    vertex: POLY('POLYGON 3 -5 -5 15 15 -5 15'),
    lwin: POLY('CLIP 6 0 0 10 0 10 4 4 4 4 10 0 10\nPOLYGON 4 -1 -1 11 -1 11 11 -1 11\nPOLYGON 4 2 2 2 6 6 6 6 2')
  };

  const S = { mode: 'seg', segs: [], win: { xmin: 0, ymin: 0, xmax: 10, ymax: 10 }, clip: null, polys: [], view: { cx: 5, cy: 4, k: 40 }, big: null };
  let W = 0, H = 0, dpr = 1, dirty = true, bgDirty = true, bgCanvas = null, lastT = 0, fpsEMA = 60, qEMA = 0, animT = 0;
  const msg = (t, ok) => { const m = $('msg'); m.textContent = t || ''; m.className = 'msg' + (ok ? ' ok' : ''); };
  const rq = () => { dirty = true; };

  const sx = x => W / 2 + (x - S.view.cx) * S.view.k;
  const sy = y => H / 2 - (y - S.view.cy) * S.view.k;
  const wx = px => (px - W / 2) / S.view.k + S.view.cx;
  const wy = py => -(py - H / 2) / S.view.k + S.view.cy;
  function resize() {
    dpr = window.devicePixelRatio || 1;
    const r = cv.getBoundingClientRect();
    W = Math.max(r.width, 10); H = Math.max(r.height, 10);
    cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
    bgDirty = true; rq();
  }
  window.addEventListener('resize', resize);

  function applyScene(sc, keepMode) {
    S.segs = sc.segments.map(s => s.slice());
    if (sc.window) S.win = sc.window;
    S.clip = sc.clip; S.polys = sc.polygons;
    if (!keepMode) setMode(sc.polygons.length ? 'poly' : 'seg');
    if (sc.clip) { $('convexWin').checked = false; $('convexWinP').checked = true; } else { $('convexWinP').checked = false; }
    fit(); rq();
  }
  function fit() {
    let x0 = S.win.xmin, y0 = S.win.ymin, x1 = S.win.xmax, y1 = S.win.ymax;
    const add = (x, y) => { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); };
    if (S.mode === 'big' && S.big) { x0 = y0 = 0; x1 = y1 = 1000; }
    else { S.segs.forEach(s => { add(s[0], s[1]); add(s[2], s[3]); }); S.polys.forEach(r => r.forEach(p => add(p[0], p[1]))); if (S.clip) S.clip.forEach(p => add(p[0], p[1])); }
    const w = Math.max(x1 - x0, 1e-6), h = Math.max(y1 - y0, 1e-6);
    S.view.cx = (x0 + x1) / 2; S.view.cy = (y0 + y1) / 2;
    S.view.k = Math.min(W / (w * 1.25), H / (h * 1.25)); bgDirty = true; rq();
  }
  function setMode(m) {
    S.mode = m; document.body.dataset.mode = m; $('mode').value = m;
    if (m === 'big') { if (!S.big) genBig(); else fit(); } else fit();
    rq();
  }

  function niceStep(px) {
    const raw = px / S.view.k, p = Math.pow(10, Math.floor(Math.log10(raw))), f = raw / p;
    return (f < 1.5 ? 1 : f < 3.5 ? 2 : f < 7.5 ? 5 : 10) * p;
  }
  function drawGrid() {
    const st = niceStep(70), x0 = wx(0), x1 = wx(W), y1 = wy(0), y0 = wy(H);
    ctx.lineWidth = 1; ctx.font = '11px system-ui'; ctx.fillStyle = '#556';
    ctx.strokeStyle = '#e6eaf2'; ctx.beginPath();
    for (let x = Math.ceil(x0 / st) * st; x <= x1; x += st) { ctx.moveTo(Math.round(sx(x)) + .5, 0); ctx.lineTo(Math.round(sx(x)) + .5, H); }
    for (let y = Math.ceil(y0 / st) * st; y <= y1; y += st) { ctx.moveTo(0, Math.round(sy(y)) + .5); ctx.lineTo(W, Math.round(sy(y)) + .5); }
    ctx.stroke();
    const ax = Math.min(Math.max(sx(0), 0), W - 1), ay = Math.min(Math.max(sy(0), 0), H - 1);
    ctx.strokeStyle = '#333'; ctx.lineWidth = 1.5; ctx.beginPath();
    ctx.moveTo(0, ay); ctx.lineTo(W, ay); ctx.moveTo(ax, 0); ctx.lineTo(ax, H); ctx.stroke();
    const dec = Math.max(0, -Math.floor(Math.log10(st)));
    for (let x = Math.ceil(x0 / st) * st; x <= x1; x += st) if (Math.abs(x) > st / 2) ctx.fillText((+x.toFixed(dec + 1)).toString(), sx(x) + 2, Math.min(Math.max(ay + 12, 12), H - 4));
    for (let y = Math.ceil(y0 / st) * st; y <= y1; y += st) if (Math.abs(y) > st / 2) ctx.fillText((+y.toFixed(dec + 1)).toString(), Math.min(Math.max(ax + 4, 2), W - 40), sy(y) - 2);
    ctx.fillText('x', W - 12, Math.min(Math.max(ay - 5, 10), H - 4)); ctx.fillText('y', Math.min(Math.max(ax + 6, 2), W - 10), 12);
  }
  function ringPath(r) { r.forEach((p, i) => (i ? ctx.lineTo(sx(p[0]), sy(p[1])) : ctx.moveTo(sx(p[0]), sy(p[1])))); ctx.closePath(); }
  function dot(x, y, col, r) { ctx.fillStyle = col; ctx.beginPath(); ctx.arc(sx(x), sy(y), r || 4, 0, 6.2832); ctx.fill(); }
  function winRing(useClip) { return useClip && S.clip ? S.clip : CG.rectToRing(S.win); }
  function drawWindow(ring, handles) {
    ctx.beginPath(); ringPath(ring); ctx.fillStyle = 'rgba(21,101,192,.07)'; ctx.fill();
    ctx.strokeStyle = '#1565c0'; ctx.lineWidth = 2.5; ctx.stroke();
    if (handles) ring.forEach(p => dot(p[0], p[1], '#1565c0', 4.5));
  }

  function drawSeg() {
    const useClip = $('convexWin').checked, alg = $('alg').value;
    const ring = winRing(useClip);
    drawWindow(ring, true);
    let P = null;
    if (alg === 'cb' || useClip) {
      P = CG.prepareConvex(ring);
      msg(P.convex ? '' : 'Окно не выпукло: Сайрус–Бек неприменим');
    } else msg('');
    ctx.lineCap = 'round';
    ctx.strokeStyle = 'rgba(211,47,47,.75)'; ctx.lineWidth = 1.5; ctx.beginPath();
    for (const s of S.segs) { ctx.moveTo(sx(s[0]), sy(s[1])); ctx.lineTo(sx(s[2]), sy(s[3])); }
    ctx.stroke();
    ctx.strokeStyle = '#00a152'; ctx.lineWidth = 4; ctx.beginPath();
    if (!(alg === 'cb' && !P.convex)) for (const s of S.segs) {
      const r = CG.clipSeg(alg, s[0], s[1], s[2], s[3], alg === 'cb' ? P : S.win);
      if (r) { ctx.moveTo(sx(r[0]), sy(r[1])); ctx.lineTo(sx(r[2]), sy(r[3])); if (r[0] === r[2] && r[1] === r[3]) ctx.lineTo(sx(r[2]) + 0.01, sy(r[3])); }
    }
    ctx.stroke();
    if (S.segs.length < 300) for (const s of S.segs) { dot(s[0], s[1], '#b71c1c', 3.5); dot(s[2], s[3], '#b71c1c', 3.5); }
    updateStats();
  }
  let statKey = '';
  function updateStats() {
    const useClip = $('convexWin').checked;
    const key = JSON.stringify([S.segs, S.win, useClip ? S.clip : 0]);
    if (key === statKey || S.segs.length > 20000) return; statKey = key;
    const rows = [['cs', 'Сазерленд–Коэн'], ['lb', 'Лианг–Барски'], ['mp', 'Ср. точка'], ['cb', 'Сайрус–Бек']];
    let html = '<tr><th>Алгоритм</th><th>видим.</th><th>×</th><th>÷</th><th>÷2</th><th>мкс</th></tr>';
    const Pr = CG.prepareConvex(winRing(useClip));
    for (const [a, name] of rows) {
      if (useClip && a !== 'cb') { html += `<tr><td>${name}</td><td colspan="5">нужно прямоугольное окно</td></tr>`; continue; }
      const st = CG.newStats(); let vis = 0;
      const reps = Math.max(1, Math.floor(20000 / Math.max(1, S.segs.length)));
      const t0 = performance.now();
      for (let r = 0; r < reps; r++) for (const s of S.segs) if (CG.clipSeg(a, s[0], s[1], s[2], s[3], a === 'cb' ? Pr : S.win, r === 0 ? st : undefined) && r === 0) vis++;
      const us = (performance.now() - t0) * 1000 / reps;
      html += `<tr><td>${name}</td><td>${vis}</td><td>${st.mul}</td><td>${st.div}</td><td>${st.half}</td><td>${us.toFixed(0)}</td></tr>`;
    }
    $('stats').innerHTML = html;
  }

  function drawPoly() {
    const useClip = $('convexWinP').checked, ring = winRing(useClip), alg = $('palg').value;
    ctx.beginPath(); S.polys.forEach(r => ringPath(r));
    ctx.fillStyle = 'rgba(211,47,47,.10)'; ctx.fill('evenodd');
    ctx.strokeStyle = 'rgba(211,47,47,.9)'; ctx.lineWidth = 1.8; ctx.setLineDash([6, 4]); ctx.stroke(); ctx.setLineDash([]);
    const t0 = performance.now(); let res = [], note = '';
    try {
      if (alg === 'wa') res = CG.weilerAtherton(S.polys, ring);
      else {
        const P = CG.prepareConvex(ring);
        if (!P.convex) note = 'Окно не выпукло: Сазерленд–Ходжман неприменим';
        else S.polys.forEach(r => { const o = CG.sutherlandHodgman(r, P); if (o.length) res.push(o); });
      }
    } catch (e) { note = 'Ошибка: ' + e.message; }
    const dt = performance.now() - t0;
    drawWindow(ring, true);
    ctx.beginPath(); res.forEach(r => ringPath(r));
    ctx.fillStyle = 'rgba(0,161,82,.40)'; ctx.fill('evenodd'); ctx.strokeStyle = '#00793d'; ctx.lineWidth = 2.5; ctx.stroke();
    S.polys.forEach(r => r.forEach(p => dot(p[0], p[1], '#b71c1c', 3.5)));
    const area = res.reduce((s, r) => s + (alg === 'wa' ? CG.signedArea(r) : Math.abs(CG.signedArea(r))), 0);
    msg(note);
    $('polyInfo').textContent = `Контуров субъекта: ${S.polys.length}\nКонтуров результата: ${res.length}\nПлощадь результата: ${area.toFixed(4)}\nВремя: ${dt.toFixed(3)} мс\n` +
      (alg === 'sh' && S.polys.length > 1 ? 'Сазерленд–Ходжман не умеет дыры: контуры отсекаются независимо\n' : '');
  }

  function genBig() {
    const n = +$('bigN').value, depth = +$('bigDepth').value, len = +$('bigLen').value, clustered = $('bigDist').value === 'c';
    msg('Генерация и построение дерева…', true);
    setTimeout(() => {
      let t0 = performance.now();
      const segs = CG.genSegments(n, 1000, len, clustered, 12345);
      const tGen = performance.now() - t0; t0 = performance.now();
      const qt = new CG.Quadtree(segs, n, depth);
      const tBuild = performance.now() - t0;
      S.big = { n, segs, qt, out: new Float64Array(4 * n), tGen, tBuild, depth, info: {}, stats: CG.newStats() };
      S.win = { xmin: 440, ymin: 460, xmax: 560, ymax: 540 };
      bgDirty = true; fit(); msg(`Готово: ${n} отрезков, узлов ${qt.m}, построение ${tBuild.toFixed(0)} мс`, true); rq();
    }, 20);
  }
  function drawBig() {
    const B = S.big; if (!B) return;
    if ($('bigBg').checked) {
      if (bgDirty || !bgCanvas) {
        bgCanvas = bgCanvas || document.createElement('canvas'); bgCanvas.width = cv.width; bgCanvas.height = cv.height;
        const c = bgCanvas.getContext('2d'); c.setTransform(dpr, 0, 0, dpr, 0, 0); c.clearRect(0, 0, W, H);
        const stride = Math.max(1, Math.floor(B.n / 40000)); c.strokeStyle = 'rgba(211,47,47,.35)'; c.lineWidth = 1; c.beginPath();
        for (let i = 0; i < B.n; i += stride) { const o = 4 * i; c.moveTo(sx(B.segs[o]), sy(B.segs[o + 1])); c.lineTo(sx(B.segs[o + 2]), sy(B.segs[o + 3])); }
        c.stroke(); bgDirty = false;
      }
      ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.drawImage(bgCanvas, 0, 0); ctx.restore();
    }
    ctx.strokeStyle = '#999'; ctx.lineWidth = 1; ctx.strokeRect(sx(0), sy(1000), 1000 * S.view.k, 1000 * S.view.k);
    const alg = CG.algorithms[$('bigAlg').value], st = B.stats; st.mul = st.div = st.half = 0;
    const t0 = performance.now();
    const k = $('bigMethod').value === 'qt' ? B.qt.query(S.win, alg, B.out, st, B.info) : CG.bruteQuery(B.segs, B.n, S.win, alg, B.out, st, B.info);
    const tq = performance.now() - t0; qEMA = qEMA ? qEMA * 0.9 + tq * 0.1 : tq;
    const o = B.out; ctx.lineCap = 'round'; ctx.strokeStyle = '#00a152'; ctx.lineWidth = 1.5; ctx.beginPath();
    for (let i = 0; i < k; i++) { const j = 4 * i; ctx.moveTo(sx(o[j]), sy(o[j + 1])); ctx.lineTo(sx(o[j + 2]), sy(o[j + 3])); }
    ctx.stroke();
    drawWindow(CG.rectToRing(S.win), true);
    const I = B.info;
    $('bigInfo').textContent = `Отрезков: ${B.n}, узлов дерева: ${B.qt.m}, глубина ≤ ${B.depth}\nПостроение: ${B.tBuild.toFixed(0)} мс\n` +
      `Отсечение (скольз. сред.): ${qEMA.toFixed(2)} мс\nКадр: ${fpsEMA.toFixed(0)} FPS\nУзлов посещено: ${I.nodes}\n` +
      `Принято кластером целиком: ${I.whole}\nТривиально принято (маски): ${I.trivial}\nТривиально отброшено (маски): ${I.rejected}\n` +
      `Отсечено алгоритмом: ${I.clipped}\nВидимых отрезков: ${I.visible}\n× ${st.mul}  ÷ ${st.div}  ÷2 ${st.half}`;
  }

  function frame(t) {
    const dt = t - lastT; lastT = t;
    if (S.mode === 'big' && $('bigAnim').checked && S.big) {
      animT += dt; const a = animT * 0.00045, w = S.win.xmax - S.win.xmin, h = S.win.ymax - S.win.ymin;
      const cx = 500 + 380 * Math.sin(a * 0.7), cy = 500 + 380 * Math.sin(a * 1.1 + 1);
      S.win = { xmin: cx - w / 2, xmax: cx + w / 2, ymin: cy - h / 2, ymax: cy + h / 2 }; dirty = true;
    }
    if (dirty) {
      dirty = false;
      if (dt > 0 && dt < 500) fpsEMA = fpsEMA * 0.9 + (1000 / dt) * 0.1;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, W, H);
      if (S.mode === 'seg') { drawGrid(); drawSeg(); }
      else if (S.mode === 'poly') { drawGrid(); drawPoly(); }
      else { drawBig(); drawGrid(); }
    }
    requestAnimationFrame(frame);
  }

  let drag = null;
  const usingClip = () => (S.mode === 'seg' ? $('convexWin').checked : S.mode === 'poly' ? $('convexWinP').checked : false) && !!S.clip;
  function handles() {
    const h = [];
    if (S.mode === 'seg') S.segs.forEach((s, i) => { h.push({ t: 'sp', i, j: 0, x: s[0], y: s[1] }, { t: 'sp', i, j: 2, x: s[2], y: s[3] }); });
    if (S.mode === 'poly') S.polys.forEach((r, ri) => r.forEach((p, i) => h.push({ t: 'pv', ri, i, x: p[0], y: p[1] })));
    if (usingClip()) S.clip.forEach((p, i) => h.push({ t: 'cv', i, x: p[0], y: p[1] }));
    else { const w = S.win; [[0, 0], [1, 0], [1, 1], [0, 1]].forEach(([a, b]) => h.push({ t: 'wc', a, b, x: a ? w.xmax : w.xmin, y: b ? w.ymax : w.ymin })); }
    return h;
  }
  function ensureClip() {
    if (!S.clip) { const w = S.win, cx = (w.xmin + w.xmax) / 2, cy = (w.ymin + w.ymax) / 2, rx = (w.xmax - w.xmin) / 2, ry = (w.ymax - w.ymin) / 2; S.clip = [[cx - rx, cy], [cx - rx / 2, cy - ry], [cx + rx / 2, cy - ry], [cx + rx, cy], [cx + rx / 2, cy + ry], [cx - rx / 2, cy + ry]]; }
  }
  function pos(e) { const r = cv.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; }
  cv.addEventListener('pointerdown', e => {
    cv.setPointerCapture(e.pointerId);
    const [px, py] = pos(e), x = wx(px), y = wy(py);
    let best = null, bd = 12;
    for (const h of handles()) { const d = Math.hypot(sx(h.x) - px, sy(h.y) - py); if (d < bd) { bd = d; best = h; } }
    if (best) { drag = { h: best }; return; }
    const inWin = usingClip() ? CG.pointInRing(x, y, S.clip) : (x >= S.win.xmin && x <= S.win.xmax && y >= S.win.ymin && y <= S.win.ymax);
    if (inWin) { drag = { body: true, x, y }; return; }
    drag = { pan: true, px, py, cx: S.view.cx, cy: S.view.cy };
  });
  cv.addEventListener('pointermove', e => {
    const [px, py] = pos(e), x = wx(px), y = wy(py);
    $('coord').textContent = `x = ${x.toFixed(3)}   y = ${y.toFixed(3)}`;
    if (!drag) return;
    if (drag.pan) { S.view.cx = drag.cx - (px - drag.px) / S.view.k; S.view.cy = drag.cy + (py - drag.py) / S.view.k; bgDirty = true; }
    else if (drag.body) {
      const dx = x - drag.x, dy = y - drag.y; drag.x = x; drag.y = y;
      if (usingClip()) S.clip.forEach(p => { p[0] += dx; p[1] += dy; });
      else { S.win.xmin += dx; S.win.xmax += dx; S.win.ymin += dy; S.win.ymax += dy; }
      if (S.mode === 'big') $('bigAnim').checked = false;
    } else {
      const h = drag.h;
      if (h.t === 'sp') { S.segs[h.i][h.j] = x; S.segs[h.i][h.j + 1] = y; }
      else if (h.t === 'pv') { S.polys[h.ri][h.i] = [x, y]; }
      else if (h.t === 'cv') { S.clip[h.i] = [x, y]; }
      else {
        const w = S.win; if (h.a) w.xmax = x; else w.xmin = x; if (h.b) w.ymax = y; else w.ymin = y;
        if (w.xmin > w.xmax) { [w.xmin, w.xmax] = [w.xmax, w.xmin]; h.a ^= 1; }
        if (w.ymin > w.ymax) { [w.ymin, w.ymax] = [w.ymax, w.ymin]; h.b ^= 1; }
        if (S.mode === 'big') $('bigAnim').checked = false;
      }
    }
    rq();
  });
  const end = () => { drag = null; };
  cv.addEventListener('pointerup', end); cv.addEventListener('pointercancel', end);
  cv.addEventListener('wheel', e => {
    e.preventDefault();
    const [px, py] = pos(e), x = wx(px), y = wy(py), f = Math.exp(-e.deltaY * 0.0015);
    S.view.k = Math.min(Math.max(S.view.k * f, 1e-3), 1e6);
    S.view.cx = x - (px - W / 2) / S.view.k; S.view.cy = y + (py - H / 2) / S.view.k; bgDirty = true; rq();
  }, { passive: false });

  $('mode').onchange = e => setMode(e.target.value);
  $('alg').onchange = () => { if ($('alg').value !== 'cb') $('convexWin').checked = false; rq(); };
  $('convexWin').onchange = e => { if (e.target.checked) { ensureClip(); $('alg').value = 'cb'; } rq(); };
  $('convexWinP').onchange = e => { if (e.target.checked) ensureClip(); rq(); };
  $('palg').onchange = rq;
  $('addSeg').onclick = () => { const w = S.win, r = Math.random; S.segs.push([w.xmin - 2 + r() * 4, w.ymin - 2 + r() * 4, w.xmax - 2 + r() * 4, w.ymax - 2 + r() * 4]); rq(); };
  $('randSegs').onclick = () => { const v = S.view, hw = W / 2 / v.k, hh = H / 2 / v.k, r = () => Math.random() * 2 - 1; for (let i = 0; i < 20; i++) S.segs.push([v.cx + r() * hw * .9, v.cy + r() * hh * .9, v.cx + r() * hw * .9, v.cy + r() * hh * .9]); rq(); };
  $('clearSegs').onclick = () => { S.segs = []; rq(); };
  $('preset').onchange = e => {
    if (!e.target.value) return;
    applyScene(CG.parseScene(PRESETS[e.target.value]), true);
    $('convexWinP').checked = e.target.value === 'lwin'; fit(); rq();
  };
  $('bigGen').onclick = genBig;
  $('bigBg').onchange = () => { bgDirty = true; rq(); };
  ['bigMethod', 'bigAlg', 'bigAnim'].forEach(id => $(id).onchange = rq);
  $('fit').onclick = fit;
  $('load').onclick = () => $('file').click();
  function loadText(t) { try { applyScene(CG.parseScene(t)); msg('Файл загружен', true); } catch (err) { msg('Ошибка файла: ' + err.message); } }
  $('file').onchange = e => { const f = e.target.files[0]; if (f) f.text().then(loadText); e.target.value = ''; };
  window.addEventListener('dragover', e => e.preventDefault());
  window.addEventListener('drop', e => { e.preventDefault(); const f = e.dataTransfer.files[0]; if (f) f.text().then(loadText); });
  $('save').onclick = () => {
    const sc = { segments: S.segs, window: S.win, clip: S.clip, polygons: S.polys };
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([CG.serializeScene(sc)], { type: 'text/plain' })); a.download = 'scene.txt'; a.click();
  };

  resize();
  applyScene(CG.parseScene(SAMPLE), true); document.body.dataset.mode = 'seg';
  requestAnimationFrame(frame);
})();
