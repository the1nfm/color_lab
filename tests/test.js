const fs = require('fs'), path = require('path');
['geom', 'segments', 'convex', 'weiler', 'quadtree', 'parser'].forEach(m => require('../src/' + m + '.js'));
const CG = globalThis.CG;
const W = { xmin: 0, ymin: 0, xmax: 10, ymax: 10 };
const P = CG.prepareConvex(CG.rectToRing(W));
const near = (a, b, e = 1e-6) => Math.abs(a - b) <= e;
let fail = 0, total = 0;
const rows = [];
function check(ok, msg) { total++; if (!ok) { fail++; console.log('FAIL:', msg); } }
const cmpSeg = (r, exp, tol) => (exp === null ? r === null : r !== null && exp.every((v, i) => near(r[i], v, tol)));
const cmpSegRev = (r, exp) => cmpSeg(r, exp) || (r && exp && cmpSeg([r[2], r[3], r[0], r[1]], exp));

const segCases = [
  ['Внутри окна', '', [2, 2, 8, 8], [2, 2, 8, 8]],
  ['Целиком слева (тривиальный отброс)', '', [-5, 2, -1, 8], null],
  ['Пересекает окно насквозь', '', [-5, 5, 15, 5], [0, 5, 10, 5]],
  ['Диагональ через вершины окна', 'вершины', [-5, -5, 15, 15], [0, 0, 10, 10]],
  ['Лежит на левой границе (длиннее окна)', 'граница', [0, -5, 0, 15], [0, 0, 0, 10]],
  ['Лежит на верхней границе (длиннее окна)', 'граница', [-3, 10, 13, 10], [0, 10, 10, 10]],
  ['Лежит на границе, внутри окна', 'граница', [0, 2, 0, 5], [0, 2, 0, 5]],
  ['Лежит на нижней границе, касается вершины', 'граница', [5, 0, 20, 0], [5, 0, 10, 0]],
  ['Точка в вершине (0,0)', 'точка=вершина', [0, 0, 0, 0], [0, 0, 0, 0]],
  ['Точка в вершине (10,10)', 'точка=вершина', [10, 10, 10, 10], [10, 10, 10, 10]],
  ['Точка в вершине (0,10)', 'точка=вершина', [0, 10, 0, 10], [0, 10, 0, 10]],
  ['Точка в вершине (10,0)', 'точка=вершина', [10, 0, 10, 0], [10, 0, 10, 0]],
  ['Точка снаружи у вершины', 'точка', [10.001, 10.001, 10.001, 10.001], null],
  ['Точка внутри', 'точка', [3, 4, 3, 4], [3, 4, 3, 4]],
  ['Касание угла снаружи (x+y=0)', 'вершины', [-5, 5, 5, -5], [0, 0, 0, 0]],
  ['Касание угла (10,10) и дальше наружу', 'вершины', [10, 10, 20, 20], [10, 10, 10, 10]],
  ['Мимо угла, не тривиальный отброс', '', [-5, 4, 4, -5], null],
  ['Срезает угол окна', '', [-5, 6, 6, -5], [0, 1, 1, 0]],
  ['Параллельно границе снаружи (вертикаль)', 'граница', [-1, -5, -1, 15], null],
  ['Параллельно границе снаружи (горизонталь)', 'граница', [-5, 11, 15, 11], null],
  ['Конец ровно на границе, второй внутри', 'граница', [10, 5, 4, 5], [10, 5, 4, 5]],
  ['Допуск ε: на 1e-8 левее границы', 'ε', [-1e-8, 5, 5, 5], [0, 5, 5, 5]],
  ['Допуск ε: на 5e-8 выше границы по y', 'ε', [2, 10 + 5e-8, 8, 10 + 5e-8], [2, 10, 8, 10]],
  ['Вертикальный отрезок через окно', '', [4, -3, 4, 13], [4, 0, 4, 10]],
  ['Очень короткий отрезок у границы', 'вырожд.', [-1e-6, 5, 1e-6, 5], [0, 5, 1e-6, 5]],
];
const algs = ['cs', 'lb', 'mp', 'cb'];
for (const [name, mark, s, exp] of segCases) {
  const res = {};
  for (const a of algs) {
    const r = CG.clipSeg(a, s[0], s[1], s[2], s[3], a === 'cb' ? P : W);
    res[a] = r;
    check(cmpSegRev(r, exp), `${name} [${a}] -> ${JSON.stringify(r)} ожидалось ${JSON.stringify(exp)}`);
  }
  rows.push([name, mark || '—', s.join(' '), exp ? exp.join(' ') : 'нет', algs.every(a => cmpSegRev(res[a], exp)) ? 'OK' : 'FAIL']);
}
{
  const rnd = CG.rng(7); let bad = 0;
  for (let i = 0; i < 200000; i++) {
    const r = () => Math.round((rnd() * 30 - 10) * (rnd() < 0.5 ? 1 : 4)) / (rnd() < 0.5 ? 1 : 4);
    const s = [r(), r(), r(), r()];
    const out = algs.map(a => CG.clipSeg(a, s[0], s[1], s[2], s[3], a === 'cb' ? P : W));
    const ref = out[3];
    for (let k = 0; k < 3; k++) {
      const o = out[k], tol = k === 2 ? 2e-4 : 1e-6;
      const same = (o === null && ref === null) || (o && ref && (cmpSeg(o, ref, tol) || cmpSeg([o[2], o[3], o[0], o[1]], ref, tol)));
      if (!same) { bad++; if (bad < 5) console.log('расхождение', algs[k], s, o, ref); }
    }
  }
  check(bad === 0, 'случайная сверка отрезков, расхождений: ' + bad);
}
const area = rs => rs.reduce((s, r) => s + CG.signedArea(r), 0);
const polyCases = [];
function pc(name, mark, rings, clip, expArea, expRings) {
  const res = CG.weilerAtherton(rings, clip);
  const a = area(res);
  const ok = near(a, expArea, 1e-4) && (expRings === undefined || res.length === expRings);
  check(ok, `${name}: площадь ${a} (ожид. ${expArea}), контуров ${res.length} (ожид. ${expRings})`);
  polyCases.push([name, mark, expArea, expRings === undefined ? '—' : expRings, a.toFixed(4), res.length, ok ? 'OK' : 'FAIL']);
}
const win = CG.rectToRing(W);
pc('Многоугольник внутри окна', '', [[[2, 2], [8, 2], [5, 8]]], win, 18, 1);
pc('Окно внутри многоугольника', '', [[[-20, -20], [30, -20], [30, 30], [-20, 30]]], win, 100, 1);
pc('Вне окна', '', [[[20, 20], [30, 20], [25, 30]]], win, 0, 0);
pc('Квадрат, выступающий за окно', '', [[[5, 5], [15, 5], [15, 15], [5, 15]]], win, 25, 1);
pc('Ребро через вершину окна (ромб)', 'ребро через вершину', [[[-5, 5], [5, -5], [15, 5], [5, 15]]], win, 100, 1);
pc('Диагональное ребро через вершины (0,0) и (10,10)', 'ребро через вершину', [[[-5, -5], [15, 15], [-5, 15]]], win, 50, 1);
pc('Треугольник, вершина на ребре окна', 'вершина на границе', [[[5, 10], [-5, 20], [15, 20]]], win, 0, undefined);
pc('Квадрат точно совпадает с окном', 'совпадение границ', [win.map(p => p.slice())], win, 100, 1);
pc('Квадрат, ребро лежит на границе окна', 'ребро на границе', [[[0, 0], [10, 0], [10, 5], [0, 5]]], win, 50, 1);
pc('Вогнутая «U» распадается на 2 части', 'распад', [[[1, -5], [4, -5], [4, 10.5], [6, 10.5], [6, -5], [9, -5], [9, 12], [1, 12]]], win, 60, 2);
pc('Многоугольник с дырой', 'дыра', [[[-5, -5], [15, -5], [15, 15], [-5, 15]], [[3, 3], [3, 7], [7, 7], [7, 3]]], win, 100 - 16, 2);
pc('Дыра пересекает границу окна', 'дыра', [[[-5, -5], [15, -5], [15, 15], [-5, 15]], [[8, 3], [8, 7], [14, 7], [14, 3]]], win, 100 - 2 * 4, 1);
pc('Дыра, окно внутри дыры', 'дыра', [[[-50, -50], [50, -50], [50, 50], [-50, 50]], [[-20, -20], [-20, 20], [20, 20], [20, -20]]], win, 0, 0);
pc('Самопересечение: восьмёрка', 'самопересечение', [[[-2, -2], [12, 12], [12, -2], [-2, 12]]], win, 50, undefined);
pc('Вогнутое окно (L-образное), выпуклый субъект', 'вогнутый отсекатель', [[[-1, -1], [11, -1], [11, 11], [-1, 11]]], [[0, 0], [10, 0], [10, 4], [4, 4], [4, 10], [0, 10]], 64, 1);
{
  const rnd = CG.rng(11); let bad = 0;
  for (let it = 0; it < 3000; it++) {
    const n = 5 + ((rnd() * 12) | 0), poly = [];
    for (let i = 0; i < n; i++) { const a = 2 * Math.PI * i / n, r = 2 + rnd() * 9; poly.push([5 + r * Math.cos(a), 5 + r * Math.sin(a)]); }
    const wa = Math.abs(area(CG.weilerAtherton([poly], win)));
    const sh = Math.abs(CG.signedArea(CG.sutherlandHodgman(poly, P)));
    if (Math.abs(wa - sh) > 1e-3) { bad++; if (bad < 4) console.log('WA vs SH', wa, sh); }
  }
  check(bad === 0, 'WA vs Сазерленд–Ходжман на звёздных многоугольниках, расхождений: ' + bad);
  let bad2 = 0; const rnd2 = CG.rng(5);
  for (let it = 0; it < 3000; it++) {
    const n = 3 + ((rnd2() * 6) | 0), poly = [];
    for (let i = 0; i < n; i++) poly.push([Math.round(rnd2() * 16 - 3), Math.round(rnd2() * 16 - 3)]);
    const hull = CG.cleanRing(poly); if (hull.length < 3) continue;
    if (Math.abs(CG.signedArea(hull)) < 1) continue;
    const pts = hull.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    const crs = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
    const lo = [], up = [];
    for (const p of pts) { while (lo.length >= 2 && crs(lo[lo.length - 2], lo[lo.length - 1], p) <= 0) lo.pop(); lo.push(p); }
    for (const p of pts.slice().reverse()) { while (up.length >= 2 && crs(up[up.length - 2], up[up.length - 1], p) <= 0) up.pop(); up.push(p); }
    const cv = lo.slice(0, -1).concat(up.slice(0, -1)); if (cv.length < 3) continue;
    const wa = Math.abs(area(CG.weilerAtherton([cv], win)));
    const sh = Math.abs(CG.signedArea(CG.sutherlandHodgman(cv, P)));
    if (Math.abs(wa - sh) > 1e-3) { bad2++; if (bad2 < 4) console.log('degenerate WA vs SH', JSON.stringify(cv), wa, sh); }
  }
  check(bad2 === 0, 'WA vs SH на целочисленных (вырожденных) выпуклых, расхождений: ' + bad2);
}
{
  const n = 60000, segs = CG.genSegments(n, 1000, 15, true, 3);
  const out1 = new Float64Array(4 * n), out2 = new Float64Array(4 * n);
  for (const depth of [0, 3, 6, 9, 12]) {
    const qt = new CG.Quadtree(segs, n, depth);
    for (const alg of ['cs', 'lb', 'mp']) {
      const w = { xmin: 200, ymin: 300, xmax: 520, ymax: 460 };
      const st = CG.newStats();
      const a = qt.query(w, CG.algorithms[alg], out1, st), b = CG.bruteQuery(segs, n, w, CG.algorithms[alg], out2, st);
      const key = (o, k) => { const r = []; for (let i = 0; i < k; i++) r.push([o[4*i],o[4*i+1],o[4*i+2],o[4*i+3]].map(v => v.toFixed(5)).join(',')); return r.sort(); };
      const ka = key(out1, a), kb = key(out2, b);
      check(a === b && ka.every((v, i) => v === kb[i]), `квадродерево depth=${depth} ${alg}: ${a} vs ${b}`);
    }
  }
}
{
  const sc = CG.parseScene('2\n0 0 5 5\n1 1 2 2\n0 0 10 10\nCLIP 3 0 0 4 0 0 4\nPOLYGON 3 0 0 1 0 0 1');
  check(sc.segments.length === 2 && sc.window.xmax === 10 && sc.clip.length === 3 && sc.polygons.length === 1, 'парсер');
  let threw = false; try { CG.parseScene('2\n1 2 3'); } catch (e) { threw = true; }
  check(threw, 'парсер должен сообщать об ошибках');
  check(JSON.stringify(CG.parseScene(CG.serializeScene(sc))) === JSON.stringify(sc), 'сериализация/разбор');
  for (const f of fs.readdirSync(path.join(__dirname, '..', 'data'))) {
    let ok = true; try { CG.parseScene(fs.readFileSync(path.join(__dirname, '..', 'data', f), 'utf8')); } catch (e) { ok = false; console.log(f, e.message); }
    check(ok, 'файл data/' + f + ' разбирается');
  }
}
console.log(`Тестов: ${total}, провалено: ${fail}`);
let md = '| № | Случай | Маркер | Отрезок | Ожидаемый результат | Все алгоритмы |\n|---|---|---|---|---|---|\n';
rows.forEach((r, i) => { md += `| ${i + 1} | ${r[0]} | ${r[1]} | ${r[2]} | ${r[3]} | ${r[4]} |\n`; });
md += '\n| № | Случай (многоугольники) | Маркер | Ожид. площадь | Ожид. контуров | Получено (площадь) | Получено (контуров) | Статус |\n|---|---|---|---|---|---|---|---|\n';
polyCases.forEach((r, i) => { md += `| ${i + 1} | ${r[0]} | ${r[1] || '—'} | ${r[2]} | ${r[3]} | ${r[4]} | ${r[5]} | ${r[6]} |\n`; });
fs.writeFileSync(path.join(__dirname, 'testcases.md'), md);
process.exit(fail ? 1 : 0);
