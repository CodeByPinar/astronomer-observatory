// Teleskop gözlem modu: gerçek gök koordinatlarına göre oluşturulan tam ekran göz merceği / kamera görünümü.
// Konumlar hesaplanır (gokbilim.js); yıldız alanı SIMBAD + ESA Gaia DR3 (yüklendiğinde) verisidir.
// Gezegen yüzeyleri, bulutsu ve galaksi görüntüleri temsilidir ve arayüzde öyle etiketlenir.
import * as G from './gokbilim.js';
import { DERIN_GOK, TELESKOPLAR, GOZ_MERCEKLERI, adsBaglantisi } from './katalog.js';
import { t, dil, yerel as yerelBicim, yerelAlan, uygula, dilDinle } from './i18n.js';
import { esc, sayi, api, rozet, dinle, konumAdi, KONUM, ZAMAN, simdi, YILDIZ, yildizlariYukle, TELESKOP, teleskopYonelt, hedefBul, hedefListesi, sistem, ufuk, defterIslem, ilerleme, OFIS, ayarlariYukle } from './ortak.js';

const D = G.RAD;
const durum = {
  acik: false, tip: 'ana', mercek: 2, odak: 50, idealOdak: 50, mod: 'goz', kirmizi: false, eht: false,
  oturum: null, hava: null, havaHata: null, gaia: null, gaiaYukleniyor: null, son: 0, surukle: null, hedef: null, simbad: null,
};
let kok, tuval, g, onceki = 0, istek = 0;
const $ = (s) => kok.querySelector(s);

// --- Göz merceği listesi ---
function mercekler() {
  const tel = TELESKOPLAR[durum.tip];
  const liste = [{ ad: t('gz.arayici'), buyutme: 8, alan: 5.5, aciklik: 50 }];
  for (const f of GOZ_MERCEKLERI) { const b = tel.odak / f; if (b < 15 || b > 2.2 * tel.aciklik) continue; liste.push({ ad: t('gz.mercek', { f }), buyutme: Math.round(b), alan: 68 / b, aciklik: tel.aciklik }); }
  return liste;
}
const mercek = () => { const l = mercekler(); durum.mercek = Math.max(0, Math.min(l.length - 1, durum.mercek)); return l[durum.mercek]; };

// --- Gökyüzü koşulları ---
function kosullar(zaman) {
  const s = sistem(zaman), gunesAlt = s.gunes.altGorunur, k = G.karanlik(gunesAlt);
  const gercekHava = ZAMAN.mod === 'simdi' && durum.hava;
  const bulut = gercekHava ? durum.hava.anlik.cloud_cover : 0;
  const ayEtkisi = s.ay.altGorunur > 0 ? s.ay.aydinlik * 1.6 : 0;
  const m = mercek();
  let lim = 2.7 + 5 * Math.log10(m.aciklik);
  if (gunesAlt > -18) lim = Math.min(lim, gunesAlt > 0 ? -1.5 : gunesAlt > -6 ? 2.5 : gunesAlt > -12 ? 6 : 9.5);
  lim -= ayEtkisi + (bulut / 100) * 3;
  return { s, gunesAlt, karanlik: k, bulut, gercekHava, lim, ruzgar: gercekHava ? durum.hava.anlik.wind_speed_10m : 8 };
}

// --- İzdüşüm (gnomonik, ufuk sistemi) ---
function izdusum(alt, az, alt0, az0) {
  const dA = (az - az0) * D, h = alt * D, h0 = alt0 * D;
  const cosc = Math.sin(h0) * Math.sin(h) + Math.cos(h0) * Math.cos(h) * Math.cos(dA);
  if (cosc <= 0.05) return null;
  return { x: (Math.cos(h) * Math.sin(dA)) / cosc * G.DER, y: (Math.cos(h0) * Math.sin(h) - Math.sin(h0) * Math.cos(h) * Math.cos(dA)) / cosc * G.DER };
}
// Ekvatoral birim yönlerin (kuzey, doğu) ekrandaki karşılığı
function yonler(raJ, decJ, zaman, alt0, az0) {
  const p0 = ufuk(raJ, decJ, zaman), pn = ufuk(raJ, decJ + 0.05, zaman), pe = ufuk(raJ + 0.05 / Math.max(0.05, Math.cos(decJ * D)), decJ, zaman);
  const a = izdusum(p0.alt, p0.az, alt0, az0), n = izdusum(pn.alt, pn.az, alt0, az0), e = izdusum(pe.alt, pe.az, alt0, az0);
  if (!a || !n || !e) return { kuzey: [0, 1], dogu: [-1, 0] };
  const nk = [n.x - a.x, n.y - a.y], dk = [e.x - a.x, e.y - a.y], L1 = Math.hypot(...nk), L2 = Math.hypot(...dk);
  return { kuzey: [nk[0] / L1, nk[1] / L1], dogu: [dk[0] / L2, dk[1] / L2] };
}

// --- Rastgele sayı (deterministik) ---
function rng(t) { let s = t >>> 0 || 1; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }
const hash = (a, b) => (Math.imul(a | 0, 73856093) ^ Math.imul(b | 0, 19349663)) >>> 0;

// Galaktik enlem (J2000) — istatistiksel yıldız yoğunluğu için
function galaktikEnlem(ra, dec) {
  const ra0 = 192.85948 * D, dec0 = 27.12825 * D;
  return Math.asin(Math.sin(dec * D) * Math.sin(dec0) + Math.cos(dec * D) * Math.cos(dec0) * Math.cos(ra * D - ra0)) * G.DER;
}

