(function (g) {
  'use strict';
  const CG = g.CG = g.CG || {};
  // Формат: классический (n, n строк по 4 числа, окно Xmin Ymin Xmax Ymax)
  // + необязательные секции: CLIP m x y ..., POLYGON m x y ... (можно несколько: внешний контур и дыры)
  CG.parseScene = function (text) {
    const tok = text.replace(/#[^\n]*/g, ' ').split(/\s+/).filter(Boolean);
    let i = 0;
    const num = what => {
      if (i >= tok.length) throw new Error('Неожиданный конец файла: ожидалось ' + what);
      const v = Number(tok[i++].replace(',', '.'));
      if (!Number.isFinite(v)) throw new Error('Не число (' + what + '): ' + tok[i - 1]);
      return v;
    };
    const scene = { segments: [], window: null, clip: null, polygons: [] };
    const readSegs = () => { const n = num('число отрезков'); for (let k = 0; k < n; k++) scene.segments.push([num('X1'), num('Y1'), num('X2'), num('Y2')]); };
    const readWin = () => { const a = num('Xmin'), b = num('Ymin'), c = num('Xmax'), d = num('Ymax'); scene.window = { xmin: Math.min(a, c), ymin: Math.min(b, d), xmax: Math.max(a, c), ymax: Math.max(b, d) }; };
    const readRing = () => { const m = num('число вершин'), r = []; for (let k = 0; k < m; k++) r.push([num('x'), num('y')]); return r; };
    if (tok.length && Number.isFinite(Number(tok[0]))) {
      readSegs();
      if (i < tok.length && Number.isFinite(Number(tok[i]))) readWin();
    }
    while (i < tok.length) {
      const kw = tok[i++].toUpperCase();
      if (kw === 'SEGMENTS') readSegs();
      else if (kw === 'WINDOW') readWin();
      else if (kw === 'CLIP') scene.clip = readRing();
      else if (kw === 'POLYGON') scene.polygons.push(readRing());
      else throw new Error('Неизвестная секция: ' + kw);
    }
    return scene;
  };
  CG.serializeScene = function (sc) {
    const f = v => String(+v.toFixed(6));
    let s = sc.segments.length + '\n' + sc.segments.map(a => a.map(f).join(' ')).join('\n') + '\n';
    s += [sc.window.xmin, sc.window.ymin, sc.window.xmax, sc.window.ymax].map(f).join(' ') + '\n';
    if (sc.clip) s += 'CLIP ' + sc.clip.length + '\n' + sc.clip.map(p => p.map(f).join(' ')).join('\n') + '\n';
    for (const r of sc.polygons) s += 'POLYGON ' + r.length + '\n' + r.map(p => p.map(f).join(' ')).join('\n') + '\n';
    return s;
  };
})(typeof window !== 'undefined' ? window : globalThis);
