// Bode yapı taşları: her blok normalize formda (DC kazancı 1) hesaplanır.
// Faz her blok için ayrı ve sürekli hesaplanır, sonra toplanır (sarma/atlama yok).
const LOG = Math.log10, D = 180 / Math.PI;

export function logspace(a, b, n) { const w = new Float64Array(n); for (let i = 0; i < n; i++) w[i] = 10 ** (a + ((b - a) * i) / (n - 1)); return w; }
export function linspace(a, b, n) { const w = new Float64Array(n); for (let i = 0; i < n; i++) w[i] = a + ((b - a) * i) / (n - 1); return w; }

// asimptotik faz rampası: 0.1·ωk'da başlar, 10·ωk'da biter (dekad başına full/2)
const ramp = (x, full) => (x <= 0.1 ? 0 : x >= 10 ? full : (full / 2) * (LOG(x) + 1));

/* Blok türleri
   {t:'K', K}                      sabit kazanç (işaretli)
   {t:'s', n}                      sⁿ (n<0 → orijinde kutup)
   {t:'real', zero, r}             (1 − s/r)^{±1}, r: kök konumu (r<0 LHP, r>0 RHP)
   {t:'cplx', zero, wn, z}         [(s/ωn)² + 2ζ(s/ωn) + 1]^{±1}, ζ<0 → RHP çift
   {t:'delay', T}                  e^{−sT}                                         */
export function evalF(f, w) {
  const n = w.length;
  const m = new Float64Array(n), p = new Float64Array(n), am = new Float64Array(n), ap = new Float64Array(n);
  if (f.t === 'K') {
    const v = 20 * LOG(Math.abs(f.K)), ph = f.K < 0 ? 180 : 0;
    m.fill(v); am.fill(v); p.fill(ph); ap.fill(ph);
  } else if (f.t === 's') {
    for (let i = 0; i < n; i++) { m[i] = am[i] = 20 * f.n * LOG(w[i]); p[i] = ap[i] = 90 * f.n; }
  } else if (f.t === 'real') {
    const a = Math.abs(f.r), ms = f.zero ? 1 : -1, ps = ms * (f.r < 0 ? 1 : -1);
    for (let i = 0; i < n; i++) {
      const x = w[i] / a;
      m[i] = ms * 10 * LOG(1 + x * x); p[i] = ps * Math.atan(x) * D;
      am[i] = x > 1 ? ms * 20 * LOG(x) : 0; ap[i] = ps * ramp(x, 90);
    }
  } else if (f.t === 'cplx') {
    const ms = f.zero ? 1 : -1, zs = f.z;
    for (let i = 0; i < n; i++) {
      const u = w[i] / f.wn, re = 1 - u * u, im = 2 * zs * u;
      m[i] = ms * 10 * LOG(re * re + im * im); p[i] = ms * Math.atan2(im, re) * D;
      am[i] = u > 1 ? ms * 40 * LOG(u) : 0; ap[i] = ms * (zs > 0 ? 1 : -1) * ramp(u, 180);
    }
  } else if (f.t === 'delay') {
    for (let i = 0; i < n; i++) { p[i] = ap[i] = -w[i] * f.T * D; }
  }
  return { m, p, am, ap };
}
export function sumF(list, w) {
  const n = w.length, out = { m: new Float64Array(n), p: new Float64Array(n), am: new Float64Array(n), ap: new Float64Array(n) };
  const parts = list.map(f => evalF(f, w));
  for (const r of parts) for (let i = 0; i < n; i++) { out.m[i] += r.m[i]; out.p[i] += r.p[i]; out.am[i] += r.am[i]; out.ap[i] += r.ap[i]; }
  return { ...out, parts };
}
export const at = (list, w) => { const r = sumF(list, new Float64Array([w])); return { m: r.m[0], p: r.p[0], am: r.am[0], ap: r.ap[0], parts: r.parts.map(q => ({ m: q.m[0], p: q.p[0], am: q.am[0], ap: q.ap[0] })) }; };

// Ham (çarpanlara ayrılmış) formu normalize forma çevir: sabit çarpanları K'da topla
//   (s − r) = (−r)(1 − s/r)        s² + 2ζωn s + ωn² = ωn²[(s/ωn)² + 2ζ(s/ωn) + 1]
export function normalize(sys) {
  let KB = sys.K;
  for (const f of sys.blocks) {
    if (f.t === 'real') KB *= f.zero ? -f.r : 1 / -f.r;
    if (f.t === 'cplx') KB *= f.zero ? f.wn * f.wn : 1 / (f.wn * f.wn);
  }
  const list = [{ t: 'K', K: KB }];
  if (sys.n) list.push({ t: 's', n: sys.n });
  list.push(...sys.blocks);
  if (sys.T > 0) list.push({ t: 'delay', T: sys.T });
  return { KB, list };
}
// ω bölgesinde ilk −180° geçişi (doğrusal arama + ikiye bölme)
export function crossFreq(list, target, w) {
  const r = sumF(list, w);
  for (let i = 1; i < w.length; i++) {
    if ((r.p[i - 1] - target) * (r.p[i] - target) <= 0) {
      let a = w[i - 1], b = w[i];
      for (let k = 0; k < 50; k++) { const c = Math.sqrt(a * b); if ((at(list, a).p - target) * (at(list, c).p - target) <= 0) b = c; else a = c; }
      return Math.sqrt(a * b);
    }
  }
  return null;
}
