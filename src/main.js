import './style.css';
import { V3, M4, generate, eulerCheck } from './model.js';

const $ = id => document.getElementById(id);
const num = id => parseFloat($(id).value) || 0;
const rad = d => d * Math.PI / 180;

let mesh = null, M = M4.ident();
const cam = { yaw: rad(35), pitch: rad(25), dist: 380 };
let target = [0, 0, 40];

function generateNow() {
  mesh = generate(parseInt($('seed').value) || 0, parseInt($('layers').value) || 1);
  const p = mesh.params;
  target = [0, 0, p.H / 2];
  cam.dist = Math.max(300, p.Rout * 3.4);
  $('params').textContent =
`N=${p.N} зубьев, M=${p.M} углов отверстия
Rout=${p.Rout}  Rin=${p.Rin.toFixed(1)}  rhole=${p.rhole.toFixed(1)}
Δx=${p.dx.toFixed(1)}  Δy=${p.dy.toFixed(1)}
H=${p.H.toFixed(1)}  αtwist=${p.twistDeg.toFixed(1)}°  ktaper=${p.taper.toFixed(3)}
слоёв по Z: ${p.layers}`;
}
const applyOp = op => { M = M4.mul(op, M); };
const axisPts = () => [[num('p1x'), num('p1y'), num('p1z')], [num('p2x'), num('p2y'), num('p2z')]];
const worldVerts = () => mesh.vertices.map(v => M4.apply(M, v));

function updateInfo(W) {
  const e = eulerCheck(mesh);
  let cx = 0, cy = 0, cz = 0;
  for (const w of W) { cx += w[0]; cy += w[1]; cz += w[2]; }
  const n = W.length;
  let area = 0;
  for (const [a, b, c] of mesh.triangles) {
    area += V3.len(V3.cross(V3.sub(W[b], W[a]), V3.sub(W[c], W[a]))) / 2;
  }
  $('info').textContent =
`V=${e.V}  E=${e.E}  F=${e.F}
V − E + F = ${e.chi}  ${e.chi === 0 ? '✔ (g=1)' : '✘ ОШИБКА'}
Центр масс (ср. вершин):
 (${(cx / n).toFixed(3)}, ${(cy / n).toFixed(3)}, ${(cz / n).toFixed(3)})
Площадь поверхности: ${area.toFixed(2)}`;
  $('mat').textContent = [0, 1, 2, 3].map(r => [0, 1, 2, 3].map(c => M[r * 4 + c].toFixed(3).padStart(9)).join(' ')).join('\n');
}

// ---------- главный вид ----------
const cMain = $('cMain'), ctxM = cMain.getContext('2d');
function resizeCanvas(c) {
  const r = c.getBoundingClientRect();
  const w = Math.max(10, Math.floor(r.width)), h = Math.max(10, Math.floor(r.height));
  if (c.width !== w || c.height !== h) { c.width = w; c.height = h; }
}
function eyePos() {
  const cp = Math.cos(cam.pitch);
  return [target[0] + cam.dist * cp * Math.cos(cam.yaw), target[1] + cam.dist * cp * Math.sin(cam.yaw), target[2] + cam.dist * Math.sin(cam.pitch)];
}
function project(PV, p, W, H) {
  const c = M4.apply(PV, [p[0], p[1], p[2], 1]);
  if (c[3] <= 1e-6) return null;
  const iw = 1 / c[3], x = c[0] * iw, y = c[1] * iw, z = c[2] * iw;   // деление на w
  return [(x + 1) / 2 * W, (1 - y) / 2 * H, z, c[3]];                  // NDC -> пиксели
}

