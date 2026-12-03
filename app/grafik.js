// Hafif tuval grafikleri: çizgi, nokta (log eksen destekli) ve sütun.
const RENKLER = ['#2f6fdb', '#e0742b', '#2a9d6a', '#b44bc9', '#d1453b', '#7b8794', '#c9a227'];

function hazirla(tuval) {
  const dpr = Math.min(2, window.devicePixelRatio || 1), w = tuval.clientWidth || 600, h = tuval.clientHeight || 280;
  tuval.width = w * dpr; tuval.height = h * dpr;
  const g = tuval.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, w, h);
  return { g, w, h };
}
const guzel = (v) => {
  const a = Math.abs(v);
  if (a !== 0 && (a < 0.01 || a >= 1e5)) return v.toExponential(0);
  return Number(v.toFixed(a < 1 ? 2 : a < 10 ? 1 : 0)).toLocaleString('tr-TR');
};
function adimlar(min, max, n = 5) {
  const ham = (max - min) / n, us = 10 ** Math.floor(Math.log10(ham || 1)), k = ham / us;
  const adim = (k < 1.5 ? 1 : k < 3 ? 2 : k < 7 ? 5 : 10) * us, sonuc = [];
  for (let v = Math.ceil(min / adim) * adim; v <= max + adim * 1e-9; v += adim) sonuc.push(+v.toPrecision(12));
  return sonuc;
}

// seriler: [{ ad, noktalar: [[x, y], ...], renk }], secenek: { tur, logX, logY, xEtiket, yEtiket, xZaman, yMin, yMax, cubukRenk(y) }
export function ciz(tuval, seriler, s = {}) {
  const { g, w, h } = hazirla(tuval);
  const m = { l: 56, r: 14, t: 14, b: 40 };
  const tum = seriler.flatMap((x) => x.noktalar).filter(([x, y]) => Number.isFinite(x) && Number.isFinite(y) && (!s.logX || x > 0) && (!s.logY || y > 0));
  const yaz = (t, x, y, hiza = 'center', renk = '#5b6573') => { g.fillStyle = renk; g.textAlign = hiza; g.fillText(t, x, y); };
  g.font = '11px system-ui, sans-serif';
  if (!tum.length) { yaz('Gösterilecek veri yok', w / 2, h / 2); return; }
  const fx = s.logX ? Math.log10 : (v) => v, fy = s.logY ? Math.log10 : (v) => v;
  let x0 = Math.min(...tum.map((p) => fx(p[0]))), x1 = Math.max(...tum.map((p) => fx(p[0])));
  let y0 = s.yMin ?? Math.min(...tum.map((p) => fy(p[1]))), y1 = s.yMax ?? Math.max(...tum.map((p) => fy(p[1])));
  if (s.tur === 'cubuk' && !s.logY) y0 = Math.min(0, y0);
  if (x1 === x0) { x0 -= 1; x1 += 1; } if (y1 === y0) { y0 -= 1; y1 += 1; }
  const py = (y1 - y0) * 0.06; if (s.yMin == null) y0 -= s.tur === 'cubuk' ? 0 : py; if (s.yMax == null) y1 += py;
  const X = (v) => m.l + ((fx(v) - x0) / (x1 - x0)) * (w - m.l - m.r), Y = (v) => h - m.b - ((fy(v) - y0) / (y1 - y0)) * (h - m.t - m.b);
  // Izgara ve eksenler
  g.strokeStyle = '#e6e9ee'; g.lineWidth = 1;
  const yAdim = s.logY ? adimlar(Math.floor(y0), Math.ceil(y1), Math.min(6, Math.ceil(y1) - Math.floor(y0))).filter((v) => v >= y0 && v <= y1) : adimlar(y0, y1);
  for (const v of yAdim) { const yy = s.logY ? h - m.b - ((v - y0) / (y1 - y0)) * (h - m.t - m.b) : Y(v); g.beginPath(); g.moveTo(m.l, yy); g.lineTo(w - m.r, yy); g.stroke(); yaz(s.logY ? guzel(10 ** v) : guzel(v), m.l - 6, yy + 4, 'right'); }
  if (s.xZaman) {
    const n = 5; for (let i = 0; i <= n; i++) { const v = x0 + ((x1 - x0) * i) / n, xx = m.l + (i / n) * (w - m.l - m.r); yaz(new Date(v).toLocaleString('tr-TR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }), xx, h - m.b + 16); }
  } else {
    const xAdim = s.logX ? adimlar(Math.floor(x0), Math.ceil(x1), Math.min(6, Math.ceil(x1) - Math.floor(x0))).filter((v) => v >= x0 && v <= x1) : adimlar(x0, x1);
    for (const v of xAdim) { const xx = s.logX ? m.l + ((v - x0) / (x1 - x0)) * (w - m.l - m.r) : X(v); g.beginPath(); g.moveTo(xx, m.t); g.lineTo(xx, h - m.b); g.stroke(); yaz(s.logX ? guzel(10 ** v) : guzel(v), xx, h - m.b + 16); }
  }
  g.strokeStyle = '#aeb6c2'; g.beginPath(); g.moveTo(m.l, m.t); g.lineTo(m.l, h - m.b); g.lineTo(w - m.r, h - m.b); g.stroke();
  if (s.xEtiket) yaz(s.xEtiket, (m.l + w - m.r) / 2, h - 6);
  if (s.yEtiket) { g.save(); g.translate(13, (m.t + h - m.b) / 2); g.rotate(-Math.PI / 2); yaz(s.yEtiket, 0, 0); g.restore(); }
  // Seriler
  seriler.forEach((sr, i) => {
    const renk = sr.renk ?? RENKLER[i % RENKLER.length];
    const n = sr.noktalar.filter(([x, y]) => Number.isFinite(x) && Number.isFinite(y) && (!s.logX || x > 0) && (!s.logY || y > 0));
    if (s.tur === 'nokta') {
      g.fillStyle = renk; g.globalAlpha = sr.saydam ?? 0.55;
      for (const [x, y] of n) { g.beginPath(); g.arc(X(x), Y(y), sr.boyut ?? 2.2, 0, Math.PI * 2); g.fill(); }
      g.globalAlpha = 1;
    } else if (s.tur === 'cubuk') {
      const bw = Math.max(1, ((w - m.l - m.r) / Math.max(1, n.length)) * 0.8);
      for (const [x, y] of n) { g.fillStyle = s.cubukRenk ? s.cubukRenk(y) : renk; const yy = Y(y), taban = Y(s.logY ? 10 ** y0 : Math.max(0, y0)); g.fillRect(X(x) - bw / 2, Math.min(yy, taban), bw, Math.abs(taban - yy)); }
    } else {
      g.strokeStyle = renk; g.lineWidth = sr.kalinlik ?? 1.6; g.beginPath();
      n.forEach(([x, y], k) => (k ? g.lineTo(X(x), Y(y)) : g.moveTo(X(x), Y(y)))); g.stroke();
    }
  });
  // Lejant
  if (seriler.length > 1) {
    let lx = m.l + 8;
    seriler.forEach((sr, i) => { g.fillStyle = sr.renk ?? RENKLER[i % RENKLER.length]; g.fillRect(lx, m.t + 4, 10, 10); yaz(sr.ad, lx + 14, m.t + 13, 'left', '#2a3240'); lx += g.measureText(sr.ad).width + 30; });
  }
}
export const RENK = RENKLER;
