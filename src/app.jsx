import * as B from './bode.js';
const { useState, useMemo, useRef, useEffect, useLayoutEffect, useContext, createContext } = React;
const LOG = Math.log10;
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));

// ---------- renkler (açık tema) ----------
const C = {
  real: '#2563eb', asym: '#dc2626', corr: '#ea580c', ghost: '#94a3b8',
  bg: '#ffffff', grid: '#e6ebf2', grid2: '#f3f6fa', axis: '#94a3b8', txt: '#64748b', title: '#0f172a', frame: '#cbd5e1',
  zero: '#16a34a', pole: '#ea580c',
  comp: ['#7c3aed', '#16a34a', '#ea580c', '#0891b2', '#db2777', '#65a30d', '#d97706', '#0f766e'],
  fam: ['#4338ca', '#7c3aed', '#a21caf', '#e11d48', '#ea580c', '#d97706']
};
const SANS = 'Inter, system-ui, sans-serif', MONO = '"JetBrains Mono", ui-monospace, monospace';
const W = B.logspace(-2, 3, 720);

// ---------- biçimlendirme ----------
const SUP = { 0: '⁰', 1: '¹', 2: '²', 3: '³', 4: '⁴', 5: '⁵', 6: '⁶', 7: '⁷', 8: '⁸', 9: '⁹', '-': '⁻' };
const sup = s => String(s).split('').map(c => SUP[c] || c).join('');
function fmt(x, p = 3) {
  if (x == null || Number.isNaN(x)) return '—';
  if (!isFinite(x)) return x > 0 ? '∞' : '−∞';
  const a = Math.abs(x);
  if (a < 1e-9) return '0';
  const s = a >= 1e5 || a < 1e-3 ? (+(x / 10 ** Math.floor(LOG(a))).toFixed(2)) + '·10' + sup(Math.floor(LOG(a))) : String(+x.toPrecision(p));
  return s.replace('-', '−');
}
// LaTeX sayısı
function tx(x, p = 3) {
  const a = Math.abs(x);
  if (a < 1e-9) return '0';
  if (a >= 1e5 || a < 1e-3) { const e = Math.floor(LOG(a)); return `${+(x / 10 ** e).toFixed(2)}\\cdot 10^{${e}}`; }
  return String(+x.toPrecision(p));
}
const sgn = x => (x >= 0 ? '+' : '−');
const fdb = x => `${sgn(x)}${fmt(Math.abs(x), 3)} dB`;
const fdeg = x => `${sgn(x)}${fmt(Math.abs(x), 4)}°`;
function niceStep(raw) { const p = 10 ** Math.floor(LOG(raw)), m = raw / p; return (m < 1.5 ? 1 : m < 3.5 ? 2 : m < 7.5 ? 5 : 10) * p; }
const tickTxt = (v, st) => { const d = Math.max(0, -Math.floor(LOG(st) + 1e-9)); return (+v.toFixed(d)).toString().replace('-', '−'); };
const r2t = r => Math.sign(r) * (LOG(Math.abs(r)) + 1) / 3;
const t2r = t => (t >= 0 ? 1 : -1) * 10 ** (-1 + 3 * Math.max(Math.abs(t), 1e-6));

