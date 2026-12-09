(function (g) {
  'use strict';
  const CG = g.CG = g.CG || {};
  const EPS = CG.EPS;
  // Сазерленд–Ходжман: отсечение многоугольника выпуклым окном (P = CG.prepareConvex(...))
  CG.sutherlandHodgman = function (subject, P) {
    let out = subject.map(p => [p[0], p[1]]);
    for (const e of P.edges) {
      const inp = out; out = [];
      if (!inp.length) break;
      const dist = p => e.nx * (p[0] - e.px) + e.ny * (p[1] - e.py);
      let S = inp[inp.length - 1], dS = dist(S);
      for (const E of inp) {
        const dE = dist(E), inE = dE >= -EPS, inS = dS >= -EPS;
        if (inE) {
          if (!inS) { const t = dS / (dS - dE); out.push([S[0] + t * (E[0] - S[0]), S[1] + t * (E[1] - S[1])]); }
          out.push(E);
        } else if (inS) {
          const t = dS / (dS - dE); out.push([S[0] + t * (E[0] - S[0]), S[1] + t * (E[1] - S[1])]);
        }
        S = E; dS = dE;
      }
    }
    out = CG.cleanRing(out);
    return out.length >= 3 ? out : [];
  };
})(typeof window !== 'undefined' ? window : globalThis);