function renderMain(W3) {
  resizeCanvas(cMain);
  const W = cMain.width, H = cMain.height;
  const eye = eyePos(), V = M4.lookAt(eye, target, [0, 0, 1]);
  const P = M4.perspective(rad(num('fov')), W / H, num('near') || 1, num('far') || 1000);
  const PV = M4.mul(P, V);
  const img = ctxM.createImageData(W, H), buf = img.data, zb = new Float32Array(W * H).fill(Infinity);
  for (let i = 0; i < W * H; i++) { buf[i * 4] = 16; buf[i * 4 + 1] = 19; buf[i * 4 + 2] = 24; buf[i * 4 + 3] = 255; }
  const S = W3.map(w => project(PV, w, W, H));
  const detSign = M4.det3(M) < 0 ? -1 : 1;   // зеркальное отражение: инверсия порядка обхода
  const L = [num('lx'), num('ly'), num('lz')], cull = $('cull').checked, useZ = $('zbuf').checked;
  const base = [120, 170, 255];
  let drawn = 0;
  for (const [ia, ib, ic] of mesh.triangles) {
    const A = W3[ia], B = W3[ib], C = W3[ic], sa = S[ia], sb = S[ib], sc = S[ic];
    if (!sa || !sb || !sc) continue;
    const N = V3.mul(V3.norm(V3.cross(V3.sub(B, A), V3.sub(C, A))), detSign);
    const cen = [(A[0] + B[0] + C[0]) / 3, (A[1] + B[1] + C[1]) / 3, (A[2] + B[2] + C[2]) / 3];
    if (cull && V3.dot(N, V3.sub(eye, cen)) <= 0) continue;
    drawn++;
    const Lv = V3.norm(V3.sub(L, cen)), k = 0.15 + 0.85 * Math.max(0, V3.dot(N, Lv));
    const r = base[0] * k | 0, g = base[1] * k | 0, b = base[2] * k | 0;
    const area = (sb[0] - sa[0]) * (sc[1] - sa[1]) - (sb[1] - sa[1]) * (sc[0] - sa[0]);
    if (Math.abs(area) < 1e-9) continue;
    const x0 = Math.max(0, Math.floor(Math.min(sa[0], sb[0], sc[0]))), x1 = Math.min(W - 1, Math.ceil(Math.max(sa[0], sb[0], sc[0])));
    const y0 = Math.max(0, Math.floor(Math.min(sa[1], sb[1], sc[1]))), y1 = Math.min(H - 1, Math.ceil(Math.max(sa[1], sb[1], sc[1])));
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      const px = x + 0.5, py = y + 0.5;
      const w0 = ((sb[0] - px) * (sc[1] - py) - (sb[1] - py) * (sc[0] - px)) / area;
      const w1 = ((sc[0] - px) * (sa[1] - py) - (sc[1] - py) * (sa[0] - px)) / area;
      const w2 = 1 - w0 - w1;
      if (w0 < -1e-9 || w1 < -1e-9 || w2 < -1e-9) continue;
      const z = w0 * sa[2] + w1 * sb[2] + w2 * sc[2];
      if (z < -1 || z > 1) continue;
      const idx = y * W + x;
      if (useZ) { if (z >= zb[idx]) continue; zb[idx] = z; }
      buf[idx * 4] = r; buf[idx * 4 + 1] = g; buf[idx * 4 + 2] = b;
    }
  }
  ctxM.putImageData(img, 0, 0);
  if ($('wire').checked) {
    ctxM.strokeStyle = 'rgba(255,255,255,0.35)'; ctxM.lineWidth = 1; ctxM.beginPath();
    for (const [a, b] of mesh.edges) { const p = S[a], q = S[b]; if (!p || !q) continue; ctxM.moveTo(p[0], p[1]); ctxM.lineTo(q[0], q[1]); }
    ctxM.stroke();
  }
  // ось P1P2 пунктиром
  const [p1, p2] = axisPts(), d = V3.sub(p2, p1), a = V3.sub(p1, V3.mul(d, 0.6)), b = V3.add(p2, V3.mul(d, 0.6));
  const pa = project(PV, a, W, H), pb = project(PV, b, W, H);
  if (pa && pb) {
    ctxM.strokeStyle = '#ff4d4d'; ctxM.lineWidth = 2; ctxM.setLineDash([8, 6]);
    ctxM.beginPath(); ctxM.moveTo(pa[0], pa[1]); ctxM.lineTo(pb[0], pb[1]); ctxM.stroke(); ctxM.setLineDash([]);
  }
  ctxM.lineWidth = 1.5; ctxM.font = '12px monospace';
  [[[0, 0, 0], [80, 0, 0], '#f55', 'X'], [[0, 0, 0], [0, 80, 0], '#5f5', 'Y'], [[0, 0, 0], [0, 0, 80], '#58f', 'Z']].forEach(([s, e, col, t]) => {
    const ps = project(PV, s, W, H), pe = project(PV, e, W, H); if (!ps || !pe) return;
    ctxM.strokeStyle = col; ctxM.fillStyle = col; ctxM.beginPath(); ctxM.moveTo(ps[0], ps[1]); ctxM.lineTo(pe[0], pe[1]); ctxM.stroke(); ctxM.fillText(t, pe[0] + 3, pe[1] - 3);
  });
  return drawn;
}