// --- Önceden çizilmiş yüzeyler (temsili) ---
const doku = new Map();
function dokuAl(ad, boyut, fn) { if (!doku.has(ad)) { const c = document.createElement('canvas'); c.width = c.height = boyut; fn(c.getContext('2d'), boyut); doku.set(ad, c); } return doku.get(ad); }
function aySathi() {
  return dokuAl('ay', 512, (c, n) => {
    const r = rng(42), gr = c.createRadialGradient(n * 0.45, n * 0.42, 10, n / 2, n / 2, n / 2); gr.addColorStop(0, '#d9d6cf'); gr.addColorStop(1, '#a9a59d');
    c.fillStyle = gr; c.beginPath(); c.arc(n / 2, n / 2, n / 2, 0, Math.PI * 2); c.fill(); c.save(); c.clip();
    // Denizler (yaklaşık yerleşim, temsili)
    for (const [x, y, rx, ry] of [[0.36, 0.34, 0.13, 0.1], [0.55, 0.3, 0.09, 0.08], [0.62, 0.45, 0.08, 0.1], [0.42, 0.52, 0.12, 0.08], [0.3, 0.6, 0.14, 0.12], [0.66, 0.62, 0.07, 0.06], [0.73, 0.38, 0.05, 0.07]]) {
      c.fillStyle = 'rgba(95,92,88,.55)'; c.beginPath(); c.ellipse(x * n, y * n, rx * n, ry * n, r() * 3, 0, Math.PI * 2); c.fill();
    }
    for (let i = 0; i < 700; i++) { const x = r() * n, y = r() * n, rr = Math.pow(r(), 3) * 14 + 0.8; c.strokeStyle = `rgba(60,58,55,${0.15 + r() * 0.25})`; c.lineWidth = 0.8; c.beginPath(); c.arc(x, y, rr, 0, Math.PI * 2); c.stroke(); c.fillStyle = `rgba(255,255,250,${r() * 0.12})`; c.beginPath(); c.arc(x - rr * 0.25, y - rr * 0.25, rr * 0.6, 0, Math.PI * 2); c.fill(); }
    c.fillStyle = 'rgba(240,238,230,.5)'; c.beginPath(); c.arc(n * 0.47, n * 0.86, 9, 0, Math.PI * 2); c.fill(); // Tycho
    c.restore();
  });
}
function gezegenSathi(id) {
  return dokuAl(`g-${id}`, 256, (c, n) => {
    const renk = { jupiter: ['#e9d8b8', '#b9875c', '#f1e3c6', '#a66f4a', '#e6cfa6', '#c89a6e'], saturn: ['#efdcb2', '#d6b885', '#ead6aa', '#c9a874'], mars: ['#d4763f'], venus: ['#f4ecd6'], merkur: ['#b3aba1'], uranus: ['#bfe7ea'], neptun: ['#6f8fe8'] }[id] ?? ['#ccc'];
    c.fillStyle = renk[0]; c.fillRect(0, 0, n, n);
    if (renk.length > 1) for (let i = 0; i < 16; i++) { c.fillStyle = renk[i % renk.length]; c.globalAlpha = 0.85; c.fillRect(0, (i / 16) * n + Math.sin(i * 1.7) * 3, n, n / 16 + 2); }
    c.globalAlpha = 1;
    if (id === 'jupiter') { c.fillStyle = '#c4664a'; c.beginPath(); c.ellipse(n * 0.62, n * 0.64, n * 0.09, n * 0.05, 0, 0, Math.PI * 2); c.fill(); }
    if (id === 'mars') { c.fillStyle = 'rgba(110,50,30,.5)'; c.beginPath(); c.ellipse(n * 0.45, n * 0.55, n * 0.25, n * 0.1, 0.4, 0, Math.PI * 2); c.fill(); c.fillStyle = '#fbf6f0'; c.beginPath(); c.ellipse(n / 2, n * 0.06, n * 0.18, n * 0.06, 0, 0, Math.PI * 2); c.fill(); }
  });
}
function dsoGorseli(d) {
  return dokuAl(`d-${d.id}-${durum.mod}`, 512, (c, n) => {
    const r = rng(hash(d.id.length * 977, d.id.charCodeAt(1) ?? 7)), kamera = durum.mod === 'kamera', m = n / 2;
    const parlak = (a) => (kamera ? a : a * 0.55);
    c.translate(m, m);
    if (d.tur === 'sarmal' || d.tur === 'duzensiz' || d.tur === 'eliptik') {
      const gr = c.createRadialGradient(0, 0, 0, 0, 0, m);
      gr.addColorStop(0, `rgba(255,244,220,${parlak(1)})`); gr.addColorStop(0.08, `rgba(255,232,200,${parlak(0.75)})`); gr.addColorStop(0.4, `rgba(190,200,230,${parlak(d.tur === 'eliptik' ? 0.25 : 0.18)})`); gr.addColorStop(1, 'rgba(0,0,0,0)');
      c.fillStyle = gr; c.beginPath(); c.arc(0, 0, m, 0, Math.PI * 2); c.fill();
      if (d.tur === 'sarmal' && !d.kenar) for (let k = 0; k < 2; k++) for (let i = 0; i < 1600; i++) {
        const t = r() * 3.6, a = t * 1.9 + k * Math.PI + (r() - 0.5) * 0.5, rr = (0.08 + t / 4.2) * m;
        c.fillStyle = kamera ? (r() < 0.25 ? 'rgba(255,150,190,.45)' : 'rgba(170,200,255,.35)') : 'rgba(210,215,230,.22)'; c.fillRect(Math.cos(a) * rr, Math.sin(a) * rr, 1.6, 1.6);
      }
      if (d.kenar || d.tur === 'duzensiz') { c.fillStyle = kamera ? 'rgba(40,20,10,.75)' : 'rgba(10,8,6,.6)'; c.fillRect(-m, -6, n, 12); }
      if (d.karadelik && kamera) { c.strokeStyle = 'rgba(160,190,255,.55)'; c.lineWidth = 3; c.beginPath(); c.moveTo(0, 0); c.lineTo(m * 0.35, -m * 0.12); c.stroke(); }
    } else if (d.tur === 'bulutsu' || d.tur === 'kalinti') {
      for (let i = 0; i < 260; i++) {
        const a = r() * Math.PI * 2, rr = Math.pow(r(), 0.8) * m * 0.85, x = Math.cos(a) * rr, y = Math.sin(a) * rr * 0.85, s = (0.08 + r() * 0.25) * m;
        const gr = c.createRadialGradient(x, y, 0, x, y, s);
        const renk = kamera ? (d.tur === 'kalinti' ? (r() < 0.5 ? '255,120,80' : '120,170,255') : r() < 0.6 ? '255,90,120' : '120,180,255') : '200,215,210';
        gr.addColorStop(0, `rgba(${renk},${parlak(0.12)})`); gr.addColorStop(1, `rgba(${renk},0)`); c.fillStyle = gr; c.fillRect(x - s, y - s, 2 * s, 2 * s);
      }
      if (d.tur === 'kalinti') for (let i = 0; i < 90; i++) { c.strokeStyle = kamera ? 'rgba(255,170,120,.35)' : 'rgba(220,220,220,.18)'; c.beginPath(); const a = r() * Math.PI * 2; c.moveTo(Math.cos(a) * m * 0.2, Math.sin(a) * m * 0.2); c.lineTo(Math.cos(a) * m * (0.5 + r() * 0.4), Math.sin(a) * m * (0.4 + r() * 0.35)); c.stroke(); }
      if (d.id === 'M42') for (const [x, y] of [[-6, -4], [5, -2], [-2, 6], [3, 5]]) { c.fillStyle = '#fff'; c.beginPath(); c.arc(x, y, 3, 0, Math.PI * 2); c.fill(); }
    } else if (d.tur === 'gezegenimsi') {
      const gr = c.createRadialGradient(0, 0, m * 0.25, 0, 0, m * 0.8);
      gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(0.45, kamera ? 'rgba(90,220,200,.85)' : 'rgba(200,220,215,.5)'); gr.addColorStop(0.75, kamera ? 'rgba(255,110,90,.7)' : 'rgba(180,190,190,.3)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
      c.fillStyle = gr; c.beginPath(); if (d.halter) { c.ellipse(0, 0, m * 0.55, m * 0.9, 0, 0, Math.PI * 2); } else c.ellipse(0, 0, m * 0.9, m * 0.7, 0, 0, Math.PI * 2); c.fill();
      c.fillStyle = '#e8f0ff'; c.beginPath(); c.arc(0, 0, 2.5, 0, Math.PI * 2); c.fill();
    } else if (d.tur === 'kureselKume') {
      for (let i = 0; i < 4000; i++) { const rr = m * Math.pow(r(), 2.2), a = r() * Math.PI * 2; c.fillStyle = `rgba(255,${235 + r() * 20},${200 + r() * 40},${0.35 + r() * 0.5})`; c.fillRect(Math.cos(a) * rr, Math.sin(a) * rr, 1.3, 1.3); }
      const gr = c.createRadialGradient(0, 0, 0, 0, 0, m * 0.3); gr.addColorStop(0, 'rgba(255,245,225,.7)'); gr.addColorStop(1, 'rgba(255,245,225,0)'); c.fillStyle = gr; c.beginPath(); c.arc(0, 0, m * 0.3, 0, Math.PI * 2); c.fill();
    } else if (d.tur === 'acikKume') {
      for (let i = 0; i < 70; i++) { const rr = m * 0.85 * Math.sqrt(r()), a = r() * Math.PI * 2, s = 1 + Math.pow(r(), 4) * 6; c.fillStyle = r() < 0.7 ? '#dfe8ff' : '#fff4dc'; c.beginPath(); c.arc(Math.cos(a) * rr, Math.sin(a) * rr, s, 0, Math.PI * 2); c.fill(); }
      if (d.id === 'M45' && kamera) for (let i = 0; i < 40; i++) { const x = (r() - 0.5) * n * 0.8, y = (r() - 0.5) * n * 0.8, s = 30 + r() * 70; const gr = c.createRadialGradient(x, y, 0, x, y, s); gr.addColorStop(0, 'rgba(120,160,255,.12)'); gr.addColorStop(1, 'rgba(120,160,255,0)'); c.fillStyle = gr; c.fillRect(x - s, y - s, 2 * s, 2 * s); }
    } else if (d.tur === 'karadelik') {
      // Galaktik merkez alanı: yoğun yıldızlar ve toz şeritleri (görselleştirme)
      for (let i = 0; i < 6000; i++) { const x = (r() - 0.5) * n, y = (r() - 0.5) * n; c.fillStyle = `rgba(255,${190 + r() * 60},${140 + r() * 80},${r() * 0.6})`; c.fillRect(x, y, 1.2, 1.2); }
      for (let i = 0; i < 60; i++) { const x = (r() - 0.5) * n, y = (r() - 0.5) * n * 0.5, s = 20 + r() * 60; const gr = c.createRadialGradient(x, y, 0, x, y, s); gr.addColorStop(0, 'rgba(8,4,2,.6)'); gr.addColorStop(1, 'rgba(8,4,2,0)'); c.fillStyle = gr; c.fillRect(x - s, y - s, 2 * s, 2 * s); }
    }
  });
}
function ehtGorsellestirmesi() {
  return dokuAl('eht', 256, (c, n) => {
    c.fillStyle = '#000'; c.fillRect(0, 0, n, n);
    for (let i = 0; i < 360; i++) {
      const a = (i / 360) * Math.PI * 2, parlak = 0.45 + 0.55 * Math.max(0, Math.cos(a - Math.PI * 0.6));
      const x = n / 2 + Math.cos(a) * n * 0.27, y = n / 2 + Math.sin(a) * n * 0.27, gr = c.createRadialGradient(x, y, 0, x, y, n * 0.1);
      gr.addColorStop(0, `rgba(255,${150 + parlak * 80},60,${0.09 * parlak})`); gr.addColorStop(1, 'rgba(255,120,40,0)'); c.fillStyle = gr; c.fillRect(x - n * 0.1, y - n * 0.1, n * 0.2, n * 0.2);
    }
  });
}

// --- Çizim ---
function ciz(zaman, dt) {
  const w = tuval.clientWidth, h = tuval.clientHeight, dpr = Math.min(2, devicePixelRatio || 1);
  if (tuval.width !== Math.round(w * dpr)) { tuval.width = Math.round(w * dpr); tuval.height = Math.round(h * dpr); }
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  const m = mercek(), k = kosullar(zaman), alt0 = TELESKOP.alt, az0 = TELESKOP.az;
  const R = Math.min(w, h) * 0.46, cx = w / 2, cy = h / 2, olcek = R / (m.alan / 2);
  const P = (alt, az) => { const p = izdusum(alt, az, alt0, az0); return p ? [cx + p.x * olcek, cy - p.y * olcek] : null; };
  g.fillStyle = '#000'; g.fillRect(0, 0, w, h);
  g.save(); g.beginPath(); g.arc(cx, cy, R, 0, Math.PI * 2); g.clip();

  // Gökyüzü arka planı
  const ga = k.gunesAlt, gunduz = ga > -6;
  const gokRenk = ga > 0 ? [96, 150, 214] : ga > -6 ? [40 + ga * 5, 70 + ga * 8, 120 + ga * 10] : ga > -12 ? [10, 16, 34] : ga > -18 ? [5, 8, 18] : [2, 3, 7];
  const ayParlak = k.s.ay.altGorunur > 0 ? k.s.ay.aydinlik * 14 : 0;
  g.fillStyle = `rgb(${Math.min(255, gokRenk[0] + ayParlak)},${Math.min(255, gokRenk[1] + ayParlak)},${Math.min(255, gokRenk[2] + ayParlak * 1.3)})`;
  g.fillRect(0, 0, w, h);

  // Güneş güvenliği
  const gunes = k.s.gunes, gp = P(gunes.altGorunur, gunes.az), gunesYakin = gp && Math.hypot(gp[0] - cx, gp[1] - cy) < R + olcek * 8;
  const gunesFiltresiz = gunesYakin && gunes.altGorunur > -1 && !durum.filtre;
  durum.uyari = null;
  if (gunesFiltresiz) {
    g.restore(); g.fillStyle = '#000'; g.fillRect(0, 0, w, h);
    durum.uyari = 'gz.guvenlik';
    return;
  }

  // Ufuk / kubbe sınırı
  const ufukAlti = alt0 < m.alan / 2 + 0.5;
  // Yıldızlar: istatistiksel arka plan + Gaia (varsa) + parlak yıldız kataloğu
  const jd = G.julyenGunu(zaman), lst = G.yerelYildizZamani(jd, KONUM.boylam);
  const merkez = G.ekvatoralKoordinat(alt0, az0, lst, KONUM.enlem);
  const limit = k.lim - (k.bulut / 100) * 2;
  const yildizCiz = (alt, az, v, renk, ad) => {
    if (v > limit || alt < -1) return;
    const p = P(alt, az); if (!p) return;
    const parlak = Math.min(1, Math.max(0.12, (limit - v) / 6)) * (1 - k.bulut / 140);
    const r = Math.max(0.6, Math.min(4.5, 1.2 + (limit - v) * 0.32)) * (durum.mod === 'kamera' ? 1.15 : 1);
    const [rr, gg, bb] = renk;
    g.fillStyle = `rgba(${rr},${gg},${bb},${parlak})`; g.beginPath(); g.arc(p[0], p[1], r, 0, Math.PI * 2); g.fill();
    if (v < limit - 5) { const gr = g.createRadialGradient(p[0], p[1], 0, p[0], p[1], r * 4); gr.addColorStop(0, `rgba(${rr},${gg},${bb},${parlak * 0.35})`); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.beginPath(); g.arc(p[0], p[1], r * 4, 0, Math.PI * 2); g.fill(); }
    if (ad && durum.etiket) { g.fillStyle = 'rgba(180,200,230,.7)'; g.font = '11px system-ui'; g.fillText(ad, p[0] + r + 4, p[1] - r - 2); }
  };
  const gaiaAlani = durum.gaia && durum.gaia.alan;
  if (!gunduz) {
    const hucre = m.alan > 3 ? 1 : m.alan > 1 ? 0.5 : 0.2, yaricap = m.alan * 0.75;
    const dec0 = Math.floor((merkez.dec - yaricap) / hucre), dec1 = Math.floor((merkez.dec + yaricap) / hucre);
    for (let j = dec0; j <= dec1; j++) {
      const dc = (j + 0.5) * hucre, cd = Math.max(0.05, Math.cos(dc * D)), raAdim = hucre / cd;
      const yaricapRa = yaricap / cd, i0 = Math.floor((merkez.ra - yaricapRa) / raAdim), i1 = Math.floor((merkez.ra + yaricapRa) / raAdim);
      for (let i = i0; i <= i1; i++) {
        const ra = (i + 0.5) * raAdim, b = Math.abs(galaktikEnlem(ra, dc)), yogunluk = 8 * (0.35 + 2.6 * Math.exp(-b / 12));
        const alanDer = hucre * hucre, mMax = Math.min(limit, 15.5), adet = Math.min(900, Math.round(yogunluk * 10 ** (0.45 * (mMax - 10)) * alanDer));
        const r = rng(hash(i + 7919 * Math.round(1 / raAdim), j));
        for (let s = 0; s < adet; s++) {
          const sra = (i + r()) * raAdim, sdec = (j + r()) * hucre, v = mMax - Math.log10(1 + r() * (10 ** (0.45 * 6) - 1)) / 0.45, bv = 0.2 + r() * 1.2;
          if (gaiaAlani && Math.hypot((sra - gaiaAlani.ra) * Math.cos(gaiaAlani.dec * D), sdec - gaiaAlani.dec) < gaiaAlani.r && v < gaiaAlani.gMax) continue;
          const u = G.ufukKoordinati(sra, sdec, lst, KONUM.enlem); // istatistiksel alan: presesyon ihmal
          yildizCiz(u.alt, u.az, v, G.yildizRengi(bv));
        }
      }
    }
    if (durum.gaia?.kaynaklar) for (const y of durum.gaia.kaynaklar) { const u = ufuk(y.ra, y.dec, zaman); yildizCiz(u.altGorunur, u.az, y.phot_g_mean_mag, G.yildizRengi(y.bp_rp != null ? y.bp_rp * 0.85 - 0.05 : null)); }
  }
  for (const y of YILDIZ.liste) {
    if (Math.abs(y.dec - merkez.dec) > m.alan + 1) continue;
    const u = ufuk(y.ra, y.dec, zaman);
    yildizCiz(u.altGorunur, u.az, y.v, G.yildizRengi(y.bv), m.alan > 3 ? y.ad : null);
  }

  // Derin gök nesneleri
  for (const d of DERIN_GOK) {
    if (d.tur === 'yildiz') continue;
    const u = ufuk(d.ra, d.dec, zaman), p = P(u.altGorunur, u.az); if (!p) continue;
    const boyut = Math.max(d.boyut[0], 0.5) / 60 * olcek; if (Math.hypot(p[0] - cx, p[1] - cy) > R + boyut) continue;
    const yy = yonler(d.ra, d.dec, zaman, alt0, az0), aci = Math.atan2(-yy.kuzey[0], yy.kuzey[1]) * -1 + (d.aci || 0) * D;
    const sonuk = gunduz ? 0.05 : Math.max(0.15, Math.min(1, (limit - (d.kadir ?? 9) + 2) / 6)) * (1 - k.bulut / 110);
    g.save(); g.translate(p[0], p[1]); g.rotate(aci); g.globalAlpha = sonuk * (durum.mod === 'kamera' ? 1 : 0.8);
    const img = dsoGorseli(d), sx = boyut, sy = (Math.max(d.boyut[1], 0.4) / 60) * olcek;
    g.drawImage(img, -sx, -sy, 2 * sx, 2 * sy); g.restore(); g.globalAlpha = 1;
  }

  // Güneş Sistemi
  const gs = k.s;
  for (const id of ['merkur', 'venus', 'mars', 'jupiter', 'saturn', 'uranus', 'neptun', 'ay', 'gunes']) {
    const b = gs[id], p = P(b.altGorunur, b.az); if (!p) continue;
    const r = Math.max(1.6, (b.cap / 3600 / 2) * olcek); if (Math.hypot(p[0] - cx, p[1] - cy) > R + r * 2.4 + 30 * olcek / 60) continue;
    const yy = yonler(b.raJ2000 ?? b.ra, b.decJ2000 ?? b.dec, zaman, alt0, az0);
    const gunesYon = (() => { const dA = (gs.gunes.az - b.az) * D, h = gs.gunes.altGorunur * D, h0 = b.altGorunur * D; return Math.atan2(-(Math.cos(h0) * Math.sin(h) - Math.sin(h0) * Math.cos(h) * Math.cos(dA)), Math.cos(h) * Math.sin(dA)); })();
    g.save(); g.translate(p[0], p[1]);
    if (id === 'gunes') {
      const gr = g.createRadialGradient(0, 0, r * 0.2, 0, 0, r); gr.addColorStop(0, '#ff9b5a'); gr.addColorStop(0.9, '#d8461f'); gr.addColorStop(1, '#7c1a08');
      g.fillStyle = gr; g.beginPath(); g.arc(0, 0, r, 0, Math.PI * 2); g.fill();
      const rr = rng(7); for (let i = 0; i < 18; i++) { const a = rr() * Math.PI * 2; g.fillStyle = 'rgba(255,110,60,.55)'; g.beginPath(); g.ellipse(Math.cos(a) * r * 1.02, Math.sin(a) * r * 1.02, r * 0.05, r * (0.03 + rr() * 0.07), a, 0, Math.PI * 2); g.fill(); }
      g.fillStyle = 'rgba(40,6,2,.8)'; for (const [x, y, s] of [[-0.3, -0.2, 0.04], [-0.24, -0.16, 0.025], [0.35, 0.28, 0.035]]) { g.beginPath(); g.arc(x * r, y * r, s * r, 0, Math.PI * 2); g.fill(); }
    } else if (r < 3) {
      g.fillStyle = '#fffbe8'; g.beginPath(); g.arc(0, 0, Math.max(1.4, 3 - b.kadir * 0.6), 0, Math.PI * 2); g.fill();
    } else {
      const surface = id === 'ay' ? aySathi() : gezegenSathi(id);
      const kutupAci = Math.atan2(yy.kuzey[0], yy.kuzey[1]);
      if (id === 'saturn') halka(g, r, b.halkaEgimi ?? 20, kutupAci, true);
      g.save(); g.rotate(kutupAci); g.beginPath(); g.arc(0, 0, r, 0, Math.PI * 2); g.clip(); g.drawImage(surface, -r, -r, 2 * r, 2 * r);
      const kenar = g.createRadialGradient(0, 0, r * 0.6, 0, 0, r); kenar.addColorStop(0, 'rgba(0,0,0,0)'); kenar.addColorStop(1, 'rgba(0,0,0,.35)'); g.fillStyle = kenar; g.fillRect(-r, -r, 2 * r, 2 * r);
      g.restore();
      const aydinlik = b.aydinlik ?? 1;
      if (aydinlik < 0.995) faz(g, r, aydinlik, gunesYon);
      if (id === 'saturn') halka(g, r, b.halkaEgimi ?? 20, kutupAci, false);
      if (id === 'jupiter') {
        const kuz = yy.kuzey, bati = [-yy.dogu[0], -yy.dogu[1]];
        for (const u of G.galileUydulari(jd)) {
          const x = (u.X * bati[0] + u.Y * kuz[0]) * r, y = -(u.X * bati[1] + u.Y * kuz[1]) * r;
          if (!u.onde && Math.hypot(x, y) < r) continue;
          g.fillStyle = '#f4f0e6'; g.beginPath(); g.arc(x, y, Math.max(1.2, r * 0.035), 0, Math.PI * 2); g.fill();
          if (durum.etiket || m.alan < 0.5) { g.fillStyle = 'rgba(200,210,230,.8)'; g.font = '11px system-ui'; g.fillText(u.ad, x + 4, y - 5); }
        }
      }
    }
    g.restore();
  }

  // EHT görselleştirmesi (M87 / Sgr A*)
  const hedef = durum.hedef ? hedefBul(durum.hedef, zaman) : null;
  if (durum.eht && hedef && (hedef.id === 'M87' || hedef.id === 'SGRA')) {
    const s = Math.min(160, R * 0.55); g.drawImage(ehtGorsellestirmesi(), cx + R * 0.15, cy - R * 0.85, s, s);
    g.strokeStyle = 'rgba(255,255,255,.5)'; g.strokeRect(cx + R * 0.15, cy - R * 0.85, s, s);
    g.fillStyle = '#ffd9b3'; g.font = '11px system-ui'; g.fillText(t('gz.ehtEtiket'), cx + R * 0.15, cy - R * 0.85 + s + 14);
  }

  // Ufuk ve kubbe sınırı
  if (ufukAlti) {
    const yUfuk = cy + alt0 * olcek;
    g.fillStyle = gunduz ? '#3a4636' : '#07090b'; g.fillRect(0, yUfuk, w, h - yUfuk);
    if (alt0 < 5 && durum.tip === 'ana') { g.fillStyle = 'rgba(180,180,180,.12)'; g.fillRect(0, cy + (alt0 - 5) * olcek, w, 5 * olcek); }
  }

  // Bulutlar (Open-Meteo bulutluluğu, yalnızca "şimdi" modunda)
  if (k.bulut > 3) {
    const t = performance.now() / 1000, r = rng(11);
    for (let i = 0; i < 26; i++) {
      const x = ((r() * w * 1.6 + t * (6 + k.ruzgar)) % (w * 1.6)) - w * 0.3, y = r() * h, s = (0.2 + r() * 0.5) * w;
      const gr = g.createRadialGradient(x, y, 0, x, y, s), op = (k.bulut / 100) * (gunduz ? 0.55 : 0.4);
      gr.addColorStop(0, gunduz ? `rgba(235,238,242,${op})` : `rgba(40,44,52,${op})`); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(x - s, y - s, 2 * s, 2 * s);
    }
  }
  g.restore();
  // Yoğun bulut: gözlem yapılamadığını açıkça bildir
  if (k.bulut >= 85 && !gunduz) {
    g.fillStyle = 'rgba(10,14,22,.72)'; g.fillRect(cx - 230, cy - 46, 460, 92);
    g.fillStyle = '#ffd98a'; g.font = '600 15px system-ui'; g.textAlign = 'center';
    g.fillText(t('gz.bulutlu', { n: k.bulut }), cx, cy - 12);
    g.fillStyle = '#c2cce0'; g.font = '12.5px system-ui';
    g.fillText(t('gz.bulutluIpucu'), cx, cy + 14);
    g.textAlign = 'start';
  }

  // Göz merceği kenarı ve artı işareti
  g.strokeStyle = 'rgba(255,255,255,.08)'; g.lineWidth = 2; g.beginPath(); g.arc(cx, cy, R, 0, Math.PI * 2); g.stroke();
  if (durum.mod === 'kamera' || durum.arti !== false) {
    g.strokeStyle = durum.kirmizi ? 'rgba(255,60,60,.35)' : 'rgba(150,200,255,.28)'; g.lineWidth = 1;
    g.beginPath(); g.moveTo(cx - R, cy); g.lineTo(cx - 12, cy); g.moveTo(cx + 12, cy); g.lineTo(cx + R, cy); g.moveTo(cx, cy - R); g.lineTo(cx, cy - 12); g.moveTo(cx, cy + 12); g.lineTo(cx, cy + R); g.stroke();
  }
  // Odak ve görüş (seeing) bulanıklığı CSS filtresiyle uygulanır
  const odakHata = Math.abs(durum.odak - durum.idealOdak), seeing = Math.min(3, (k.ruzgar / 25) * (m.buyutme / 150));
  tuval.style.filter = `blur(${Math.min(9, odakHata * 0.09 * Math.max(1, m.buyutme / 60) + seeing).toFixed(2)}px)${durum.kirmizi ? ' sepia(1) saturate(6) hue-rotate(-50deg) brightness(.7)' : ''}`;
}
function faz(g, r, aydinlik, gunesYon) {
  // Karanlık kısım: aydınlanma oranına göre terminatör elipsi
  g.save(); g.rotate(gunesYon);
  g.fillStyle = 'rgba(0,0,0,.93)'; g.beginPath();
  const k = 1 - 2 * aydinlik; // +1: tamamen karanlık, −1: dolunay
  g.arc(0, 0, r + 0.5, Math.PI / 2, (3 * Math.PI) / 2, false);
  g.ellipse(0, 0, Math.abs(k) * r, r + 0.5, 0, (3 * Math.PI) / 2, Math.PI / 2, k < 0);
  g.fill(); g.restore();
}
function halka(g, r, B, kutupAci, arka) {
  // Halka düzlemi kutba dik; B > 0 iken halkanın kuzey yüzü görünür ve güney yarısı önde kalır
  const e = Math.max(0.02, Math.abs(Math.sin(B * D))), on = B >= 0;
  g.save(); g.rotate(kutupAci); g.beginPath();
  if (arka === on) g.rect(-r * 2.5, -r * 2.5, r * 5, r * 2.5); else g.rect(-r * 2.5, 0, r * 5, r * 2.5);
  g.clip(); g.scale(1, e);
  for (const [a, b, renk] of [[1.24, 1.53, 'rgba(200,180,140,.55)'], [1.53, 1.95, 'rgba(230,214,176,.9)'], [2.02, 2.27, 'rgba(205,190,155,.75)']]) {
    g.strokeStyle = renk; g.lineWidth = (b - a) * r; g.beginPath(); g.arc(0, 0, ((a + b) / 2) * r, 0, Math.PI * 2); g.stroke();
  }
  g.restore();
}

// --- Bilgi paneli ---
function bilgiKarti() {
  const z = simdi(), h = durum.hedef ? hedefBul(durum.hedef, z) : null, el = $('#gz-bilgi');
  if (!h) { el.innerHTML = `<p class="soluk">${t('gz.hedefSecin')}</p>`; return; }
  const fiz = G.GEZEGEN_FIZIK[h.id], d = DERIN_GOK.find((x) => x.id === h.id);
  const satir = (a, b) => `<div class="gz-s"><span>${a}</span><b>${b}</b></div>`;
  let ek = '';
  if (h.tur === 'gezegen' || h.tur === 'ay' || h.tur === 'gunes') {
    ek += satir(t('u.ortak.acisalCap'), G.acisalBoyut(h.cap)) + (h.kadir != null ? satir(t('u.ortak.parlaklik'), t('u.gp.kadirYaklasik', { m: sayi(h.kadir, 1) })) : '');
    if (h.uzaklikAU) ek += satir(t('u.ortak.uzaklik'), `${sayi(h.uzaklikAU, 3)} ${t('u.ortak.ab')}`); if (h.uzaklikKm) ek += satir(t('u.ortak.uzaklik'), `${sayi(h.uzaklikKm, 0)} km`);
    if (h.aydinlik != null && h.id !== 'gunes') ek += satir(t('u.ortak.aydinlanma'), `%${sayi(h.aydinlik * 100, 0)}${h.id === 'ay' ? ` · ${t(h.buyuyen ? 'gz.buyuyen' : 'gz.kuculen')}` : ''}`);
    if (h.halkaEgimi != null) ek += satir(t('u.gp.halkaEgimi'), `${sayi(h.halkaEgimi, 1)}°`);
    if (fiz) ek += satir(t('u.gp.ekvatorCapi'), `${sayi(fiz.cap, 0)} km`) + (fiz.yorunge ? satir(t('u.ortak.yorungeDonemi'), t('u.gp.gun', { n: sayi(fiz.yorunge, 1) })) : '');
  } else {
    if (h.kadir != null) ek += satir(t('u.ortak.parlaklik'), `${sayi(h.kadir, 1)} V`);
    if (d?.boyut?.[0]) ek += satir(t('u.ortak.gorunurBoyut'), `${d.boyut[0]}′ × ${d.boyut[1]}′`);
    if (d?.uzaklik) ek += satir(t('u.ortak.uzaklik'), esc(yerelAlan(d, 'uzaklik')));
    if (d?.kutle) ek += satir(t('u.gp.kutle'), esc(yerelAlan(d, 'kutle')));
    if (h.sp) ek += satir(t('u.ortak.tayf'), esc(h.sp));
    if (h.plx) ek += satir(t('u.ortak.uzaklik'), t('gz.isikYiliParalaks', { n: sayi((1000 / h.plx) * 3.2616, 0) }));
  }
  const g2 = !h.alt || h.alt < 0 ? `<div class="gz-uyari">${t('gz.ufukAltinda')}</div>` : '';
  el.innerHTML = `<h3>${esc(h.ad)}</h3><div class="gz-tur">${esc(h.grup ?? '')}</div>${g2}
    ${satir('RA (J2000)', G.saatAcisi(h.raJ2000))}${satir('Dek (J2000)', G.derece(h.decJ2000))}
    ${satir(t('u.ortak.yukseklik'), `${sayi(h.alt, 1)}°`)}${satir(t('u.ortak.azimut'), `${sayi(h.az, 1)}° ${t(`yon.${G.yonAdi(h.az)}`)}`)}${ek}
    ${d?.aciklama ? `<p>${esc(yerelAlan(d, 'aciklama'))}</p>` : ''}
    <div class="gz-kaynak">${rozet('hesap', h.tur === 'gezegen' || h.tur === 'ay' || h.tur === 'gunes' ? t('u.gp.yontem') : t('gz.katalogPresesyon'))}${d?.kaynak ? `<small>${t('u.nt.kaynak')}: ${esc(d.kaynak)}${d.bibcode ? ` · <a href="${adsBaglantisi(d.bibcode)}" target="_blank" rel="noopener">ADS</a>` : ''}</small>` : ''}</div>
    ${d || h.tur === 'yildiz' ? `<button type="button" id="gz-simbad" class="gz-kucuk">${t('gz.simbadDogrula')}</button><div id="gz-simbad-sonuc"></div>` : ''}`;
  el.querySelector('#gz-simbad')?.addEventListener('click', async () => {
    const s = el.querySelector('#gz-simbad-sonuc'); s.innerHTML = `<small>${t('gz.sorgulaniyor')}</small>`;
    try {
      const j = await api(`/api/gok/simbad?ad=${encodeURIComponent(d?.simbad ?? h.id.slice(2))}`);
      if (!j.bulundu) { s.innerHTML = `<small>${t('gz.simbadYok')}</small>`; return; }
      const n = j.nesne, fark = Math.hypot(((n.ra - h.raJ2000 + 540) % 360 - 180) * Math.cos(n.dec * D), n.dec - h.decJ2000) * 60;
      s.innerHTML = `${rozet('gercek', 'SIMBAD')}<small>${esc(n.main_id.replace(/\s+/g, ' '))} · ${esc(n.tur_aciklama ?? n.otype)} · V ${sayi(n.vmag, 2)} · ${t('gz.katalogFarki', { f: sayi(fark, 2), n: n.nbref })}</small>`;
      ilerleme('arama', { hedef: durum.hedef });
    } catch (e) { s.innerHTML = `<small class="hata">${esc(e.message)}</small>`; }
  });
}

function hudGuncelle(zaman) {
  const m = mercek(), k = kosullar(zaman), tel = TELESKOPLAR[durum.tip], h = durum.hedef ? hedefBul(durum.hedef, zaman) : null;
  const eq = G.ekvatoralKoordinat(TELESKOP.alt, TELESKOP.az, G.yerelYildizZamani(G.julyenGunu(zaman), KONUM.boylam), KONUM.enlem);
  $('#gz-hedef-ad').textContent = h ? h.ad : t('gz.serbest');
  $('#gz-teleskop').textContent = `${yerelAlan(tel, 'ad')} · ${tel.aciklik} mm`;
  $('#gz-koord').innerHTML = `RA ${G.saatAcisi(eq.ra, 0)} · Dec ${G.derece(eq.dec)} <span>(${t('gz.tarihEkinoksu')})</span><br>${t('gz.yukKisa')} ${sayi(TELESKOP.alt, 2)}° · Az. ${sayi(TELESKOP.az, 2)}° ${t(`yon.${G.yonAdi(TELESKOP.az)}`)}${TELESKOP.hareket ? ` · <em>${t('gozlemevi.donuyor')}…</em>` : TELESKOP.takip ? ` · <em>${t('gozlemevi.takipte')}</em>` : ''}`;
  $('#gz-optik').innerHTML = `${esc(m.ad)} · ${m.buyutme}× · ${t('gz.gorusAlani')} ${G.acisalBoyut(m.alan * 3600)} · ${t('gz.sinirKadir')} ≈ ${sayi(k.lim, 1)}`;
  $('#gz-zaman').textContent = `${zaman.toLocaleString(yerelBicim(), { dateStyle: 'medium', timeStyle: 'short' })}${ZAMAN.mod === 'ozel' ? ` (${t('gz.secilenZaman')})` : ''}`;
  $('#gz-konum').textContent = `${konumAdi()} · ${sayi(KONUM.enlem, 3)}° ${t('yon.K')}, ${sayi(KONUM.boylam, 3)}° ${t('yon.D')}`;
  const hava = k.gercekHava ? `${rozet('gercek', 'Open-Meteo')} ${t('gz.havaOzet', { b: k.bulut, s: sayi(durum.hava.anlik.temperature_2m, 1), n: durum.hava.anlik.relative_humidity_2m, r: sayi(k.ruzgar, 0) })}`
    : ZAMAN.mod === 'ozel' ? `${rozet('sim')} ${t('gz.havaYokOzel')}` : durum.havaHata ? `${rozet('hata')} ${t('gz.havaAlinamadi')}` : t('gz.havaYukleniyor');
  $('#gz-hava').innerHTML = `${t(`karanlik.${k.karanlik.seviye}`)} (${t('gok.gunes')} ${sayi(k.gunesAlt, 1)}°) · ${hava}`;
  const yildizKaynak = durum.gaia?.kaynaklar ? `${rozet('gercek', 'ESA Gaia DR3')} ${t('gz.yildizSayisi', { n: durum.gaia.kaynaklar.length })}` : durum.gaiaYukleniyor ? t('gz.gaiaYukleniyor') : `${rozet('sim')} ${t('gz.istatistiksel')}`;
  $('#gz-veri').innerHTML = `${t('gz.yildizlar')}: ${YILDIZ.gercek ? rozet('gercek', 'SIMBAD') : rozet('sim', t('u.yk.yedekListe'))} ${t('gz.parlak')} + ${yildizKaynak} · ${t('gz.konumlar')}: ${rozet('hesap')} · ${t('gz.yuzeyler')}: ${rozet('temsili')}`;
  const o = durum.oturum;
  $('#gz-sure').textContent = o ? new Date((Date.now() - o.bas)).toISOString().slice(11, 19) : '00:00:00';
  $('#gz-basla').textContent = t(o ? 'gz.bitir' : 'gz.baslat');
  $('#gz-basla').classList.toggle('aktif', !!o);
  $('#gz-odak-deger').textContent = durum.odak.toFixed(0);
  $('#gz-uyari').hidden = !durum.uyari; if (durum.uyari) $('#gz-uyari').textContent = t(durum.uyari);
  $('#gz-filtre').checked = !!durum.filtre;
  // Gözlem süresi dolunca görev ilerlemesi
  if (o && !o.bildirildi && Date.now() - o.bas > 5000 && h && h.alt > 0 && durum.hedef === o.hedef) { o.bildirildi = true; ilerleme('gozlem', { hedef: o.hedef }); }
}

// Gaia DR3 alanı: hedefe yönelince arka planda yüklenir
async function gaiaYukle() {
  const h = durum.hedef ? hedefBul(durum.hedef) : null, m = mercek();
  if (!h || h.tur === 'gezegen' || h.tur === 'ay' || h.tur === 'gunes' || m.alan > 6) return;
  const r = Math.min(1.5, Math.max(0.1, m.alan * 0.75)), gMax = m.alan > 2 ? 10.5 : m.alan > 0.8 ? 13.5 : 16;
  const anahtar = `${h.raJ2000.toFixed(3)}:${h.decJ2000.toFixed(3)}:${r}:${gMax}`;
  if (durum.gaia?.anahtar === anahtar || durum.gaiaYukleniyor === anahtar) return;
  durum.gaiaYukleniyor = anahtar;
  try {
    const j = await api(`/api/gok/gaia?ra=${h.raJ2000}&dec=${h.decJ2000}&r=${r}&limit=2000&gmax=${gMax}`);
    if (durum.gaiaYukleniyor === anahtar) durum.gaia = { anahtar, kaynaklar: j.kaynaklar, alan: { ra: h.raJ2000, dec: h.decJ2000, r, gMax } };
  } catch (e) { durum.gaiaHata = e.message; }
  if (durum.gaiaYukleniyor === anahtar) durum.gaiaYukleniyor = null;
}

function hedefSec(id) {
  durum.hedef = id || null; durum.eht = false;
  const h = id ? hedefBul(id) : null;
  $('#gz-eht').hidden = !(id === 'M87' || id === 'SGRA');
  if (h) {
    if (h.alt < (durum.tip === 'ana' ? 5 : 0)) { OFIS.bildirim(t('gz.hedefUfukAltinda', { ad: h.ad, alt: sayi(h.alt, 1) })); TELESKOP.takip = null; }
    else { TELESKOP.takip = id; teleskopYonelt(h.az, h.alt); }
    if (h.tur === 'gunes' && !durum.filtre) OFIS.bildirim(t('u.kt.filtreGerek'));
  }
  durum.idealOdak = 35 + Math.random() * 30;
  $('#gz-hedef').value = id ?? '';
  bilgiKarti(); gaiaYukle();
}

async function kaydet() {
  const z = simdi(), h = durum.hedef ? hedefBul(durum.hedef, z) : null, m = mercek(), k = kosullar(z);
  const kucuk = document.createElement('canvas'); kucuk.width = kucuk.height = 320;
  const kg = kucuk.getContext('2d'); kg.filter = tuval.style.filter.replace(/blur\(([\d.]+)px\)/, (_, b) => `blur(${(b * 320) / tuval.clientWidth}px)`);
  const s = Math.min(tuval.width, tuval.height); kg.drawImage(tuval, (tuval.width - s) / 2, (tuval.height - s) / 2, s, s, 0, 0, 320, 320);
  const eq = G.ekvatoralKoordinat(TELESKOP.alt, TELESKOP.az, G.yerelYildizZamani(G.julyenGunu(z), KONUM.boylam), KONUM.enlem);
  const kayit = {
    hedef: h?.ad ?? t('gz.serbestAlan'), hedefId: durum.hedef, teleskop: yerelAlan(TELESKOPLAR[durum.tip], 'ad'), ra: eq.ra, dec: eq.dec, az: TELESKOP.az, alt: TELESKOP.alt,
    buyutme: m.buyutme, gorusAlani: m.alan, odak: Math.round(durum.odak), sure: durum.oturum ? Math.round((Date.now() - durum.oturum.bas) / 1000) : 0,
    gozlemZamani: z.toISOString(), konum: konumAdi(), kosullar: t('gz.kosulOzet', { k: t(`karanlik.${k.karanlik.seviye}`), b: k.bulut, kaynak: k.gercekHava ? 'Open-Meteo' : t('gz.varsayilan'), o: Math.abs(durum.odak - durum.idealOdak).toFixed(0) }),
    not: $('#gz-not').value.trim(), gorsel: kucuk.toDataURL('image/jpeg', 0.72),
  };
  try {
    await defterIslem({ islem: 'gozlem-kaydet', kayit });
    $('#gz-not').value = '';
    OFIS.bildirim(t('gz.kaydedildi', { ad: kayit.hedef }), 'gozlem');
    ilerleme('kayit', { hedef: durum.hedef });
  } catch (e) { OFIS.bildirim(t('gz.kayitBasarisiz', { h: e.message }), 'hata'); }
}

// --- Arayüz ---
export function gozlemKur(ust) {
  kok = document.createElement('div'); kok.id = 'gozlem'; kok.hidden = true; kok.setAttribute('role', 'dialog'); kok.setAttribute('data-i18n-aria', 'gz.baslikAria');
  kok.innerHTML = `
  <div class="gz-sahne"><canvas id="gz-tuval"></canvas>
    <div class="gz-ust"><div><b id="gz-hedef-ad">—</b><span id="gz-teleskop"></span></div><div id="gz-koord"></div></div>
    <div class="gz-alt"><div id="gz-optik"></div><div id="gz-zaman"></div><div id="gz-konum"></div><div id="gz-hava"></div><div id="gz-veri"></div></div>
    <div id="gz-uyari" class="gz-guvenlik" hidden></div>
    <div id="gz-kubbe" class="gz-kubbe" data-i18n-title="gz.kubbeKamerasi"><span data-i18n="gz.kubbeKamerasi"></span></div>
  </div>
  <aside class="gz-panel">
    <div class="gz-baslik"><h2 data-i18n="gz.kontrol"></h2><div class="gz-baslik-dugmeler"><button type="button" id="gz-tam" class="gz-kapat" data-i18n-title="kabuk.tamEkran" data-i18n-aria="kabuk.tamEkran">⛶</button><button type="button" id="gz-kapat" class="gz-kapat" data-i18n-aria="gz.cikAria"><span data-i18n="gz.cik"></span> <kbd>Esc</kbd></button></div></div>
    <label class="gz-alan"><span data-i18n="gz.hedefGokCismi"></span><select id="gz-hedef"></select></label>
    <div class="gz-izgara">
      <div class="gz-ok"><button data-y="0,1" data-i18n-aria="gz.yukari">▲</button><button data-y="-1,0" data-i18n-aria="gz.sola">◀</button><button data-y="0,0" id="gz-takip" data-i18n-title="gz.takip">●</button><button data-y="1,0" data-i18n-aria="gz.saga">▶</button><button data-y="0,-1" data-i18n-aria="gz.asagi">▼</button></div>
      <div class="gz-sayilar"><label><span data-i18n="gz.azimutDer"></span><input id="gz-az" type="number" step="0.1" min="0" max="360"></label><label><span data-i18n="gz.yukseklikDer"></span><input id="gz-alt" type="number" step="0.1" min="0" max="90"></label><button type="button" id="gz-git" data-i18n="gz.yonel"></button></div>
    </div>
    <label class="gz-alan"><span data-i18n="gz.yakinlastirma"></span><div class="gz-satir"><button type="button" id="gz-uzak" data-i18n-aria="gz.uzaklastir">−</button><select id="gz-mercek"></select><button type="button" id="gz-yakin" data-i18n-aria="gz.yakinlastir">+</button></div></label>
    <label class="gz-alan"><span data-i18n="gz.odak"></span> <span id="gz-odak-deger"></span><div class="gz-satir"><input id="gz-odak" type="range" min="0" max="100" step="0.5"><button type="button" id="gz-oto" data-i18n="gz.otomatik"></button></div></label>
    <div class="gz-secenek">
      <label><input type="checkbox" id="gz-kamera"> <span data-i18n="gz.kamera"></span></label>
      <label><input type="checkbox" id="gz-filtre"> <span data-i18n="gz.filtre"></span></label>
      <label><input type="checkbox" id="gz-etiket"> <span data-i18n="gz.etiketler"></span></label>
      <label><input type="checkbox" id="gz-kirmizi"> <span data-i18n="gz.kirmizi"></span></label>
      <label id="gz-eht" hidden><input type="checkbox" id="gz-eht-k"> <span data-i18n="gz.eht"></span></label>
    </div>
    <label class="gz-alan"><span data-i18n="gz.gozlemZamani"></span><div class="gz-satir"><select id="gz-zmod"><option value="simdi" data-i18n="gz.simdi"></option><option value="ozel" data-i18n="gz.secilenZamanSecenek"></option></select><input id="gz-ztarih" type="datetime-local"></div></label>
    <div class="gz-oturum"><button type="button" id="gz-basla" class="gz-birincil" data-i18n="gz.baslat"></button><span><span data-i18n="gz.sure"></span> <b id="gz-sure">00:00:00</b></span></div>
    <textarea id="gz-not" maxlength="2000" data-i18n-placeholder="gz.notYerTutucu"></textarea>
    <button type="button" id="gz-kaydet" class="gz-kaydet" data-i18n="gz.kaydet"></button>
    <div id="gz-bilgi" class="gz-bilgi"></div>
  </aside>`;
  uygula(kok);
  ust.appendChild(kok);
  tuval = $('#gz-tuval'); g = tuval.getContext('2d');

  $('#gz-kapat').onclick = () => gozlemKapat();
  const sel = $('#gz-hedef');
  const doldur = () => { const gruplar = {}; for (const h of hedefListesi()) (gruplar[h.grup] ??= []).push(h); sel.innerHTML = `<option value="">— ${t('gz.serbest')} —</option>${Object.entries(gruplar).map(([gr, l]) => `<optgroup label="${esc(gr)}">${l.map((h) => `<option value="${esc(h.id)}">${esc(h.ad)}</option>`).join('')}</optgroup>`).join('')}`; sel.value = durum.hedef ?? ''; };
  doldur(); dinle('yildizlar', doldur);
  // Dil değişince listeler ve bilgi kartı yeniden kurulur
  dilDinle(() => { doldur(); durum.mercekDoldur?.(); if (durum.acik) bilgiKarti(); });
  $('#gz-tam').onclick = () => (document.fullscreenElement ? document.exitFullscreen().catch(() => {}) : kok.requestFullscreen().catch(() => {}));
  sel.onchange = () => hedefSec(sel.value);
  const elle = (daz, dalt) => { const m = mercek(); TELESKOP.takip = null; teleskopYonelt(TELESKOP.hedefAz + daz * m.alan * 0.25, TELESKOP.hedefAlt + dalt * m.alan * 0.25); };
  for (const b of kok.querySelectorAll('.gz-ok button')) b.onclick = () => { const [x, y] = b.dataset.y.split(',').map(Number); if (!x && !y) { if (durum.hedef) hedefSec(durum.hedef); else TELESKOP.takip = null; } else elle(x, y); };
  $('#gz-git').onclick = () => { TELESKOP.takip = null; durum.hedef = null; $('#gz-hedef').value = ''; teleskopYonelt(Number($('#gz-az').value) || 0, Number($('#gz-alt').value) || 45); bilgiKarti(); };
  const merSel = $('#gz-mercek');
  const mercekDoldur = () => { merSel.innerHTML = mercekler().map((m, i) => `<option value="${i}">${esc(m.ad)} — ${m.buyutme}×</option>`).join(''); merSel.value = durum.mercek; };
  mercekDoldur(); durum.mercekDoldur = mercekDoldur;
  merSel.onchange = () => { durum.mercek = Number(merSel.value); gaiaYukle(); };
  $('#gz-yakin').onclick = () => { durum.mercek = Math.min(mercekler().length - 1, durum.mercek + 1); merSel.value = durum.mercek; gaiaYukle(); };
  $('#gz-uzak').onclick = () => { durum.mercek = Math.max(0, durum.mercek - 1); merSel.value = durum.mercek; gaiaYukle(); };
  const odak = $('#gz-odak'); odak.oninput = () => { durum.odak = Number(odak.value); };
  $('#gz-oto').onclick = () => { const bas = durum.odak, son = durum.idealOdak, t0 = performance.now(); const adim = () => { const f = Math.min(1, (performance.now() - t0) / 1200); durum.odak = bas + (son - bas) * (1 - (1 - f) ** 3); odak.value = durum.odak; if (f < 1) requestAnimationFrame(adim); }; adim(); };
  $('#gz-kamera').onchange = (e) => { durum.mod = e.target.checked ? 'kamera' : 'goz'; };
  $('#gz-filtre').onchange = (e) => { durum.filtre = e.target.checked; TELESKOP.filtre = durum.filtre; };
  $('#gz-etiket').onchange = (e) => { durum.etiket = e.target.checked; };
  $('#gz-kirmizi').onchange = (e) => { durum.kirmizi = e.target.checked; kok.classList.toggle('kirmizi', durum.kirmizi); };
  $('#gz-eht-k').onchange = (e) => { durum.eht = e.target.checked; };
  const zmod = $('#gz-zmod'), ztar = $('#gz-ztarih');
  const yerel = (t) => new Date(t.getTime() - t.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
  ztar.value = yerel(new Date());
  const zamanUygula = () => { ZAMAN.mod = zmod.value; ZAMAN.ozel = zmod.value === 'ozel' && ztar.value ? new Date(ztar.value) : null; ztar.disabled = zmod.value !== 'ozel'; if (durum.hedef) hedefSec(durum.hedef); bilgiKarti(); };
  zmod.onchange = zamanUygula; ztar.onchange = zamanUygula; ztar.disabled = true;
  $('#gz-basla').onclick = () => {
    if (durum.oturum) { const s = Math.round((Date.now() - durum.oturum.bas) / 1000); OFIS.bildirim(t('gz.gozlemBitti', { dk: Math.floor(s / 60), sn: s % 60, ad: hedefBul(durum.oturum.hedef)?.ad ?? t('gz.serbestAlan') }), 'gozlem'); durum.oturum = null; }
    else durum.oturum = { bas: Date.now(), hedef: durum.hedef };
  };
  $('#gz-kaydet').onclick = kaydet;
  // Fare / dokunma ile sürükleme ve tekerlekle yakınlaştırma
  tuval.addEventListener('pointerdown', (e) => { durum.surukle = { x: e.clientX, y: e.clientY }; tuval.setPointerCapture(e.pointerId); });
  tuval.addEventListener('pointermove', (e) => {
    if (!durum.surukle) return;
    const m = mercek(), R = Math.min(tuval.clientWidth, tuval.clientHeight) * 0.46, k = m.alan / 2 / R;
    const dx = e.clientX - durum.surukle.x, dy = e.clientY - durum.surukle.y; durum.surukle = { x: e.clientX, y: e.clientY };
    TELESKOP.takip = null; teleskopYonelt(TELESKOP.hedefAz - (dx * k) / Math.max(0.2, Math.cos(TELESKOP.alt * D)), TELESKOP.hedefAlt + dy * k);
  });
  tuval.addEventListener('pointerup', () => { durum.surukle = null; });
  tuval.addEventListener('wheel', (e) => { e.preventDefault(); durum.mercek = Math.max(0, Math.min(mercekler().length - 1, durum.mercek + (e.deltaY < 0 ? 1 : -1))); merSel.value = durum.mercek; }, { passive: false });
  addEventListener('keydown', (e) => {
    if (!durum.acik || e.target.closest('input, textarea, select')) return;
    const k = { ArrowUp: [0, 1], KeyW: [0, 1], ArrowDown: [0, -1], KeyS: [0, -1], ArrowLeft: [-1, 0], KeyA: [-1, 0], ArrowRight: [1, 0], KeyD: [1, 0] }[e.code];
    if (k) { elle(...k); e.preventDefault(); return; }
    if (e.key === '+' || e.code === 'NumpadAdd') $('#gz-yakin').click();
    else if (e.key === '-' || e.code === 'NumpadSubtract') $('#gz-uzak').click();
    else if (e.key === '[') { durum.odak = Math.max(0, durum.odak - 1); odak.value = durum.odak; }
    else if (e.key === ']') { durum.odak = Math.min(100, durum.odak + 1); odak.value = durum.odak; }
    else if (e.code === 'KeyF') $('#gz-oto').click();
    else if (e.code === 'Space') { $('#gz-basla').click(); e.preventDefault(); }
    else if (e.code === 'KeyR') kaydet();
    else if (e.code === 'Escape') gozlemKapat();
  });
  // Hava durumu: açılışta ve 10 dakikada bir
  setInterval(() => { if (durum.acik) havaYukle(); }, 600000);
}
async function havaYukle() { try { durum.hava = await api('/api/gok/hava'); durum.havaHata = null; } catch (e) { durum.havaHata = e.message; } }

function dongu(t) {
  if (!durum.acik) return;
  istek = requestAnimationFrame(dongu);
  const dt = Math.min(0.1, (t - onceki) / 1000 || 0.016); onceki = t;
  const z = simdi();
  ciz(z, dt);
  if (t - durum.son > 250) { durum.son = t; hudGuncelle(z); if (!document.activeElement?.matches?.('#gz-az, #gz-alt')) { $('#gz-az').value = TELESKOP.az.toFixed(1); $('#gz-alt').value = TELESKOP.alt.toFixed(1); } }
}

export function gozlemAc({ tip = 'ana', hedef = null } = {}) {
  ayarlariYukle(); yildizlariYukle();
  durum.tip = TELESKOPLAR[tip] ? tip : 'ana'; TELESKOP.tip = durum.tip; TELESKOP.kontrolde = true;
  durum.mercek = 2; durum.filtre = TELESKOPLAR[durum.tip].gunes ? true : TELESKOP.filtre; durum.mercekDoldur?.();
  durum.acik = true; kok.hidden = false; document.body.classList.add('gozlemde');
  $('#gz-odak').value = durum.odak; $('#gz-filtre').checked = !!durum.filtre;
  havaYukle();
  hedefSec(hedef ?? durum.hedef ?? (TELESKOPLAR[durum.tip].gunes ? 'gunes' : null));
  if (!hedef && !durum.hedef) {
    // Varsayılan: ufkun üstündeki en parlak gezegen ya da Ay
    const s = sistem(), aday = ['ay', 'jupiter', 'saturn', 'venus', 'mars'].map((id) => s[id]).filter((b) => b.altGorunur > 10);
    if (aday[0]) hedefSec(aday[0].id);
  }
  onceki = performance.now(); cancelAnimationFrame(istek); istek = requestAnimationFrame(dongu);
  ilerleme('gozlemModu', {});
}
export function gozlemKapat() {
  if (!durum.acik) return;
  durum.acik = false; kok.hidden = true; document.body.classList.remove('gozlemde'); TELESKOP.kontrolde = false; cancelAnimationFrame(istek);
  if (durum.oturum) { durum.oturum = null; }
  dispatchEvent(new CustomEvent('ofis:gozlemKapandi'));
}
export const gozlemAcik = () => durum.acik;
export const gozlemDurumu = () => ({ acik: durum.acik, hedef: durum.hedef, tip: durum.tip, mercek: mercek(), odak: durum.odak, idealOdak: durum.idealOdak, uyari: durum.uyari, oturum: !!durum.oturum, gaia: durum.gaia?.kaynaklar?.length ?? 0, hava: !!durum.hava, filtre: !!durum.filtre });
export const gozlemHedef = (id) => hedefSec(id);
export const kubbeKameraAlani = () => (durum.acik && durum.tip === 'ana' ? $('#gz-kubbe').getBoundingClientRect() : null);