// ---------- tipografi: ωn → ω alt n, K_B → K alt B, e^(..) → üs ----------
const RX = /ω([nr])(?![a-zçğıöşü])|K_B|e\^\(([^)]+)\)/g;
function Rx({ t }) {
  if (typeof t !== 'string') return t ?? null;
  const s = t.replace(/(^|[\s(→])-(?=\d)/g, '$1−'), out = [];
  let last = 0, k = 0;
  for (const m of s.matchAll(RX)) {
    if (m.index > last) out.push(s.slice(last, m.index));
    out.push(m[1] ? <span key={k++} className="nb">ω<sub>{m[1]}</sub></span> : m[2] ? <span key={k++} className="nb">e<sup>{m[2]}</sup></span> : <span key={k++} className="nb">K<sub>B</sub></span>);
    last = m.index + m[0].length;
  }
  out.push(s.slice(last));
  return <>{out}</>;
}
// tuvalde alt indisli metin; halo: eğrinin üstünde okunurluk için beyaz kontur
function ctext(g, str, x, y, { align = 'left', wt = 400, px = 11, fam = MONO, halo = false } = {}) {
  const seg = []; let last = 0;
  for (const m of str.matchAll(/ω([nr])(?![a-z])/g)) { seg.push([str.slice(last, m.index) + 'ω', 0], [m[1], 1]); last = m.index + 2; }
  seg.push([str.slice(last), 0]);
  const font = sub => `${wt} ${sub ? px * 0.78 : px}px ${fam}`;
  const ws = seg.map(([t, sub]) => { g.font = font(sub); return g.measureText(t).width; });
  const tw = ws.reduce((a, b) => a + b, 0);
  let cx = align === 'right' ? x - tw : align === 'center' ? x - tw / 2 : x;
  g.textAlign = 'left';
  if (halo) { let hx = cx; g.save(); g.strokeStyle = 'rgba(255,255,255,0.95)'; g.lineWidth = 5; g.lineJoin = 'round'; seg.forEach(([t, sub], i) => { g.font = font(sub); g.strokeText(t, hx, y + (sub ? 3 : 0)); hx += ws[i]; }); g.restore(); }
  seg.forEach(([t, sub], i) => { g.font = font(sub); g.fillText(t, cx, y + (sub ? 3 : 0)); cx += ws[i]; });
  return tw;
}
function ctextW(g, str, wt, px) { g.font = `${wt} ${px}px ${MONO}`; return g.measureText(str).width; }

// ---------- LaTeX (KaTeX) ----------
function TeX({ t, d }) {
  const html = useMemo(() => {
    try { return window.katex ? window.katex.renderToString(t, { displayMode: !!d, throwOnError: false }) : null; } catch (e) { return null; }
  }, [t, d]);
  return html ? <span className={d ? 'tex d' : 'tex'} dangerouslySetInnerHTML={{ __html: html }} /> : <code className="tex">{t}</code>;
}
// LaTeX parçaları
const tReal = (r, norm) => (norm ? `1 ${r < 0 ? '+' : '-'} \\dfrac{s}{${tx(Math.abs(r))}}` : `s ${r < 0 ? '+' : '-'} ${tx(Math.abs(r))}`);
const tCplx = (wn, z, norm) => (norm
  ? `\\left(\\dfrac{s}{${tx(wn)}}\\right)^{2} ${z >= 0 ? '+' : '-'} ${tx(Math.abs(2 * z))}\\,\\dfrac{s}{${tx(wn)}} + 1`
  : `s^{2} ${z >= 0 ? '+' : '-'} ${tx(Math.abs(2 * z * wn))}\\,s + ${tx(wn * wn)}`);
const paren = (s, sq) => (sq ? `\\left[${s}\\right]` : `\\left(${s}\\right)`);

// K'nın ±180° seçimi: toplam faz eğrisini 0'a en yakın tutan işareti seç
function resolveK(list, w) {
  const i = list.findIndex(f => f.t === 'K');
  if (i < 0 || list[i].K >= 0 || list[i].ph != null) return list;
  const rest = B.sumF(list.filter((_, j) => j !== i), w).p;
  let s1 = 0, s2 = 0;
  for (let k = 0; k < rest.length; k += 8) { s1 += Math.abs(rest[k] + 180); s2 += Math.abs(rest[k] - 180); }
  const L = list.slice(); L[i] = { ...L[i], ph: s1 <= s2 ? 180 : -180 };
  return L;
}
function evalList(list, w) {
  const r = B.sumF(list, w);
  list.forEach((f, j) => {
    if (f.t === 'K' && f.ph != null && f.K < 0) {
      const d = f.ph - 180;
      if (d) for (let i = 0; i < w.length; i++) { r.p[i] += d; r.ap[i] += d; r.parts[j].p[i] += d; r.parts[j].ap[i] += d; }
    }
  });
  return r;
}
const atW = (list, w) => { const r = evalList(list, new Float64Array([w])); return { m: r.m[0], p: r.p[0], am: r.am[0], ap: r.ap[0], parts: r.parts.map(q => ({ m: q.m[0], p: q.p[0], am: q.am[0], ap: q.ap[0] })) }; };

// ---------- paylaşılan durum ----------
const Ctx = createContext(null);
function usePersist(key, init) {
  const { store } = useContext(Ctx);
  const [v, setV] = useState(() => (key in store.current ? store.current[key] : init));
  useEffect(() => { store.current[key] = v; }, [key, v]);
  return [v, setV];
}

// =====================================================================
//  Grafik (tuval)
// =====================================================================
function Chart({ series, xr, xlog = true, kind, hw, onHover, markers = [], vlines = [], fixedY, clampY, label, cls }) {
  const wrap = useRef(null), cv = useRef(null);
  const [sz, setSz] = useState({ w: 600, h: 220 });
  useLayoutEffect(() => {
    const el = wrap.current;
    const ro = new ResizeObserver(() => { const r = el.getBoundingClientRect(); if (r.width > 0) setSz({ w: r.width, h: r.height }); });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const Lp = 52, Rp = 14, Tp = 26, Bp = 26;
  const xl0 = xlog ? LOG(xr[0]) : xr[0], xl1 = xlog ? LOG(xr[1]) : xr[1];
  const X = x => Lp + (((xlog ? LOG(x) : x) - xl0) / (xl1 - xl0)) * (sz.w - Lp - Rp);
  const toX = px => { const v = xl0 + ((px - Lp) / (sz.w - Lp - Rp)) * (xl1 - xl0); return xlog ? 10 ** v : v; };

  let lo = Infinity, hi = -Infinity;
  for (const s of series) {
    if (s.noRange) continue;
    for (let i = 0; i < s.x.length; i++) { const x = s.x[i], y = s.y[i]; if (x < xr[0] || x > xr[1] || !isFinite(y)) continue; if (y < lo) lo = y; if (y > hi) hi = y; }
  }
  let st;
  if (fixedY) { [lo, hi] = fixedY; st = fixedY[2]; }
  else {
    if (!isFinite(lo)) { lo = -1; hi = 1; }
    if (clampY) { lo = Math.max(lo, clampY[0]); hi = Math.min(hi, clampY[1]); }
    if (kind === 'dmag' || kind === 'dph') { lo = Math.min(lo, 0); hi = Math.max(hi, 0); }
    const minSpan = { mag: 40, ph: 90, dmag: 4, dph: 12 }[kind];
    if (hi - lo < minSpan) { const c = (hi + lo) / 2; lo = c - minSpan / 2; hi = c + minSpan / 2; }
    const span = hi - lo;
    if (kind === 'ph') st = span <= 200 ? 45 : span <= 450 ? 90 : Math.ceil(niceStep(span / 6) / 90) * 90;
    else if (kind === 'mag') st = span <= 140 ? 20 : niceStep(span / 7);
    else st = niceStep(span / 5);
    lo = Math.floor(lo / st - 1e-9) * st; hi = Math.ceil(hi / st + 1e-9) * st;
  }
  const Y = y => Tp + (1 - (y - lo) / (hi - lo)) * (sz.h - Tp - Bp);

  useEffect(() => {
    const c = cv.current, dpr = window.devicePixelRatio || 1, Wd = sz.w, H = sz.h;
    if (c.width !== Math.round(Wd * dpr) || c.height !== Math.round(H * dpr)) { c.width = Math.round(Wd * dpr); c.height = Math.round(H * dpr); }
    const g = c.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.fillStyle = C.bg; g.fillRect(0, 0, Wd, H);
    const pw = Wd - Lp - Rp, ph = H - Tp - Bp;
    g.font = `11px ${MONO}`; g.lineWidth = 1;
    if (xlog) {
      g.strokeStyle = C.grid2; g.beginPath();
      for (let e = Math.floor(xl0); e < xl1; e++) for (let k = 2; k < 10; k++) { const x = k * 10 ** e; if (x <= xr[0] || x >= xr[1]) continue; const p = Math.round(X(x)) + 0.5; g.moveTo(p, Tp); g.lineTo(p, Tp + ph); }
      g.stroke();
      g.strokeStyle = C.grid; g.fillStyle = C.txt; g.beginPath();
      for (let e = Math.ceil(xl0); e <= xl1; e++) {
        const x = 10 ** e, p = Math.round(X(x)) + 0.5; g.moveTo(p, Tp); g.lineTo(p, Tp + ph);
        g.textAlign = p > Wd - Rp - 16 ? 'right' : 'center'; g.fillText(String(x), g.textAlign === 'right' ? Wd - 3 : p, H - 8);
      }
      g.stroke();
    } else {
      const sx = niceStep((xr[1] - xr[0]) / 8);
      g.strokeStyle = C.grid; g.fillStyle = C.txt; g.textAlign = 'center'; g.beginPath();
      for (let x = Math.ceil(xr[0] / sx) * sx; x <= xr[1] + 1e-9; x += sx) { const p = Math.round(X(x)) + 0.5; g.moveTo(p, Tp); g.lineTo(p, Tp + ph); g.fillText(tickTxt(x, sx), p, H - 8); }
      g.stroke();
    }
    g.textAlign = 'right'; g.strokeStyle = C.grid; g.beginPath();
    for (let y = lo; y <= hi + 1e-9; y += st) { const p = Math.round(Y(y)) + 0.5; g.moveTo(Lp, p); g.lineTo(Lp + pw, p); g.fillText(tickTxt(y, st), Lp - 7, p + 4); }
    g.stroke();
    g.strokeStyle = C.frame; g.strokeRect(Lp + 0.5, Tp + 0.5, pw - 1, ph - 1);
    if (lo < 0 && hi > 0) { g.strokeStyle = C.axis; g.beginPath(); g.moveTo(Lp, Y(0)); g.lineTo(Lp + pw, Y(0)); g.stroke(); }
    g.fillStyle = C.title; ctext(g, label, Lp, 16, { wt: 600, px: 13, fam: SANS });
    g.font = `600 13px ${SANS}`;
    if (Lp + g.measureText(label).width + 80 < Wd - Rp) { g.fillStyle = C.txt; ctext(g, 'ω (rad/s)', Wd - Rp, 16, { align: 'right' }); }
    // işaret etiketlerinin yeri (kılavuz etiketleri bunlarla çakışırsa yazılmaz)
    const mb = [];
    for (const m of markers) if (m.label && m.x >= xr[0] && m.x <= xr[1] && isFinite(m.y)) {
      const px = X(m.x), tw = ctextW(g, m.label, 600, 11.5), right = px + 12 + tw < Lp + pw;
      mb.push([right ? px + 5 : px - 13 - tw, clamp(Y(m.y) + (m.dy ?? -9), Tp + 14, Tp + ph - 6), tw + 8]);
    }
    g.save(); g.beginPath(); g.rect(Lp, Tp, pw, ph); g.clip();
    for (const v of vlines) {
      if (v.x < xr[0] || v.x > xr[1]) continue;
      const p = Math.round(X(v.x)) + 0.5; g.setLineDash([3, 4]); g.strokeStyle = v.color || '#94a3b8'; g.beginPath(); g.moveTo(p, Tp); g.lineTo(p, Tp + ph); g.stroke(); g.setLineDash([]);
      const vw = v.label ? ctextW(g, v.label, 400, 11) : 0, left = p - 8 - vw > Lp, vx = left ? p - 5 - vw : p + 5;
      if (v.label && !mb.some(([x, y, w]) => y < Tp + 28 && vx < x + w && vx + vw > x)) { g.fillStyle = v.color || C.txt; ctext(g, v.label, left ? p - 5 : p + 5, Tp + 14, { align: left ? 'right' : 'left', halo: true }); }
    }
    const span = hi - lo;
    for (const s of series) {
      g.setLineDash(s.dash || []); g.strokeStyle = s.color; g.lineWidth = s.w || 2; g.globalAlpha = s.alpha ?? 1; g.lineJoin = 'round'; g.beginPath();
      let pen = false;
      for (let i = 0; i < s.x.length; i++) {
        const x = s.x[i], y = s.y[i];
        if (!isFinite(y) || x < xr[0] * 0.98 || x > xr[1] * 1.02) { pen = false; continue; }
        const px = X(x), py = Y(clamp(y, lo - span, hi + span));
        if (pen) g.lineTo(px, py); else { g.moveTo(px, py); pen = true; }
      }
      g.stroke(); g.globalAlpha = 1;
    }
    g.setLineDash([]);
    if (hw != null && hw >= xr[0] && hw <= xr[1]) {
      const px = Math.round(X(hw)) + 0.5;
      g.strokeStyle = 'rgba(15,23,42,0.35)'; g.lineWidth = 1; g.beginPath(); g.moveTo(px, Tp); g.lineTo(px, Tp + ph); g.stroke();
      for (const s of series) {
        if (!s.dot) continue;
        let k = 0; const n = s.x.length; while (k < n - 1 && s.x[k + 1] < hw) k++;
        const t = k < n - 1 ? (hw - s.x[k]) / (s.x[k + 1] - s.x[k]) : 0, y = s.y[k] + t * ((s.y[k + 1] ?? s.y[k]) - s.y[k]);
        if (!isFinite(y)) continue;
        g.fillStyle = s.color; g.beginPath(); g.arc(px, Y(y), 3.5, 0, 7); g.fill();
      }
    }
    g.restore();
    for (const m of markers) {
      if (m.x < xr[0] || m.x > xr[1] || !(m.y >= lo - 1e-9 && m.y <= hi + 1e-9)) continue;
      const px = X(m.x), py = Y(m.y);
      g.fillStyle = '#fff'; g.strokeStyle = m.color || C.title; g.lineWidth = 2; g.beginPath(); g.arc(px, py, m.r || 4, 0, 7); g.fill(); g.stroke();
      if (m.label) {
        const right = px + 12 + ctextW(g, m.label, 600, 11.5) < Lp + pw;
        g.fillStyle = m.color || C.title;
        ctext(g, m.label, right ? px + 9 : px - 9, clamp(py + (m.dy ?? -9), Tp + 14, Tp + ph - 6), { align: right ? 'left' : 'right', wt: 600, px: 11.5, halo: true });
      }
    }
  });
  const mv = e => { const r = cv.current.getBoundingClientRect(), px = e.clientX - r.left; if (px >= Lp && px <= sz.w - Rp) onHover && onHover(toX(px)); };
  return (
    <div className={'fig ' + (cls || '')} ref={wrap}>
      <canvas ref={cv} onPointerMove={mv} onPointerDown={mv} onPointerLeave={() => onHover && onHover(null)} aria-label={label} />
    </div>
  );
}

// ---------- küçük s-düzlemi ----------
function MiniPlane({ items, caption, norm }) {
  const S = 132, c = S / 2, R = 0.42 * S / 1.5;
  const mx = v => (norm ? c + v * R : c + r2t(v || 1e-9) * (S / 2 - 10));
  const my = v => (norm ? c - v * R : c);
  return (
    <figure className="mini">
      <svg viewBox={`0 0 ${S} ${S}`} width={S} height={S} role="img" aria-label="s-düzlemi">
        <rect x="0" y="0" width={c} height={S} fill="#f0fdf4" />
        <rect x={c} y="0" width={c} height={S} fill="#fef2f2" />
        <line x1="0" y1={c} x2={S} y2={c} stroke="#94a3b8" />
        <line x1={c} y1="0" x2={c} y2={S} stroke="#94a3b8" />
        {norm && <circle cx={c} cy={c} r={R} fill="none" stroke="#cbd5e1" strokeDasharray="3 3" />}
        <text x="6" y="14" fill="#15803d" fontSize="10" fontWeight="600">LHP</text>
        <text x={S - 30} y="14" fill="#b91c1c" fontSize="10" fontWeight="600">RHP</text>
        {items.map((it, i) => {
          const x = mx(it.re), y = norm ? my(it.im) : c;
          return it.kind === 'zero'
            ? <circle key={i} cx={x} cy={y} r="5.5" fill="#fff" stroke={C.zero} strokeWidth="2.4" />
            : <g key={i} stroke={C.pole} strokeWidth="2.6"><line x1={x - 5} y1={y - 5} x2={x + 5} y2={y + 5} /><line x1={x + 5} y1={y - 5} x2={x - 5} y2={y + 5} /></g>;
        })}
      </svg>
      <figcaption><Rx t={caption} /></figcaption>
    </figure>
  );
}

// ---------- kontroller ----------
function Seg({ value, onChange, opts }) {
  return <div className="seg" role="radiogroup">{opts.map(([v, l]) => <button key={String(v)} role="radio" aria-checked={value === v} className={value === v ? 'on' : ''} onClick={() => onChange(v)}>{l}</button>)}</div>;
}
function Slider({ label, value, onChange, min, max, step, log, show, hint }) {
  const toS = v => (log ? (LOG(v) - LOG(min)) / (LOG(max) - LOG(min)) * 1000 : v);
  const fromS = s => (log ? 10 ** (LOG(min) + (s / 1000) * (LOG(max) - LOG(min))) : +s);
  const fr = v => clamp(log ? toS(v) / 1000 : (v - min) / (max - min), 0, 1), zero = !log && min < 0 ? fr(0) : 0, cur = fr(value);
  return (
    <label className="sl">
      <span className="slh"><span><Rx t={label} /></span><b>{show ?? fmt(value)}</b></span>
      <input type="range" className={zero ? 'bi' : ''} style={{ '--a': Math.min(zero, cur), '--b': Math.max(zero, cur) }} min={log ? 0 : min} max={log ? 1000 : max} step={log ? 1 : step} value={toS(value)} onChange={e => onChange(fromS(e.target.value))} />
      {hint && <span className="slhint"><Rx t={hint} /></span>}
    </label>
  );
}
function RootSlider({ value, onChange, label }) {
  return (
    <label className="sl">
      <span className="slh"><span>{label}</span><b>s = {fmt(value)}</b></span>
      <input type="range" className="root" min="-1000" max="1000" step="1" value={Math.round(r2t(value) * 1000)}
        onChange={e => { const t = +e.target.value; onChange(t2r(t === 0 ? 1e-3 : t / 1000)); }} />
      <span className="slticks">{[[0, '−100'], [1 / 3, '−1'], [0.5, '0'], [2 / 3, '+1'], [1, '+100']].map(([f, l]) => <span key={l} style={{ '--f': f }}>{l}</span>)}</span>
    </label>
  );
}
function Num({ value, onChange, w = 84, label }) {
  const [t, setT] = useState(String(+(+value).toPrecision(4)));
  const [f, setF] = useState(false);
  useEffect(() => { if (!f) setT(String(+(+value).toPrecision(4))); }, [value, f]);
  return <input className="num" style={{ width: w }} aria-label={label} inputMode="decimal" value={t} onFocus={() => setF(true)} onBlur={() => setF(false)}
    onChange={e => { setT(e.target.value); const x = parseFloat(e.target.value.replace(',', '.').replace('−', '-')); if (isFinite(x) && x !== 0) onChange(x); }} />;
}
const Stats = ({ items }) => <div className="stats">{items.filter(Boolean).map(([k, v], i) => <div key={i}><span><Rx t={k} /></span><b><Rx t={v} /></b></div>)}</div>;

// =====================================================================
//  Grafik düzeni
// =====================================================================
function Plots({ list, w = W, xr = [1e-2, 1e3], xlog = true, mk = {}, vl = [], family = [], comps = [], keyW, fixedMag, fixedPh, clampPh, ghostKey, note, extraRead }) {
  const { layers, setLayers } = useContext(Ctx);
  const [ghost, setGhost] = usePersist(ghostKey + ':ghost', null);
  const [hw, setHw] = useState(null);
  const tot = useMemo(() => evalList(list, w), [list, w]);
  const corr = useMemo(() => ({ m: tot.m.map((v, i) => v - tot.am[i]), p: tot.p.map((v, i) => v - tot.ap[i]) }), [tot]);
  const S = (y, o) => ({ x: w, y, ...o });
  const magS = [], phS = [];
  if (ghost && layers.ghost) { magS.push(S(ghost.m, { color: C.ghost, w: 2, dash: [6, 4], noRange: true })); phS.push(S(ghost.p, { color: C.ghost, w: 2, dash: [6, 4], noRange: true })); }
  for (const f of family) { magS.push(S(f.m, { color: f.color, w: 1.3, alpha: 0.8 })); phS.push(S(f.p, { color: f.color, w: 1.3, alpha: 0.8 })); }
  if (layers.comps) comps.forEach(cp => { magS.push(S(cp.am, { color: cp.color, w: 1.5, dash: [2, 3], noRange: true })); phS.push(S(cp.ap, { color: cp.color, w: 1.5, dash: [2, 3], noRange: true })); });
  if (layers.asym) { magS.push(S(tot.am, { color: C.asym, w: 2, dash: [8, 5], dot: true })); phS.push(S(tot.ap, { color: C.asym, w: 2, dash: [8, 5], dot: true })); }
  if (layers.real) { magS.push(S(tot.m, { color: C.real, w: 2.6, dot: true })); phS.push(S(tot.p, { color: C.real, w: 2.6, dot: true })); }
  const rw = hw ?? keyW ?? 1;
  const q = atW(list, rw);
  const LEG = [['real', 'Gerçek eğri', C.real, 'solid'], ['asym', 'Asimptot', C.asym, 'dash'], ['corr', 'Düzeltme', C.corr, 'solid'], ['ghost', 'Sabitlenmiş', C.ghost, 'dash'], ...(comps.length ? [['comps', 'Blok asimptotları', C.comp[0], 'dot']] : [])];
  return (
    <div className="plots">
      <div className="ptools">
        <div className="legend" role="group" aria-label="Katmanlar">
          {LEG.map(([k, l, c, st]) => (
            <button key={k} className={'lg' + (layers[k] ? '' : ' off')} aria-pressed={layers[k]} onClick={() => setLayers({ ...layers, [k]: !layers[k] })}>
              <i className={st} style={{ borderColor: c }} />{l}
            </button>
          ))}
        </div>
        <div className="pbtn">
          <button className="btn pin" onClick={() => setGhost({ m: Float64Array.from(tot.m), p: Float64Array.from(tot.p) })} title="Eğriyi gri olarak bırakır; sonra parametreyi değiştirip karşılaştırın"><svg viewBox="0 0 16 16" aria-hidden="true"><path d="M8 10.5V14.5M5 2h6M6 2v4L4 8.5v2h8v-2L10 6V2" /></svg>Eğriyi sabitle</button>
          {ghost && <button className="btn ghost" onClick={() => setGhost(null)}>Temizle</button>}
        </div>
      </div>
      <div className="chartcard">
        <Chart series={magS} xr={xr} xlog={xlog} kind="mag" label="Genlik  |G(jω)|  [dB]" hw={hw} onHover={setHw} markers={mk.mag} vlines={vl} fixedY={fixedMag} cls="big" />
        <Chart series={phS} xr={xr} xlog={xlog} kind="ph" label="Faz  ∠G(jω)  [°]" hw={hw} onHover={setHw} markers={mk.ph} vlines={vl} fixedY={fixedPh} clampY={clampPh} cls="big" />
      </div>
      <div className="readout" aria-live="polite">
        <div className="rw"><span className="rwv"><i>ω</i><b>{fmt(rw, 3)}</b><small>rad/s</small></span><small className={hw == null ? 'hint' : 'hint off'}>grafikte gezinin</small></div>
        <table>
          <thead><tr><th></th><th style={{ color: C.real }}>Gerçek</th><th style={{ color: C.asym }}>Asimptot</th><th style={{ color: C.corr }}>Fark</th></tr></thead>
          <tbody>
            <tr><th>Genlik</th><td>{fdb(q.m)}</td><td>{fdb(q.am)}</td><td className="d">{fdb(q.m - q.am)}</td></tr>
            <tr><th>Faz</th><td>{fdeg(q.p)}</td><td>{fdeg(q.ap)}</td><td className="d">{fdeg(q.p - q.ap)}</td></tr>
          </tbody>
        </table>
      </div>
      {extraRead && extraRead(rw, q)}
      {layers.corr && (
        <div className="corr chartcard">
          <Chart series={[S(corr.m, { color: C.corr, w: 2.3, dot: true })]} xr={xr} xlog={xlog} kind="dmag" label="Düzeltme (gerçek − asimptot)  [dB]" hw={hw} onHover={setHw} markers={mk.dmag} vlines={vl} />
          <Chart series={[S(corr.p, { color: C.corr, w: 2.3, dot: true })]} xr={xr} xlog={xlog} kind="dph" label="Düzeltme (gerçek − asimptot)  [°]" hw={hw} onHover={setHw} markers={mk.dph} vlines={vl} />
        </div>
      )}
      {note && <p className="pnote">{note}</p>}
    </div>
  );
}

function Slide({ title, eq, lead, controls, stats, notes, children, cls }) {
  return (
    <section className={'slide ' + (cls || '')}>
      <aside className="side">
        <div className="ctl">
          <h2>{title}</h2>
          {lead && <p className="lead"><Rx t={lead} /></p>}
          <div className="ctrls">{controls}</div>
        </div>
        <div className="info">
          {stats && <Stats items={stats} />}
          <div className="notes">
            <h3>Ne görüyorum?</h3>
            <ul>{notes.filter(Boolean).map((n, i) => <li key={i}><Rx t={n} /></li>)}</ul>
          </div>
        </div>
      </aside>
      <div className="main">
        <div className="eqcard">{eq}</div>
        {children}
      </div>
    </section>
  );
}
const Eq = ({ label, t }) => <div className={'eq' + (label.startsWith('Çizilen') ? ' on' : '')}><span className="eql">{label}</span><TeX t={t} d /></div>;

// =====================================================================
//  1. Sabit kazanç
// =====================================================================
function S1() {
  const [sg, setSg] = usePersist('s1sg', 1);
  const [k, setK] = usePersist('s1k', 5);
  const K = sg * k, db = 20 * LOG(k);
  const list = useMemo(() => [{ t: 'K', K }], [K]);
  return (
    <Slide title="Sabit kazanç"
      lead="Frekanstan bağımsız: eğriyi yalnızca yukarı-aşağı kaydırır."
      eq={<><Eq label="Blok" t={`G(s) = K = ${tx(K)}`} /><Eq label="Genlik" t={`20\\log_{10}|K| = ${tx(db, 4)}\\ \\text{dB}`} /></>}
      controls={<>
        <Seg value={sg} onChange={setSg} opts={[[1, 'K > 0'], [-1, 'K < 0']]} />
        <Slider label="|K|" value={k} onChange={setK} min={0.01} max={1000} log />
      </>}
      stats={[['Genlik', fdb(db)], ['Faz', K < 0 ? '±180°' : '0°'], ['Düzeltme', 'yok']]}
      notes={['|K| 10 kat ⇒ +20 dB.', 'K < 0: genlik aynı, faz 180°.', 'Asimptot = gerçek eğri.']}>
      <Plots list={list} ghostKey="s1" fixedMag={[-60, 80, 20]} fixedPh={[-225, 225, 45]} keyW={1} />
    </Slide>
  );
}

// =====================================================================
//  2. Orijin
// =====================================================================
const NLAB = n => (n === 0 ? '1' : n > 0 ? (n === 1 ? 's' : 's' + sup(n)) : n === -1 ? '1/s' : '1/s' + sup(-n));
const NTEX = (n, K) => { const k = K === 1 ? '' : tx(K); return n === 0 ? (k || '1') : n > 0 ? `${k}\\,s${n > 1 ? `^{${n}}` : ''}` : `\\frac{${k || 1}}{s${n < -1 ? `^{${-n}}` : ''}}`; };
function S2() {
  const [n, setN] = usePersist('s2n', -1);
  const [k, setK] = usePersist('s2k', 1);
  const list = useMemo(() => [{ t: 'K', K: k }, { t: 's', n }], [k, n]);
  const wc = n !== 0 ? k ** (-1 / n) : null;
  return (
    <Slide title="Orijinde kutup / sıfır"
      lead="n < 0 integratör, n > 0 türev. Kırılma yok: düz bir doğru."
      eq={<><Eq label="Genel" t="G(s) = K\,s^{n}" /><Eq label="Şu an" t={`G(s) = ${NTEX(n, k)}`} /></>}
      controls={<>
        <span className="clabel">s’nin kuvveti</span>
        <div className="chips">{[-3, -2, -1, 0, 1, 2, 3].map(v => <button key={v} className={'chip' + (v === n ? ' on' : '')} onClick={() => setN(v)}>{NLAB(v)}</button>)}</div>
        <Slider label="K" value={k} onChange={setK} min={0.01} max={100} log />
      </>}
      stats={[['Eğim', `${n > 0 ? '+' : ''}${20 * n} dB/dek`], ['Faz', `${n > 0 ? '+' : ''}${90 * n}°`], ['0 dB geçişi', wc ? `ω = ${fmt(wc)}` : '—'], ['Düzeltme', 'yok']]}
      notes={[
        'Her integratör: −20 dB/dek ve −90°. Her türev: +20 dB/dek ve +90°.',
        'K = 1’de tüm doğrular ω = 1’de 0 dB’den geçer; K doğruyu yukarı kaydırır.',
        n < 0 ? `Tip ${-n} sistem: düşük frekansta genlik sonsuza gider.` : null
      ]}>
      <Plots list={list} ghostKey="s2" keyW={1}
        mk={{ mag: wc ? [{ x: wc, y: 0, color: C.corr, label: `0 dB @ ω = ${fmt(wc)}` }] : [] }}
        vl={[{ x: 1, label: 'ω = 1' }]} />
    </Slide>
  );
}

// =====================================================================
//  3. Birinci derece reel
// =====================================================================
function S3() {
  const [kind, setKind] = usePersist('s3k', 'zero');
  const [r, setR] = usePersist('s3r', -10);
  const [form, setForm] = usePersist('s3f', 'norm');
  const zero = kind === 'zero', a = Math.abs(r), lhp = r < 0;
  const list = useMemo(() => {
    const L = [{ t: 'real', zero, r }];
    if (form === 'raw') { const K = zero ? -r : 1 / -r; L.unshift({ t: 'K', K, ph: K < 0 ? (zero ? 180 : -180) : undefined }); }
    return L;
  }, [zero, r, form]);
  const ms = zero ? 1 : -1, ps = ms * (lhp ? 1 : -1);
  const sh = form === 'raw' ? 20 * LOG(a) * ms : 0, phs = form === 'raw' && !lhp ? (zero ? 180 : -180) : 0;
  const nT = tReal(r, true), rT = tReal(r, false), cT = tx(-r);
  const rawEq = zero ? `${rT} = ${lhp ? cT : `(${cT})`}\\left(${nT}\\right)` : `\\frac{1}{${rT}} = \\frac{1}{${lhp ? cT : `(${cT})`}}\\cdot\\frac{1}{${nT}}`;
  const name = zero ? (lhp ? 'LHP sıfır · minimum faz' : 'RHP sıfır · minimum olmayan faz') : lhp ? 'LHP kutup · kararlı' : 'RHP kutup · kararsız';
  return (
    <Slide title="Birinci derece reel kök"
      lead="Kırılma ω = |a|. Kök kayarsa eğri yatayda kayar; RHP’ye geçince yalnız faz değişir."
      eq={<><Eq label={form === 'norm' ? 'Çizilen (normalize)' : 'Normalize'} t={`G(s) = ${zero ? nT : `\\frac{1}{${nT}}`}`} /><Eq label={form === 'raw' ? 'Çizilen (ham)' : 'Ham form'} t={`G(s) = ${rawEq}`} /></>}
      controls={<>
        <Seg value={kind} onChange={setKind} opts={[['zero', 'Sıfır'], ['pole', 'Kutup']]} />
        <RootSlider label="Kök konumu" value={r} onChange={setR} />
        <div className="row"><Num value={r} onChange={setR} label="kök" /><button className="btn" onClick={() => setR(-r)}>LHP ↔ RHP</button></div>
        <Seg value={form} onChange={setForm} opts={[['norm', 'Normalize çiz'], ['raw', 'Ham form çiz']]} />
        <MiniPlane items={[{ re: r, im: 0, kind }]} caption={name} />
      </>}
      stats={[['Kırılma', `ω = ${fmt(a)}`], ['Eğim', `${zero ? '+' : '−'}20 dB/dek`], ['Faz', `0° → ${ps > 0 ? '+' : '−'}90°${phs ? ` (+${phs}°)` : ''}`], ['Hata ω = a’da', fdb(3.01 * ms)], ['Hata 0.1a / 10a’da', '±5.71°']]}
      notes={[
        lhp ? 'LHP ↔ RHP deneyin: genlik aynı kalır, faz ters döner.' : 'RHP: genlik LHP ile aynı, faz ters yöne. Genliğe bakıp min/nonmin faz ayırt edilemez.',
        form === 'raw' ? `Ham formdaki sabit ${zero ? '' : '1/'}(${fmt(-r)}): genlik ${fdb(sh)} kayar${phs ? ', işaret negatif ⇒ faz 180° kayar' : ''}. Düzeltme aynı kalır.` : 'Ham form: (s + a) 0 dB’den değil 20·log a’dan başlar.',
        'Düzeltme eğrisinin şekli a’dan bağımsız: yalnızca yatayda kayar.'
      ]}>
      <Plots list={list} ghostKey="s3" keyW={a}
        vl={[{ x: 0.1 * a, label: '0.1a' }, { x: a, label: 'a' }, { x: 10 * a, label: '10a' }]}
        mk={{
          mag: [{ x: a, y: sh + 3.01 * ms, color: C.real, label: fdb(sh + 3.01 * ms), dy: ms > 0 ? -10 : 20 }],
          ph: [{ x: a, y: phs + ps * 45, color: C.real, label: fdeg(phs + ps * 45) }],
          dmag: [{ x: a, y: 3.01 * ms, color: C.corr, label: fdb(3.01 * ms), dy: ms > 0 ? -9 : 18 }, { x: a / 2, y: 0.97 * ms, color: C.corr, r: 3 }, { x: 2 * a, y: 0.97 * ms, color: C.corr, r: 3, label: fdb(0.97 * ms), dy: ms > 0 ? -9 : 18 }],
          dph: [{ x: 0.1 * a, y: ps * 5.71, color: C.corr, label: fdeg(ps * 5.71), dy: ps > 0 ? -9 : 18 }, { x: 10 * a, y: -ps * 5.71, color: C.corr, label: fdeg(-ps * 5.71), dy: ps > 0 ? 18 : -9 }]
        }} />
    </Slide>
  );
}

// =====================================================================
//  4. İkinci derece karmaşık
// =====================================================================
const FAM = [0.05, 0.1, 0.2, 0.5, 0.707, 1];
function S4() {
  const [kind, setKind] = usePersist('s4k', 'pole');
  const [wn, setWn] = usePersist('s4w', 5);
  const [z, setZ] = usePersist('s4z', 0.2);
  const [form, setForm] = usePersist('s4f', 'norm');
  const [fam, setFam] = usePersist('s4fam', false);
  const zero = kind === 'zero', ms = zero ? 1 : -1, az = Math.abs(z);
  const Kraw = zero ? wn * wn : 1 / (wn * wn);
  const list = useMemo(() => [...(form === 'raw' ? [{ t: 'K', K: Kraw }] : []), { t: 'cplx', zero, wn, z }], [zero, wn, z, form, Kraw]);
  const family = useMemo(() => (fam ? FAM.map((zz, i) => {
    const r = B.sumF([...(form === 'raw' ? [{ t: 'K', K: Kraw }] : []), { t: 'cplx', zero, wn, z: Math.sign(z) * zz }], W);
    return { m: r.m, p: r.p, color: C.fam[i], z: zz };
  }) : []), [fam, zero, wn, z, form, Kraw]);
  const sh = form === 'raw' ? 40 * LOG(wn) * ms : 0;
  const pk = 20 * LOG(2 * az) * ms;
  const hasRes = az < Math.SQRT1_2;
  const wr = hasRes ? wn * Math.sqrt(1 - 2 * az * az) : null;
  const Mr = hasRes ? 20 * LOG(2 * az * Math.sqrt(1 - az * az)) * ms : null;
  const d01 = atW([{ t: 'cplx', zero, wn, z }], 0.1 * wn), d10 = atW([{ t: 'cplx', zero, wn, z }], 10 * wn);
  const roots = az < 1 ? [[-z, Math.sqrt(1 - z * z)], [-z, -Math.sqrt(1 - z * z)]] : [[-z + Math.sqrt(z * z - 1), 0], [-z - Math.sqrt(z * z - 1), 0]];
  const phEnd = ms * (z > 0 ? 180 : -180), phWn = ms * (z > 0 ? 90 : -90);
  const nT = tCplx(wn, z, true), rT = tCplx(wn, z, false);
  return (
    <Slide title="İkinci derece karmaşık çift"
      lead="ωn kırılma frekansı; ζ kırılmadaki tepenin keskinliği. Asimptot ζ’yı görmez."
      eq={<>
        <Eq label={form === 'norm' ? 'Çizilen (normalize)' : 'Normalize'} t={`G(s) = ${zero ? nT : `\\frac{1}{${nT}}`}`} />
        <Eq label={form === 'raw' ? 'Çizilen (ham)' : 'Ham form'} t={`G(s) = ${zero ? rT : `\\frac{1}{${rT}}`}`} />
      </>}
      controls={<>
        <Seg value={kind} onChange={setKind} opts={[['pole', 'Kutup çifti'], ['zero', 'Sıfır çifti']]} />
        <Slider label="ωn — doğal frekans" value={wn} onChange={setWn} min={0.1} max={100} log />
        <Slider label="ζ — sönüm oranı" value={z} onChange={v => setZ(Math.abs(v) < 0.01 ? (v < 0 ? -0.01 : 0.01) : +(+v).toFixed(3))} min={-1} max={1} step={0.005} show={fmt(z, 3)} hint="ζ < 0 ⇒ çift sağ yarı düzlemde" />
        <div className="chips">{FAM.map(v => <button key={v} className={'chip' + (Math.abs(az - v) < 1e-3 ? ' on' : '')} onClick={() => setZ(Math.sign(z || 1) * v)}>{v}</button>)}</div>
        <Seg value={form} onChange={setForm} opts={[['norm', 'Normalize çiz'], ['raw', 'Ham form çiz']]} />
        <label className="check"><input type="checkbox" checked={fam} onChange={() => setFam(!fam)} /> ζ ailesini üst üste çiz</label>
        <MiniPlane norm items={roots.map(([re, im]) => ({ re, im, kind }))} caption={`s/ωn düzlemi · ${z > 0 ? 'LHP' : 'RHP'}${az >= 1 ? ' · iki reel kök' : ''}`} />
      </>}
      stats={[['ωn’de fark', `${fdb(pk)}`], ['Formül', `${zero ? '+' : '−'}20·log(2ζ)`], ['Rezonans', hasRes ? `ωr = ${fmt(wr)}` : 'yok'], ['Tepe', hasRes ? fdb(sh + Mr) : '—'], ['Faz', `0° → ${phEnd > 0 ? '+' : ''}${phEnd}°`], ['Faz hatası 0.1ωn’de', fdeg(d01.p - d01.ap)]]}
      notes={[
        `ζ küçüldükçe ${zero ? 'çukur' : 'tepe'} sivrileşir; ζ = 0.5’te ωn’deki fark 0 dB, ζ = 1’de ${fdb(20 * LOG(2) * ms)}.`,
        'ζ küçüldükçe faz ωn’de dikleşir; ωn’de faz daima ±90°.',
        z < 0 ? 'ζ < 0 (RHP): genlik aynı, faz ters yöne.' : 'ωn’yi kaydırın: şekil aynı, eğri yatayda kayar.'
      ]}>
      {fam && <p className="famleg">{family.map(f => <span key={f.z}><i style={{ background: f.color }} />ζ = {f.z}</span>)}</p>}
      <Plots list={list} ghostKey="s4" keyW={wn} family={family}
        vl={[{ x: 0.1 * wn, label: '0.1ωn' }, { x: wn, label: 'ωn' }, { x: 10 * wn, label: '10ωn' }]}
        mk={{
          mag: [{ x: wn, y: sh + pk, color: C.real, label: `ωn: ${fdb(sh + pk)}`, dy: pk > 0 ? -10 : 20 }, ...(hasRes && az > 0.02 && Math.abs(wr - wn) / wn > 0.04 ? [{ x: wr, y: sh + Mr, color: '#495057', r: 3 }] : [])],
          ph: [{ x: wn, y: phWn, color: C.real, label: fdeg(phWn) }],
          dmag: [{ x: wn, y: pk, color: C.corr, label: fdb(pk), dy: pk > 0 ? -9 : 18 }],
          dph: [{ x: 0.1 * wn, y: d01.p - d01.ap, color: C.corr, r: 3, label: fdeg(d01.p - d01.ap) }, { x: 10 * wn, y: d10.p - d10.ap, color: C.corr, r: 3, label: fdeg(d10.p - d10.ap) }]
        }} />
    </Slide>
  );
}

// =====================================================================
//  5. Zaman gecikmesi
// =====================================================================
const WL = B.linspace(0, 20, 600);
function S5() {
  const [T, setT] = usePersist('s5T', 0.5);
  const [pole, setPole] = usePersist('s5p', false);
  const [a, setA] = usePersist('s5a', 1);
  const [lin, setLin] = usePersist('s5lin', false);
  const list = useMemo(() => [{ t: 'delay', T }, ...(pole ? [{ t: 'real', zero: false, r: -a }] : [])], [T, pole, a]);
  const w = lin ? WL : W, xr = lin ? [0, 20] : [1e-2, 1e2];
  const w180d = T > 0 ? Math.PI / T : null;
  const w180 = useMemo(() => (pole ? B.crossFreq(list, -180, B.logspace(-2, 2.5, 500)) : w180d), [list, pole, w180d]);
  const p1T = T > 0 ? atW(list, 1 / T).p : null;
  return (
    <Slide title="Saf zaman gecikmesi"
      lead="Genliğe dokunmaz; fazı frekansla doğru orantılı geciktirir. Asimptotu yoktur."
      eq={<>
        <Eq label="Blok" t={`G(s) = ${pole ? `\\frac{e^{-${tx(T)}\\,s}}{1 + \\frac{s}{${tx(a)}}}` : `e^{-${tx(T)}\\,s}`}`} />
        <Eq label="Gecikmenin katkısı" t={`|e^{-j\\omega T}| = 1 \\qquad \\angle e^{-j\\omega T} = -\\omega T\\ \\text{rad}`} />
      </>}
      controls={<>
        <Slider label="T — gecikme" value={T} onChange={v => setT(+(+v).toFixed(3))} min={0} max={2} step={0.01} show={`${fmt(T)} s`} />
        <Seg value={lin} onChange={setLin} opts={[[false, 'Log ω'], [true, 'Lineer ω']]} />
        <label className="check"><input type="checkbox" checked={pole} onChange={() => setPole(!pole)} /> Bir kutupla birlikte çiz</label>
        {pole && <Slider label="a — kutup kırılması" value={a} onChange={setA} min={0.1} max={50} log />}
      </>}
      stats={[['Genlik', '0 dB (her yerde)'], ['ω = 1/T’de faz', T > 0 ? `${fdeg(p1T)}` : '—'], ['−180° geçişi', w180 ? `ω = ${fmt(w180)}` : '—']]}
      notes={[
        'T iki katına çıkınca aynı ω’daki faz kaybı da iki katına çıkar.',
        lin ? 'Lineer eksende faz düz bir doğrudur.' : 'Log eksende faz aşağı kıvrılır; lineer eksende düz doğrudur.',
        pole ? 'Kutup tek başına −90°’yi geçemez; gecikme ile −180° aşılır.' : '−180° noktası ω = π/T: T büyüdükçe sola kayar ⇒ faz payı azalır.'
      ]}>
      <Plots list={list} w={w} xr={xr} xlog={!lin} ghostKey={'s5' + (lin ? 'l' : 'g')} keyW={T > 0 ? 1 / T : 1} fixedMag={pole ? undefined : [-20, 20, 10]} clampPh={[-900, 90]}
        vl={T > 0 ? [{ x: 1 / T, label: '1/T' }, ...(w180 ? [{ x: w180, label: '−180°', color: C.asym }] : [])] : []}
        mk={{ ph: [...(T > 0 ? [{ x: 1 / T, y: p1T, color: C.real, label: fdeg(p1T) }] : []), ...(w180 ? [{ x: w180, y: -180, color: C.asym, label: `−180° @ ω = ${fmt(w180)}`, dy: 18 }] : [])] }}
        note="Gecikmenin asimptotu yoktur: asimptot katmanında gecikme kendi fazıyla toplanır, düzeltme yalnız diğer blokların hatasıdır." />
    </Slide>
  );
}

// =====================================================================
//  6. Hepsini topla
// =====================================================================
const PRESETS = {
  ex103: { name: 'Example 10.3', K: 1, n: 0, T: 0, blocks: [{ t: 'real', zero: true, r: -3 }, { t: 'real', zero: false, r: -2 }, { t: 'cplx', zero: false, wn: 5, z: 0.2 }] },
  g1: { name: 'G₁ = 10(s+1)/(s+10)', K: 10, n: 0, T: 0, blocks: [{ t: 'real', zero: true, r: -1 }, { t: 'real', zero: false, r: -10 }] },
  g2: { name: 'G₂ = 10(s−1)/(s+10)', K: 10, n: 0, T: 0, blocks: [{ t: 'real', zero: true, r: 1 }, { t: 'real', zero: false, r: -10 }] },
  t1: { name: '100 / s(s+10)', K: 100, n: -1, T: 0, blocks: [{ t: 'real', zero: false, r: -10 }] },
  dl: { name: 'e^(−0.3s)/(s+1)', K: 1, n: 0, T: 0.3, blocks: [{ t: 'real', zero: false, r: -1 }] }
};
function texOf(sys, KB) {
  const num = [], den = [], nn = [], nd = [];
  const sp = sys.n === 0 ? null : `s${Math.abs(sys.n) > 1 ? `^{${Math.abs(sys.n)}}` : ''}`;
  if (sp) (sys.n > 0 ? [num, nn] : [den, nd]).forEach(a => a.push(sp));
  const many = sys.blocks.length + (sp ? 1 : 0) > 1;
  for (const f of sys.blocks) {
    const raw = f.t === 'real' ? tReal(f.r, false) : tCplx(f.wn, f.z, false);
    const nor = f.t === 'real' ? tReal(f.r, true) : tCplx(f.wn, f.z, true);
    (f.zero ? num : den).push(paren(raw));
    (f.zero ? nn : nd).push(paren(nor, f.t === 'cplx'));
  }
  const fr = (n, d, k) => (d.length ? `${k}\\frac{${n.join('') || '1'}}{${d.join('')}}` : `${k}${n.join('') || (k ? '' : '1')}`);
  const dl = sys.T > 0 ? `\\,e^{-${tx(sys.T)}s}` : '';
  void many;
  return {
    raw: `G(s) = ${fr(num, den, sys.K === 1 ? '' : tx(sys.K))}${dl}`,
    norm: `G(s) = ${fr(nn, nd, tx(KB, 4) + '\\cdot ')}${dl}`
  };
}
function blockName(f) {
  if (f.t === 'K') return 'Sabit K_B';
  if (f.t === 's') return f.n < 0 ? `1/s${f.n < -1 ? sup(-f.n) : ''}` : `s${f.n > 1 ? sup(f.n) : ''}`;
  if (f.t === 'delay') return `Gecikme ${fmt(f.T)} s`;
  if (f.t === 'real') return `${f.zero ? 'Sıfır' : 'Kutup'} 1 ${f.r < 0 ? '+' : '−'} s/${fmt(Math.abs(f.r))}`;
  return `${f.zero ? 'Sıfır' : 'Kutup'} çifti ωn ${fmt(f.wn)}, ζ ${fmt(f.z)}`;
}
function S6() {
  const [sys, setSys] = usePersist('s6', PRESETS.ex103);
  const [pre, setPre] = usePersist('s6p', 'ex103');
  const { KB, list: raw } = useMemo(() => B.normalize(sys), [sys]);
  const list = useMemo(() => resolveK(raw, W), [raw]);
  const parts = useMemo(() => evalList(list, W).parts, [list]);
  const comps = parts.map((p, i) => ({ ...p, color: C.comp[i % C.comp.length] }));
  const upd = (i, patch) => { setPre(null); setSys(s => ({ ...s, blocks: s.blocks.map((b, j) => (j === i ? { ...b, ...patch } : b)) })); };
  const rm = i => { setPre(null); setSys(s => ({ ...s, blocks: s.blocks.filter((_, j) => j !== i) })); };
  const add = b => { setPre(null); setSys(s => (s.blocks.length >= 8 ? s : { ...s, blocks: [...s.blocks, b] })); };
  const T = texOf(sys, KB);
  const nonmin = sys.blocks.some(b => (b.t === 'real' ? b.r > 0 : b.z < 0));
  const off = 1 + (sys.n ? 1 : 0);
  return (
    <Slide cls="sum6" title="Hepsini topla"
      lead="Her çarpan normalize edilir, sabitler K_B’de toplanır; sonra dB ve dereceler toplanır."
      eq={<><Eq label="Ham form" t={T.raw} /><Eq label="Bode formu" t={T.norm} /></>}
      controls={<>
        <span className="clabel">Hazır örnekler</span>
        <div className="chips">{Object.entries(PRESETS).map(([k, p]) => <button key={k} className={'chip' + (pre === k ? ' on' : '')} onClick={() => { setPre(k); setSys(p); }}><Rx t={p.name} /></button>)}</div>
        <div className="blk"><i style={{ background: C.comp[0] }} /><span className="bn">K</span><Num value={sys.K} onChange={v => { setPre(null); setSys(s => ({ ...s, K: v })); }} label="K" /></div>
        <div className="blk"><i style={{ background: sys.n ? C.comp[1] : '#dee2e6' }} /><span className="bn">sⁿ</span>
          <div className="seg small">{[-3, -2, -1, 0, 1, 2].map(v => <button key={v} className={sys.n === v ? 'on' : ''} onClick={() => { setPre(null); setSys(s => ({ ...s, n: v })); }}>{fmt(v)}</button>)}</div>
        </div>
        {sys.blocks.map((b, i) => (
          <div key={i} className="blk col"><div className="bhead"><i style={{ background: C.comp[(off + i) % C.comp.length] }} />
            <span className="bn">{b.t === 'real' ? 'Reel kök' : 'Karmaşık çift'}</span>
            <Seg value={b.zero} onChange={v => upd(i, { zero: v })} opts={[[true, 'Sıfır'], [false, 'Kutup']]} />
            <button className="x" aria-label="Bloğu sil" onClick={() => rm(i)}>×</button></div>
            {b.t === 'real'
              ? <RootSlider label="Kök" value={b.r} onChange={v => upd(i, { r: v })} />
              : <><Slider label="ωn" value={b.wn} onChange={v => upd(i, { wn: v })} min={0.1} max={100} log />
                <Slider label="ζ" value={b.z} onChange={v => upd(i, { z: Math.abs(v) < 0.01 ? (v < 0 ? -0.01 : 0.01) : +(+v).toFixed(3) })} min={-1} max={1} step={0.005} show={fmt(b.z)} /></>}
          </div>
        ))}
        <div className="row wrap">
          <button className="btn" onClick={() => add({ t: 'real', zero: true, r: -1 })}>+ Reel sıfır</button>
          <button className="btn" onClick={() => add({ t: 'real', zero: false, r: -10 })}>+ Reel kutup</button>
          <button className="btn" onClick={() => add({ t: 'cplx', zero: false, wn: 5, z: 0.3 })}>+ Karmaşık çift</button>
        </div>
        <Slider label="Gecikme T" value={sys.T} onChange={v => { setPre(null); setSys(s => ({ ...s, T: +(+v).toFixed(3) })); }} min={0} max={2} step={0.01} show={`${fmt(sys.T)} s`} />
      </>}
      stats={[['K_B', fmt(KB, 4)], ['20·log|K_B|', fdb(20 * LOG(Math.abs(KB)))], ['Faz türü', nonmin ? 'minimum olmayan' : 'minimum faz']]}
      notes={[
        'Renkli noktalı çizgiler blokların kendi asimptotları; kırmızı kesikli olan toplamları.',
        'Grafikte gezinin: tablo her bloğun o ω’daki katkısını ve toplamı verir.',
        nonmin ? 'G₁ ile karşılaştırın: genlik aynı, faz 180°’den başlar.' : 'G₁ → G₂: yalnız sıfırın işareti değişir; genlik aynı kalır.'
      ]}>
      <Plots list={list} comps={comps} ghostKey="s6" keyW={sys.blocks[0] ? (sys.blocks[0].t === 'real' ? Math.abs(sys.blocks[0].r) : sys.blocks[0].wn) : 1} clampPh={[-720, 360]}
        extraRead={(rw, q) => (
          <div className="partsWrap"><table className="parts"><thead><tr><th>Blok</th><th>Genlik (gerçek / asimptot)</th><th>Faz (gerçek / asimptot)</th></tr></thead><tbody>
            {list.map((f, i) => <tr key={i}><td><i style={{ background: comps[i].color }} /><Rx t={blockName(f)} /></td><td>{fmt(q.parts[i].m, 3)} / {fmt(q.parts[i].am, 3)} dB</td><td>{fmt(q.parts[i].p, 4)}° / {fmt(q.parts[i].ap, 4)}°</td></tr>)}
            <tr className="sum"><td>Toplam</td><td>{fmt(q.m, 3)} / {fmt(q.am, 3)} dB</td><td>{fmt(q.p, 4)}° / {fmt(q.ap, 4)}°</td></tr>
          </tbody></table></div>
        )} />
    </Slide>
  );
}

// =====================================================================
//  Uygulama
// =====================================================================
const SLIDES = [['Sabit kazanç', S1], ['Orijin sⁿ', S2], ['1. derece reel', S3], ['2. derece karmaşık', S4], ['Zaman gecikmesi', S5], ['Hepsini topla', S6]];
const Chev = ({ l }) => <svg className="chev" viewBox="0 0 16 16" aria-hidden="true"><path d={l ? 'M10 3.5 5.5 8l4.5 4.5' : 'M6 3.5 10.5 8 6 12.5'} /></svg>;
function App() {
  const store = useRef({});
  const [i, setI] = useState(() => { const h = +location.hash.replace('#s', ''); return h >= 1 && h <= SLIDES.length ? h - 1 : 0; });
  const [layers, setLayers] = useState({ real: true, asym: true, corr: true, ghost: true, comps: true });
  const [, setFontTick] = useState(0);
  useEffect(() => { // web fontları gelince tuvaldeki yazıları yeniden çiz
    if (!document.fonts) return;
    let alive = true;
    Promise.all(['400 11px "JetBrains Mono"', '600 11px "JetBrains Mono"', '600 13px Inter'].map(f => document.fonts.load(f, '0ω∠ğ'))).then(() => alive && setFontTick(1)).catch(() => {});
    return () => { alive = false; };
  }, []);
  const go = k => setI(v => clamp(v + k, 0, SLIDES.length - 1));
  useEffect(() => {
    const onK = e => { const t = e.target; if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA')) return; if (e.key === 'ArrowRight') go(1); if (e.key === 'ArrowLeft') go(-1); };
    window.addEventListener('keydown', onK);
    return () => window.removeEventListener('keydown', onK);
  }, []);
  useEffect(() => { try { history.replaceState(null, '', '#s' + (i + 1)); } catch (e) { /* izin yok */ } window.scrollTo({ top: 0 }); }, [i]);
  const Cur = SLIDES[i][1];
  return (
    <Ctx.Provider value={{ store, layers, setLayers }}>
      <header className="bar">
        <div className="barin">
          <div className="brand">
            <svg viewBox="0 0 36 36" aria-hidden="true"><rect width="36" height="36" rx="9" /><path className="g" d="M8 28V8M8 28h20" /><path className="c" d="M8 14h7c5 0 5 0 7 5l4 8" /></svg>
            <div><h1>BodeScope</h1><span>Etkileşimli frekans cevabı analizi</span></div>
          </div>
          <nav className="steps" aria-label="Sayfalar">
            <button className="nav" onClick={() => go(-1)} disabled={i === 0} aria-label="Önceki sayfa"><Chev l /></button>
            <ol>{SLIDES.map(([t], k) => <li key={k}><button className={k === i ? 'on' : k < i ? 'done' : ''} onClick={() => setI(k)} aria-label={t} aria-current={k === i ? 'step' : undefined}><b>{k + 1}</b><span>{t}</span></button></li>)}</ol>
            <button className="nav" onClick={() => go(1)} disabled={i === SLIDES.length - 1} aria-label="Sonraki sayfa"><Chev /></button>
          </nav>
        </div>
      </header>
      <div className="app">
        <Cur key={i} />
        <footer className="foot">
          {i > 0 ? <button className="btn" onClick={() => go(-1)}><Chev l />{SLIDES[i - 1][0]}</button> : <span />}
          <span>{i + 1} / {SLIDES.length} · ← → tuşlarıyla geçiş</span>
          {i < SLIDES.length - 1 ? <button className="btn primary" onClick={() => go(1)}>{SLIDES[i + 1][0]}<Chev /></button> : <span />}
        </footer>
      </div>
    </Ctx.Provider>
  );
}
ReactDOM.createRoot(document.getElementById('root')).render(<App />);