// ---------- ортографические виды ----------
function niceStep(range) { const raw = range / 8, p = Math.pow(10, Math.floor(Math.log10(raw))), f = raw / p; return (f < 1.5 ? 1 : f < 3.5 ? 2 : f < 7.5 ? 5 : 10) * p; }
function renderOrtho(id, i1, i2, n1, n2, W3) {
  const c = $(id); resizeCanvas(c);
  const ctx = c.getContext('2d'), W = c.width, H = c.height;
  ctx.fillStyle = '#101318'; ctx.fillRect(0, 0, W, H);
  let a0 = 0, a1 = 0, b0 = 0, b1 = 0;
  for (const w of W3) { a0 = Math.min(a0, w[i1]); a1 = Math.max(a1, w[i1]); b0 = Math.min(b0, w[i2]); b1 = Math.max(b1, w[i2]); }
  const pad = 34, sc = Math.min((W - 2 * pad) / ((a1 - a0) || 1), (H - 2 * pad) / ((b1 - b0) || 1));
  const ox = pad + ((W - 2 * pad) - (a1 - a0) * sc) / 2 - a0 * sc, oy = H - pad - ((H - 2 * pad) - (b1 - b0) * sc) / 2 + b0 * sc;
  const X = v => ox + v * sc, Y = v => oy - v * sc;
  const step = niceStep(Math.max(a1 - a0, b1 - b0));
  ctx.font = '10px monospace'; ctx.lineWidth = 1;
  for (let v = Math.ceil(a0 / step) * step; v <= a1 + 1e-9; v += step) { ctx.strokeStyle = '#222a35'; ctx.beginPath(); ctx.moveTo(X(v), Y(b0)); ctx.lineTo(X(v), Y(b1)); ctx.stroke(); ctx.fillStyle = '#778'; ctx.fillText(+v.toFixed(2), X(v) - 8, Y(0) + 12); }
  for (let v = Math.ceil(b0 / step) * step; v <= b1 + 1e-9; v += step) { ctx.strokeStyle = '#222a35'; ctx.beginPath(); ctx.moveTo(X(a0), Y(v)); ctx.lineTo(X(a1), Y(v)); ctx.stroke(); ctx.fillStyle = '#778'; ctx.fillText(+v.toFixed(2), X(0) + 4, Y(v) - 2); }
  ctx.strokeStyle = '#f55'; ctx.beginPath(); ctx.moveTo(X(a0 - step / 2), Y(0)); ctx.lineTo(X(a1 + step / 2), Y(0)); ctx.stroke();
  ctx.fillStyle = '#f55'; ctx.font = '12px monospace'; ctx.fillText(n1, X(a1 + step / 2) - 10, Y(0) - 6);
  ctx.strokeStyle = '#5f5'; ctx.beginPath(); ctx.moveTo(X(0), Y(b0 - step / 2)); ctx.lineTo(X(0), Y(b1 + step / 2)); ctx.stroke();
  ctx.fillStyle = '#5f5'; ctx.fillText(n2, X(0) + 6, Y(b1 + step / 2) + 10);
  ctx.fillStyle = '#889'; ctx.font = '10px monospace'; ctx.fillText('шаг сетки = ' + step, 6, H - 6);
  ctx.strokeStyle = '#9ad'; ctx.lineWidth = 1; ctx.beginPath();
  for (const [a, b] of mesh.edges) { const p = W3[a], q = W3[b]; ctx.moveTo(X(p[i1]), Y(p[i2])); ctx.lineTo(X(q[i1]), Y(q[i2])); }
  ctx.stroke();
  const [p1, p2] = axisPts(), d = V3.sub(p2, p1), s = V3.sub(p1, V3.mul(d, 0.6)), e = V3.add(p2, V3.mul(d, 0.6));
  ctx.strokeStyle = '#ff4d4d'; ctx.lineWidth = 1.5; ctx.setLineDash([6, 5]);
  ctx.beginPath(); ctx.moveTo(X(s[i1]), Y(s[i2])); ctx.lineTo(X(e[i1]), Y(e[i2])); ctx.stroke(); ctx.setLineDash([]);
}

// ---------- некоммутативность ----------
function nonCommut() {
  const T = M4.translate(num('tx'), num('ty'), num('tz')), R = M4.rotZ(rad(num('ang')));
  const A = M4.mul(T, R), B = M4.mul(R, T);
  let mx = 0; for (let i = 0; i < 16; i++) mx = Math.max(mx, Math.abs(A[i] - B[i]));
  const f = m => [0, 1, 2, 3].map(r => [0, 1, 2, 3].map(c => m[r * 4 + c].toFixed(2).padStart(8)).join(' ')).join('\n');
  $('ncout').textContent = `A = T·Rz:\n${f(A)}\nB = Rz·T:\n${f(B)}\nmax|A−B| = ${mx.toFixed(3)}  ${mx > 1e-9 ? '→ A ≠ B' : '→ A = B'}`;
}

// ---------- интерфейс ----------
$('gen').onclick = generateNow;
$('rnd').onclick = () => { $('seed').value = Math.floor(Math.random() * 1e6); generateNow(); };
$('bT').onclick = () => applyOp(M4.translate(num('tx'), num('ty'), num('tz')));
$('bS').onclick = () => applyOp(M4.scale(num('sx'), num('sy'), num('sz')));
$('rX').onclick = () => applyOp(M4.rotX(rad(num('ang'))));
$('rY').onclick = () => applyOp(M4.rotY(rad(num('ang'))));
$('rZ').onclick = () => applyOp(M4.rotZ(rad(num('ang'))));
$('bA').onclick = () => { const [p1, p2] = axisPts(); if (V3.len(V3.sub(p2, p1)) < 1e-9) return; applyOp(M4.rotAxis(p1, p2, rad(num('th')))); };
$('reset').onclick = () => { M = M4.ident(); $('anim').checked = false; $('ncout').textContent = ''; };
$('nc').onclick = nonCommut;

let drag = false, lx = 0, ly = 0;
cMain.onmousedown = e => { if (e.button === 0) { drag = true; lx = e.clientX; ly = e.clientY; } };
window.onmouseup = () => { drag = false; };
window.onmousemove = e => {
  if (!drag) return;
  cam.yaw -= (e.clientX - lx) * 0.01;
  cam.pitch = Math.max(rad(-89), Math.min(rad(89), cam.pitch + (e.clientY - ly) * 0.01));
  lx = e.clientX; ly = e.clientY;
};
cMain.addEventListener('wheel', e => { e.preventDefault(); cam.dist = Math.max(30, Math.min(3000, cam.dist * (e.deltaY > 0 ? 1.1 : 0.9))); }, { passive: false });

let last = performance.now();
function frame(t) {
  if ($('anim').checked) {
    const [p1, p2] = axisPts();
    if (V3.len(V3.sub(p2, p1)) > 1e-9) applyOp(M4.rotAxis(p1, p2, rad(num('spd') || 1)));
  }
  const W3 = worldVerts();
  const drawn = renderMain(W3);
  renderOrtho('cFront', 0, 1, 'X', 'Y', W3);
  renderOrtho('cTop', 0, 2, 'X', 'Z', W3);
  renderOrtho('cSide', 1, 2, 'Y', 'Z', W3);
  updateInfo(W3);
  $('fps').textContent = `FPS: ${(1000 / (t - last)).toFixed(0)}  | граней нарисовано: ${drawn}/${mesh.triangles.length}`;
  last = t;
  requestAnimationFrame(frame);
}
generateNow();
requestAnimationFrame(frame);
