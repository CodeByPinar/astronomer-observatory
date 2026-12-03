// Astronomer Observatory — prosedürel araç modelleri.
// Gövde, yan profil ve kesit eğrilerinden yüzey örülerek (loft) üretilir; tekerlek yuvaları,
// camlar, farlar, ızgara, aynalar, kapı çizgileri ve jantlar ayrı parçalardır.
// Parçalar malzemeye göre ayrılır: boya (örnek rengiyle), cam, mat (köşe renkli), metal, lens.
// Eksenler: +x ön, +y yukarı, +z sağ; başlangıç noktası zeminde ve aracın ortasındadır.
import * as THREE from 'three';
import { mergeGeometries, toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';

const PI = Math.PI;
const ss = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const lerp = (a, b, t) => a + (b - a) * t;

// Uçları sabitlenmiş düzgün kübik B-spline
function bspline(P, n) {
  const Q = [P[0], P[0], ...P, P[P.length - 1], P[P.length - 1]], seg = Q.length - 3, out = [];
  for (let i = 0; i < n; i++) {
    const t = (i / (n - 1)) * seg, k = Math.min(seg - 1, Math.floor(t)), f = t - k, f2 = f * f, f3 = f2 * f;
    const b0 = (1 - 3 * f + 3 * f2 - f3) / 6, b1 = (3 * f3 - 6 * f2 + 4) / 6, b2 = (-3 * f3 + 3 * f2 + 3 * f + 1) / 6, b3 = f3 / 6;
    out.push(Q[k].map((_, d) => b0 * Q[k][d] + b1 * Q[k + 1][d] + b2 * Q[k + 2][d] + b3 * Q[k + 3][d]));
  }
  return out;
}
// (x, y) denetim noktalarından y(x) işlevi
function profil(P) {
  const e = bspline(P, 240);
  return (x) => {
    if (x <= e[0][0]) return e[0][1];
    if (x >= e[e.length - 1][0]) return e[e.length - 1][1];
    let a = 0, b = e.length - 1;
    while (b - a > 1) { const m = (a + b) >> 1; if (e[m][0] <= x) a = m; else b = m; }
    return lerp(e[a][1], e[b][1], (x - e[a][0]) / (e[b][0] - e[a][0] || 1));
  };
}

// ------------------------------------------------------------
// Araç tipleri (ölçüler metre)
// ------------------------------------------------------------
// ust: üst siluet · kusak: omuz/kuşak hattı · alt: taban · aks: [arka, ön] teker merkezleri
export const ARAC_TIPLERI = {
  sedan: {
    ad: 'Sedan', L: 4.74, W: 1.85, R: 0.335, G: 0.225, aks: [-1.42, 1.41], tavanOran: 0.7, kose: [0.46, 0.46], us: [4.2, 3.6],
    ust: [[-2.37, 0.6], [-2.36, 0.8], [-2.3, 0.96], [-2.1, 1.02], [-1.72, 1.035], [-1.62, 1.05], [-0.95, 1.4], [-0.55, 1.455], [0.05, 1.45], [0.4, 1.4], [1.0, 1.01], [1.1, 0.975], [1.7, 0.93], [2.05, 0.87], [2.25, 0.81], [2.34, 0.73], [2.368, 0.64], [2.37, 0.5]],
    kusak: [[-2.37, 0.6], [-2.3, 0.86], [-2.0, 0.95], [-1.4, 0.975], [-0.2, 0.95], [0.9, 0.925], [1.2, 0.905], [1.8, 0.86], [2.2, 0.79], [2.37, 0.56]],
    alt: [[-2.37, 0.34], [-2.3, 0.27], [-2.0, 0.2], [2.0, 0.19], [2.3, 0.23], [2.37, 0.27]],
    camlar: [[-0.36, 0.86, 0], [-1.3, -0.44, 0], [-1.72, -1.38, 0]], onCam: [0.42, 1.0], arkaCam: [-1.6, -0.98],
    far: [0.66, 0.76], stop: [0.82, 0.93], izgara: [0.52, 0.635, 0.5], altIzgara: [0.29, 0.4, 0.74], kapilar: [0.9, -0.4, -1.34], ayna: 0.82, jant: 'kol5',
  },
  suv: {
    ad: 'SUV', L: 4.66, W: 1.9, R: 0.37, G: 0.245, aks: [-1.36, 1.38], tavanOran: 0.76, kose: [0.44, 0.4], us: [4.6, 4.6],
    ust: [[-2.33, 0.7], [-2.325, 1.0], [-2.28, 1.24], [-2.1, 1.52], [-1.85, 1.655], [-1.2, 1.7], [-0.2, 1.705], [0.3, 1.66], [0.92, 1.2], [1.02, 1.13], [1.7, 1.1], [2.1, 1.05], [2.25, 0.99], [2.32, 0.88], [2.33, 0.7]],
    kusak: [[-2.33, 0.7], [-2.28, 1.0], [-2.0, 1.1], [-1.3, 1.11], [0.0, 1.08], [0.85, 1.05], [1.2, 1.03], [1.8, 0.99], [2.2, 0.88], [2.33, 0.6]],
    alt: [[-2.33, 0.42], [-2.25, 0.33], [-1.95, 0.25], [1.95, 0.24], [2.25, 0.3], [2.33, 0.34]],
    camlar: [[-0.38, 0.8, 0], [-1.3, -0.46, 0], [-2.02, -1.38, 0]], onCam: [0.36, 0.93], arkaCam: [-2.2, -1.9],
    far: [0.86, 0.96], stop: [1.02, 1.16], izgara: [0.62, 0.83, 0.55], altIzgara: [0.36, 0.5, 0.78], kapilar: [0.84, -0.42, -1.34], ayna: 0.76, jant: 'kol6', kaplama: true, ray: true,
  },
  hatchback: {
    ad: 'Elektrikli hatchback', L: 4.3, W: 1.8, R: 0.33, G: 0.215, aks: [-1.32, 1.34], tavanOran: 0.72, kose: [0.44, 0.4], us: [4.0, 4.0],
    ust: [[-2.15, 0.62], [-2.145, 0.9], [-2.08, 1.06], [-1.86, 1.2], [-1.3, 1.47], [-0.7, 1.535], [0.0, 1.53], [0.42, 1.47], [1.1, 1.02], [1.2, 0.97], [1.7, 0.91], [1.95, 0.85], [2.09, 0.78], [2.145, 0.68], [2.15, 0.52]],
    kusak: [[-2.15, 0.62], [-2.08, 0.9], [-1.8, 1.0], [-1.2, 1.01], [0.0, 0.97], [0.9, 0.93], [1.3, 0.9], [1.8, 0.82], [2.05, 0.7], [2.15, 0.5]],
    alt: [[-2.15, 0.34], [-2.08, 0.27], [-1.8, 0.2], [1.85, 0.19], [2.08, 0.23], [2.15, 0.27]],
    camlar: [[-0.32, 0.92, 0], [-1.22, -0.4, 0]], onCam: [0.46, 1.08], arkaCam: [-1.82, -1.34], tavanCam: [-1.1, 0.3],
    far: [0.66, 0.74], stop: [0.86, 0.94], altIzgara: [0.29, 0.42, 0.72], kapilar: [0.92, -0.36, -1.26], ayna: 0.86, jant: 'aero', elektrikli: true, isikSeridi: true,
  },
  van: {
    ad: 'Hizmet aracı (panelvan)', L: 4.98, W: 1.94, R: 0.345, G: 0.225, aks: [-1.55, 1.62], tavanOran: 0.86, kose: [0.4, 0.28], us: [4.0, 6.0],
    ust: [[-2.49, 0.7], [-2.488, 1.2], [-2.46, 1.72], [-2.36, 1.9], [-2.0, 1.95], [-0.5, 1.96], [0.9, 1.95], [1.25, 1.88], [1.9, 1.2], [1.98, 1.12], [2.25, 1.03], [2.42, 0.92], [2.485, 0.76], [2.49, 0.6]],
    kusak: [[-2.49, 0.7], [-2.45, 1.02], [-2.2, 1.12], [-1.0, 1.13], [0.8, 1.12], [1.6, 1.1], [1.98, 1.06], [2.3, 0.96], [2.45, 0.8], [2.49, 0.6]],
    alt: [[-2.49, 0.4], [-2.42, 0.31], [-2.15, 0.24], [2.15, 0.23], [2.42, 0.28], [2.49, 0.33]],
    camlar: [[0.86, 1.84, 0]], onCam: [1.3, 1.88], far: [0.8, 0.94], stop: [0.9, 1.5, 'dikey'], izgara: [0.56, 0.75, 0.5], altIzgara: [0.34, 0.47, 0.8], kapilar: [1.9, 0.78, -0.6], ayna: 1.78, jant: 'celik', kaplama: true,
  },
  pikap: {
    ad: 'Hizmet aracı (pikap)', L: 5.3, W: 1.92, R: 0.385, G: 0.255, aks: [-1.56, 1.62], tavanOran: 0.78, kose: [0.44, 0.34], us: [4.6, 5.5],
    ust: [[-2.65, 0.74], [-2.648, 1.06], [-2.6, 1.2], [-2.4, 1.235], [-1.2, 1.24], [-0.6, 1.245], [-0.5, 1.3], [-0.38, 1.76], [-0.1, 1.8], [0.55, 1.79], [0.85, 1.72], [1.35, 1.22], [1.45, 1.15], [2.1, 1.1], [2.45, 1.02], [2.61, 0.9], [2.648, 0.78], [2.65, 0.62]],
    kusak: [[-2.65, 0.74], [-2.6, 1.04], [-2.3, 1.14], [-1.0, 1.15], [0.2, 1.13], [1.2, 1.1], [1.6, 1.07], [2.2, 1.02], [2.5, 0.9], [2.65, 0.62]],
    alt: [[-2.65, 0.46], [-2.56, 0.38], [-2.2, 0.3], [2.2, 0.29], [2.55, 0.36], [2.65, 0.4]],
    camlar: [[0.26, 1.28, 0], [-0.44, 0.18, 0]], onCam: [0.9, 1.34], arkaCam: [-0.5, -0.4], far: [0.88, 1.0], stop: [0.9, 1.14, 'dikey'], izgara: [0.62, 0.86, 0.58], altIzgara: [0.4, 0.54, 0.8], kapilar: [1.32, 0.22, -0.52], ayna: 1.24, jant: 'kol6', kaplama: true,
  },
};

const RENK = { lastik: [0.035, 0.035, 0.038], plastik: [0.075, 0.078, 0.082], izgara: [0.02, 0.02, 0.022], davlumbaz: [0.012, 0.012, 0.013], plaka: [0.9, 0.9, 0.88], plakaMavi: [0.05, 0.16, 0.55], plakaYazi: [0.06, 0.06, 0.07], jant: [0.78, 0.8, 0.83], jantKoyu: [0.16, 0.165, 0.175], disk: [0.42, 0.42, 0.44], krom: [0.9, 0.91, 0.93], far: [0.95, 0.97, 1.0], farIc: [0.55, 0.58, 0.62], stop: [0.8, 0.02, 0.02], sinyal: [0.95, 0.5, 0.06], geri: [0.9, 0.9, 0.9] };

function renkle(g, c) { const n = g.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) { a[i * 3] = c[0]; a[i * 3 + 1] = c[1]; a[i * 3 + 2] = c[2]; } g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return g; }
function sade(g) { for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'color'].includes(k)) g.deleteAttribute(k); return g.index ? g.toNonIndexed() : g; }
const kutuG = (w, h, d, x, y, z, c, ry = 0, rz = 0) => { const g = new THREE.BoxGeometry(w, h, d); if (rz) g.rotateZ(rz); if (ry) g.rotateY(ry); g.translate(x, y, z); return renkle(sade(g), c); };

// Yüzey yaması: (s, t) → { p, n } işlevinden ızgara; yüzeyden "kalk" kadar dışarıda
function yama(fn, ns, nt, kalk, c, ayna = false) {
  const poz = [], nor = [], idx = [], P = [];
  for (let j = 0; j <= nt; j++) for (let i = 0; i <= ns; i++) {
    const { p, n } = fn(i / ns, j / nt);
    P.push(p.x + n.x * kalk, p.y + n.y * kalk, p.z + n.z * kalk, n.x, n.y, n.z);
  }
  // Sarım yönü: orta hücrenin geometrik normali verilen normalle aynı yöne bakmalı
  const o = (Math.floor(nt / 2) * (ns + 1) + Math.floor(ns / 2)) * 6, o1 = o + 6, o2 = o + (ns + 1) * 6;
  const e1 = [P[o1] - P[o], P[o1 + 1] - P[o + 1], P[o1 + 2] - P[o + 2]], e2 = [P[o2] - P[o], P[o2 + 1] - P[o + 1], P[o2 + 2] - P[o + 2]];
  const gn = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]];
  const ters = gn[0] * P[o + 3] + gn[1] * P[o + 4] + gn[2] * P[o + 5] < 0;
  const ekle = (isaret0) => {
    const isaret = ters ? -isaret0 : isaret0, zi = isaret0;
    const taban = poz.length / 3;
    for (let k = 0; k < P.length; k += 6) { poz.push(P[k], P[k + 1], P[k + 2] * zi); nor.push(P[k + 3], P[k + 4], P[k + 5] * zi); }
    for (let j = 0; j < nt; j++) for (let i = 0; i < ns; i++) {
      const a = taban + j * (ns + 1) + i, b = a + 1, d = a + ns + 1, e = d + 1;
      if (isaret > 0) idx.push(a, b, d, b, e, d); else idx.push(a, d, b, b, d, e);
    }
  };
  ekle(1); if (ayna) ekle(-1);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(poz, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setIndex(idx);
  return renkle(g.toNonIndexed(), c);
}

// ------------------------------------------------------------
// Tekerlek (eksen z; dış yüz +z)
// ------------------------------------------------------------
function tekerlek(T, dusuk) {
  const R = T.R, G = T.G, mat = [], metal = [];
  if (dusuk) {
    const l = new THREE.CylinderGeometry(R, R, G, 14); l.rotateX(PI / 2); mat.push(renkle(sade(l), RENK.lastik));
    const j = new THREE.CylinderGeometry(R * 0.66, R * 0.66, G + 0.01, 12); j.rotateX(PI / 2); metal.push(renkle(sade(j), T.jant === 'aero' || T.jant === 'celik' ? RENK.jantKoyu : RENK.jant));
    return { mat, metal };
  }
  const rj = R * 0.67, h = G / 2;
  // Lastik kesiti (yarıçap, z): yuvarlatılmış omuzlu
  const pr = [[rj, -h], [R - 0.045, -h], [R - 0.012, -h + 0.02], [R, -h + 0.055], [R, h - 0.055], [R - 0.012, h - 0.02], [R - 0.045, h], [rj, h]];
  const lastik = new THREE.LatheGeometry(pr.map(([r, z]) => new THREE.Vector2(r, z)), 30); lastik.rotateX(PI / 2);
  mat.push(renkle(sade(lastik), RENK.lastik));
  const jr = T.jant === 'aero' || T.jant === 'celik' ? RENK.jantKoyu : RENK.jant;
  // Jant çemberi ve yatağı
  const cember = new THREE.LatheGeometry([[rj + 0.004, h - 0.004], [rj - 0.012, h - 0.012], [rj - 0.02, h - 0.05], [rj - 0.024, -h + 0.02]].map(([r, z]) => new THREE.Vector2(r, z)), 30); cember.rotateX(PI / 2);
  metal.push(renkle(sade(cember), jr));
  const arka = new THREE.CircleGeometry(rj - 0.02, 24); arka.translate(0, 0, -h + 0.03); mat.push(renkle(sade(arka), RENK.davlumbaz));
  const disk = new THREE.CylinderGeometry(rj * 0.72, rj * 0.72, 0.02, 24); disk.rotateX(PI / 2); disk.translate(0, 0, h - 0.085); metal.push(renkle(sade(disk), RENK.disk));
  const gobek = new THREE.CylinderGeometry(0.055, 0.07, 0.05, 16); gobek.rotateX(PI / 2); gobek.translate(0, 0, h - 0.035); metal.push(renkle(sade(gobek), jr));
  if (T.jant === 'aero') {
    const kapak = new THREE.LatheGeometry([[0.05, h - 0.012], [rj * 0.55, h - 0.02], [rj - 0.02, h - 0.03]].map(([r, z]) => new THREE.Vector2(r, z)), 30); kapak.rotateX(PI / 2); metal.push(renkle(sade(kapak), RENK.jantKoyu));
    for (let i = 0; i < 5; i++) { const a = (i / 5) * 2 * PI; const k = new THREE.BoxGeometry(rj * 0.5, 0.05, 0.008); k.translate(rj * 0.6, 0, h - 0.014); k.rotateZ(a); metal.push(renkle(sade(k), RENK.jant)); }
  } else if (T.jant === 'celik') {
    const kapak = new THREE.LatheGeometry([[0.05, h - 0.02], [rj * 0.6, h - 0.035], [rj - 0.02, h - 0.02]].map(([r, z]) => new THREE.Vector2(r, z)), 24); kapak.rotateX(PI / 2); metal.push(renkle(sade(kapak), RENK.jant));
    for (let i = 0; i < 8; i++) { const a = (i / 8) * 2 * PI; const k = new THREE.CylinderGeometry(0.022, 0.022, 0.012, 8); k.rotateX(PI / 2); k.translate(rj * 0.62, 0, h - 0.026); k.rotateZ(a); mat.push(renkle(sade(k), RENK.davlumbaz)); }
  } else {
    const n = T.jant === 'kol6' ? 6 : 5;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * 2 * PI;
      for (const s of [-1, 1]) { const k = new THREE.BoxGeometry(rj - 0.05, 0.028, 0.026); k.translate((rj - 0.05) / 2 + 0.03, 0, 0); k.rotateZ(s * 0.11); k.translate(0, 0, h - 0.03); k.rotateZ(a); metal.push(renkle(sade(k), jr)); }
    }
  }
  return { mat, metal };
}

// ------------------------------------------------------------
// Araç üretimi
// ------------------------------------------------------------
const onbellek = new Map();
export function aracUret(tip, dusuk = false) {
  const anahtar = `${tip}:${dusuk ? 1 : 0}`;
  if (onbellek.has(anahtar)) return onbellek.get(anahtar);
  const T = ARAC_TIPLERI[tip], L2 = T.L / 2, W2 = T.W / 2;
  const fUst = profil(T.ust), fKusak = profil(T.kusak), fAlt = profil(T.alt);
  const NV = dusuk ? 13 : 25;
  // Plan görünümü: uçlarda süper-elips kapanış
  const genislik = (x) => {
    const taban = W2 * (1 - 0.035 * (x / L2) ** 2);
    const on = x > 0, Lc = T.kose[on ? 0 : 1], p = T.us[on ? 0 : 1], t = (Math.abs(x) - (L2 - Lc)) / Lc;
    return t <= 0 ? taban : taban * Math.max(0, 1 - Math.min(1, t) ** p) ** (1 / p);
  };
  const genislikTers = (oran, on) => { const Lc = T.kose[on ? 0 : 1], p = T.us[on ? 0 : 1]; return (on ? 1 : -1) * (L2 - Lc + Lc * (1 - oran ** p) ** (1 / p)); };
  const yw = T.R, Ra = T.R + 0.05;
  // İstasyonlar
  const xs = new Set();
  const adim = dusuk ? 0.2 : 0.085;
  for (let x = -L2 + T.kose[1]; x <= L2 - T.kose[0] + 1e-6; x += adim) xs.add(+x.toFixed(4));
  const tl = dusuk ? [0, 0.3, 0.6, 0.82, 0.94, 0.985, 1] : [0, 0.14, 0.28, 0.42, 0.55, 0.66, 0.76, 0.84, 0.9, 0.94, 0.968, 0.985, 0.995, 1];
  for (const t of tl) { xs.add(+(L2 - T.kose[0] + t * T.kose[0]).toFixed(4)); xs.add(+(-L2 + T.kose[1] - t * T.kose[1]).toFixed(4)); }
  const yuva = [];
  for (const xw of T.aks) {
    const yb = fAlt(xw), dm = Math.sqrt(Ra * Ra - (yw - yb) ** 2);
    yuva.push({ xw, dm });
    const n = dusuk ? 6 : 16;
    for (let i = 0; i <= n; i++) xs.add(+(xw - dm + (2 * dm * i) / n).toFixed(4));
    xs.add(+(xw - dm - 0.02).toFixed(4)); xs.add(+(xw + dm + 0.02).toFixed(4));
  }
  const X = [...xs].sort((a, b) => a - b).filter((x, i, a) => i === 0 || x - a[i - 1] > 0.004);
  // Kesit (yarım): tabandan tavana
  const kesit = (x) => {
    const w = genislik(x), yb = fAlt(x), yt = Math.max(fUst(x), yb + 0.02), ys = Math.min(Math.max(fKusak(x), yb + 0.01), yt - 0.012), hg = yt - ys;
    const g = ss(0.05, 0.24, hg), wr = w * T.tavanOran, cr = 0.012 + 0.022 * g, hs = ys - yb;
    const c = [[0, yb], [0.5 * w, yb], [0.86 * w, yb], [0.985 * w, yb + Math.min(0.06, hs * 0.2)], [1.0 * w, yb + hs * 0.45], [1.0 * w, yb + hs * 0.82], [0.975 * w, ys],
      [lerp(0.94 * w, 0.925 * w, g), lerp(ys + hg * 0.55, ys + 0.045, g)],
      [lerp(0.86 * w, wr + 0.04, g), lerp(yt, yt - 0.09, g)],
      [lerp(0.62 * w, wr - 0.05, g), lerp(yt + cr * 0.6, yt - 0.012, g)],
      [lerp(0.3 * w, 0.5 * wr, g), yt + cr], [0, yt + cr]];
    const e = bspline(c, NV);
    for (const y of yuva) {
      const dx = Math.abs(x - y.xw); if (dx >= y.dm) continue;
      const ya = yw + Math.sqrt(Ra * Ra - dx * dx), zi = w - 0.3;
      for (const p of e) if (p[0] > zi && p[1] < ya) p[1] = ya;
    }
    return e;
  };
  const IZ = X.map((x) => kesit(x).map(([z, y]) => new THREE.Vector3(x, y, z)));
  const NI = X.length;
  // Izgara normalleri (yama yerleşimi için)
  const NR = IZ.map((s, i) => s.map((p, j) => {
    const a = IZ[Math.min(NI - 1, i + 1)][j].clone().sub(IZ[Math.max(0, i - 1)][j]), b = s[Math.min(NV - 1, j + 1)].clone().sub(s[Math.max(0, j - 1)]);
    const n = a.cross(b); if (n.lengthSq() < 1e-12) n.set(Math.sign(X[i]) || 1, 0, 0); return n.normalize();
  }));
  // Gövde ağı: tam halka (yarım + ayna)
  const poz = [], idx = [], halka = 2 * NV - 2;
  for (let i = 0; i < NI; i++) { for (let j = 0; j < NV; j++) { const p = IZ[i][j]; poz.push(p.x, p.y, p.z); } for (let j = NV - 2; j >= 1; j--) { const p = IZ[i][j]; poz.push(p.x, p.y, -p.z); } }
  for (let i = 0; i < NI - 1; i++) for (let j = 0; j < halka; j++) { const a = i * halka + j, b = i * halka + ((j + 1) % halka), c = a + halka, d = b + halka; idx.push(a, c, b, b, c, d); }
  let govde = new THREE.BufferGeometry(); govde.setAttribute('position', new THREE.Float32BufferAttribute(poz, 3)); govde.setIndex(idx);
  govde = toCreasedNormals(govde, 0.75);
  // --- Yüzey sorguları ---
  const istasyon = (x) => { let a = 0, b = NI - 1; if (x <= X[0]) return [0, 0]; if (x >= X[b]) return [b - 1, 1]; while (b - a > 1) { const m = (a + b) >> 1; if (X[m] <= x) a = m; else b = m; } return [a, (x - X[a]) / (X[b] - X[a])]; };
  const _a = new THREE.Vector3(), _b = new THREE.Vector3();
  const halkadaY = (i, Y) => { const s = IZ[i]; let j = 0; for (let k = 1; k < NV; k++) if (s[k].z > s[j].z + 1e-5) j = k; if (s[j].y > Y) { while (j > 0 && s[j].y > Y) j--; } else { while (j < NV - 2 && s[j + 1].y < Y) j++; } j = Math.min(j, NV - 2); const f = Math.max(0, Math.min(1, (Y - s[j].y) / (s[j + 1].y - s[j].y || 1))); return [j, f]; };
  const halkadaZ = (i, Z) => { const s = IZ[i]; let j = NV - 2; while (j > 1 && s[j].z < Z) j--; const f = Math.max(0, Math.min(1, (Z - s[j].z) / (s[j + 1].z - s[j].z || -1))); return [j, f]; };
  const sorgu = (x, deger, tur) => {
    const [i, fi] = istasyon(x), bul = tur === 'y' ? halkadaY : halkadaZ;
    const [j0, f0] = bul(i, deger), [j1, f1] = bul(i + 1, deger);
    const p = _a.copy(IZ[i][j0]).lerp(IZ[i][j0 + 1], f0).clone().lerp(_b.copy(IZ[i + 1][j1]).lerp(IZ[i + 1][j1 + 1], f1), fi);
    const n = _a.copy(NR[i][j0]).lerp(NR[i][j0 + 1], f0).clone().lerp(_b.copy(NR[i + 1][j1]).lerp(NR[i + 1][j1 + 1], f1), fi).normalize();
    return { p, n };
  };
  const yan = (x, Y) => sorgu(x, Y, 'y'), ust = (x, Z) => sorgu(x, Z, 'z');
  const tavanKenari = (x) => { const [i] = istasyon(x), s = IZ[i]; const yt = s[NV - 1].y; let j = NV - 1; while (j > 0 && s[j].y > yt - 0.035) j--; return s[j].z; };

  const cam = [], mat = [], metal = [], lens = [], boya = [govde];
  const q = dusuk ? 0.4 : 1, N = (n) => Math.max(2, Math.round(n * q));
  // --- Yan camlar ---
  const camAlt = (x) => fKusak(x) + 0.05, camUst = (x) => fUst(x) - 0.105;
  for (const [x0, x1] of T.camlar) {
    const a = Math.min(x0, x1), b = Math.max(x0, x1);
    cam.push(yama((s, t) => { const x = lerp(a, b, s), y0 = camAlt(x), y1 = Math.max(y0 + 0.004, camUst(x)); return yan(x, lerp(y0, y1, t)); }, N(16), N(5), 0.006, [1, 1, 1], true));
  }
  // --- Ön, arka ve tavan camı ---
  const ustCam = (x0, x1, pay) => yama((s, t) => { const x = lerp(x0, x1, s); return ust(x, Math.max(0, tavanKenari(x) - pay) * t); }, N(10), N(6), 0.006, [1, 1, 1], true);
  if (T.onCam) cam.push(ustCam(T.onCam[0], T.onCam[1], 0.035));
  if (T.arkaCam) cam.push(ustCam(T.arkaCam[0], T.arkaCam[1], 0.05));
  if (T.tavanCam && !dusuk) cam.push(ustCam(T.tavanCam[0], T.tavanCam[1], 0.12));
  // --- Farlar ve stoplar (köşeyi dönen yamalar) ---
  const kosede = (on, r0, r1, y0, y1, kalk, c, ns = 8) => yama((s, t) => {
    const r = lerp(r0, r1, s), Y = lerp(y0, y1, t), RM = 0.14;
    if (r >= RM) return yan(genislikTers(r, on), Y);
    const k = yan(genislikTers(RM, on), Y), u = yan(genislikTers(0.02, on), Y), f = r / RM;
    return { p: new THREE.Vector3(lerp(u.p.x, k.p.x, f * f), Y, k.p.z * f), n: new THREE.Vector3(on ? 1 : -1, 0, 0).lerp(k.n, f * f).normalize() };
  }, N(ns), N(3), kalk, c, true);
  lens.push(kosede(true, 0.965, 0.6, T.far[0], T.far[1], 0.007, RENK.farIc));
  if (!dusuk) { lens.push(kosede(true, 0.94, 0.64, T.far[1] - 0.04, T.far[1] - 0.015, 0.009, RENK.far, 6)); lens.push(kosede(true, 0.9, 0.78, T.far[0] + 0.015, T.far[1] - 0.05, 0.009, RENK.far, 3)); lens.push(kosede(true, 0.975, 0.945, T.far[0] + 0.01, T.far[0] + 0.045, 0.0085, RENK.sinyal, 2)); }
  if (T.stop[2] === 'dikey') lens.push(kosede(false, 0.99, 0.84, T.stop[0], T.stop[1], 0.007, RENK.stop, 4));
  else {
    lens.push(kosede(false, 0.975, 0.45, T.stop[0], T.stop[1], 0.007, RENK.stop));
    if (T.isikSeridi) lens.push(kosede(false, 0.46, 0, T.stop[0] + 0.025, T.stop[1] - 0.03, 0.007, RENK.stop, 5));
    else if (!dusuk) lens.push(kosede(false, 0.6, 0.47, T.stop[0] + 0.02, T.stop[1] - 0.02, 0.0085, RENK.geri, 3));
  }
  // --- Izgara, alt hava girişi, tamponlar ---
  if (T.izgara) mat.push(kosede(true, T.izgara[2], 0, T.izgara[0], T.izgara[1], 0.005, RENK.izgara, 6));
  if (T.altIzgara) mat.push(kosede(true, T.altIzgara[2], 0, T.altIzgara[0], T.altIzgara[1], 0.005, RENK.izgara, 8));
  if (!dusuk) {
    if (T.izgara) metal.push(kosede(true, T.izgara[2] + 0.02, 0, T.izgara[1] - 0.004, T.izgara[1] + 0.014, 0.008, RENK.krom, 6));
    const ya = fAlt(-L2 + 0.4) + 0.05; mat.push(kosede(false, 0.8, 0, ya, ya + 0.12, 0.005, RENK.plastik, 8));
    // Kapı çizgileri ve kolları
    const esik = (x) => fAlt(x) + 0.09;
    for (const x of T.kapilar) {
      mat.push(yama((s, t) => { const xx = x - 0.004 + s * 0.008; return yan(xx, lerp(esik(xx), fKusak(xx) + 0.03, t)); }, 1, 6, 0.0025, RENK.davlumbaz, true));
    }
    for (let k = 0; k < T.kapilar.length - 1; k++) {
      const x = T.kapilar[k + 1] + 0.16, { p, n } = yan(x, fKusak(x) - 0.085);
      for (const s of [1, -1]) (T.elektrikli ? mat : metal).push(kutuG(0.17, 0.026, 0.02, p.x, p.y, (p.z + n.z * 0.006) * s, T.elektrikli ? RENK.davlumbaz : RENK.krom));
    }
    // Alt marşpiyel şeridi
    const xa = T.aks[0] + yuva[0].dm + 0.03, xb = T.aks[1] - yuva[1].dm - 0.03;
    mat.push(yama((s, t) => { const x = lerp(xa, xb, s), y0 = fAlt(x) + 0.012; return yan(x, lerp(y0, y0 + (T.kaplama ? 0.13 : 0.06), t)); }, 8, 2, 0.004, RENK.plastik, true));
  }
  // --- Davlumbaz kaplaması ve iç yüzeyi ---
  for (const y of yuva) {
    const w = genislik(y.xw), a0 = -Math.asin((yw - fAlt(y.xw)) / Ra), ns = dusuk ? 8 : 20;
    // İç yüzey: yay boyunca şerit + iç duvar (taban hizasının altına inmez)
    const ri = Ra - 0.012, aci = (k) => lerp(a0, PI - a0, k / ns), z0 = w - 0.375, z1 = w - 0.02;
    for (const s of [1, -1]) {
      const v = [];
      for (let k = 0; k < ns; k++) {
        const p0 = [y.xw + Math.cos(aci(k)) * ri, yw + Math.sin(aci(k)) * ri], p1 = [y.xw + Math.cos(aci(k + 1)) * ri, yw + Math.sin(aci(k + 1)) * ri];
        v.push(p0[0], p0[1], s * z0, p1[0], p1[1], s * z0, p1[0], p1[1], s * z1, p0[0], p0[1], s * z0, p1[0], p1[1], s * z1, p0[0], p0[1], s * z1);
        v.push(y.xw, yw + Math.sin(a0) * ri, s * z0, p0[0], p0[1], s * z0, p1[0], p1[1], s * z0);
      }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); g.computeVertexNormals(); mat.push(renkle(g, RENK.davlumbaz));
    }
    if (T.kaplama && !dusuk) {
      // Çamurluk kaplaması: yay boyunca şerit
      mat.push(yama((s, t) => { const a = lerp(-a0, PI + a0, s), rr = Ra + 0.004 + t * 0.055, x = y.xw + Math.cos(a) * rr, yy = yw + Math.sin(a) * rr; const r = yan(x, Math.max(yy, fAlt(x) + 0.01)); r.p.x = x; r.p.y = Math.max(yy, fAlt(x) + 0.005); return r; }, 22, 1, 0.006, RENK.plastik, true));
    }
  }
  // --- Tekerlekler ---
  const tk = tekerlek(T, dusuk);
  for (const y of yuva) for (const s of [1, -1]) {
    const z = genislik(y.xw) - T.G / 2 - 0.025;
    for (const [liste, hedef] of [[tk.mat, mat], [tk.metal, metal]]) for (const g0 of liste) { const g = g0.clone(); if (s < 0) g.rotateY(PI); g.translate(y.xw, yw, s * z); hedef.push(g); }
  }
  // --- Aynalar, plakalar, tavan rayı, silecek ---
  if (!dusuk) {
    const xa = T.ayna, ya = fKusak(xa) + 0.075, wa = genislik(xa);
    for (const s of [1, -1]) {
      const g = new THREE.SphereGeometry(1, 14, 10); g.scale(0.085, 0.062, 0.1); g.translate(xa - 0.02, ya + 0.02, s * (wa + 0.07)); boya.push(sade(g));
      mat.push(kutuG(0.05, 0.03, 0.12, xa, ya - 0.01, s * (wa - 0.005), RENK.davlumbaz));
      const a = new THREE.CircleGeometry(1, 14); a.scale(0.052, 0.045, 1); a.rotateY(-PI / 2); a.translate(xa - 0.105, ya + 0.02, s * (wa + 0.072)); lens.push(renkle(sade(a), RENK.farIc));
    }
    const plaka = (on) => {
      const y = on ? (T.altIzgara[1] + (T.izgara ? T.izgara[0] : T.far[0])) / 2 : (T.stop[2] === 'dikey' ? T.stop[0] - 0.02 : T.stop[0] - 0.14), d = on ? 1 : -1;
      const x = yan(genislikTers(0.03, on), y).p.x + d * 0.005;
      mat.push(kutuG(0.012, 0.115, 0.5, x, y, 0, RENK.plaka), kutuG(0.013, 0.115, 0.045, x + d * 0.001, y, d * 0.2275, RENK.plakaMavi));
      for (let i = 0; i < 7; i++) mat.push(kutuG(0.013, 0.062, 0.034, x + d * 0.0012, y, d * (0.155 - i * 0.055 - (i > 1 ? 0.02 : 0) - (i > 4 ? 0.02 : 0)), RENK.plakaYazi));
    };
    plaka(true); plaka(false);
    if (T.ray) for (const s of [1, -1]) { const x0 = T.camlar[T.camlar.length - 1][0] + 0.1, x1 = T.camlar[0][1] - 0.5, z = tavanKenari((x0 + x1) / 2) - 0.04, y = fUst((x0 + x1) / 2) + 0.045; metal.push(kutuG(x1 - x0, 0.03, 0.035, (x0 + x1) / 2, y, s * z, RENK.krom)); }
    if (T.elektrikli) { const { p, n } = yan(T.aks[0] + 0.2, fKusak(T.aks[0]) - 0.06); mat.push(kutuG(0.12, 0.12, 0.006, p.x, p.y, p.z + n.z * 0.003, RENK.davlumbaz)); }
    // Anten
    const xt = T.arkaCam ? T.arkaCam[1] + 0.12 : -L2 + 0.8; mat.push(kutuG(0.16, 0.035, 0.05, xt, fUst(xt) + 0.035, 0, RENK.davlumbaz));
  }
  const bir = (l) => (l.length ? mergeGeometries(l.map((g) => { const s = sade(g); if (!s.attributes.color) renkle(s, [1, 1, 1]); return s; })) : null);
  const boyaG = mergeGeometries(boya.map((g) => { const s = g.index ? g.toNonIndexed() : g; for (const k of Object.keys(s.attributes)) if (!['position', 'normal'].includes(k)) s.deleteAttribute(k); return s; }));
  const sonuc = {
    tip, T, parcalar: { boya: boyaG, cam: bir(cam), mat: bir(mat), metal: bir(metal), lens: bir(lens) },
    // Gece etkin araçlar için ışık konumları (yerel)
    farlar: [1, -1].map((s) => { const { p } = yan(genislikTers(0.78, true), (T.far[0] + T.far[1]) / 2); return new THREE.Vector3(p.x + 0.02, p.y, p.z * s); }),
    stoplar: [1, -1].map((s) => { const { p } = yan(genislikTers(0.8, false), (T.stop[0] + T.stop[1]) / 2); return new THREE.Vector3(p.x - 0.02, p.y, p.z * s); }),
    ucgen: Object.values({ a: boyaG, b: bir(cam), c: bir(mat), d: bir(metal), e: bir(lens) }).reduce((t, g) => t + (g ? g.attributes.position.count / 3 : 0), 0),
  };
  onbellek.set(anahtar, sonuc);
  return sonuc;
}

// Araç malzemeleri (tüm tipler paylaşır)
export function aracMalzemeleri(ortamDokusu = null) {
  const e = ortamDokusu ? { envMap: ortamDokusu, envMapIntensity: 1 } : {};
  return {
    boya: new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.42, metalness: 0.5, clearcoat: 1, clearcoatRoughness: 0.05, ...e }),
    cam: new THREE.MeshPhysicalMaterial({ color: 0x0b0e12, roughness: 0.04, metalness: 0.2, clearcoat: 1, clearcoatRoughness: 0.02, side: THREE.DoubleSide, ...e }),
    mat: new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.72, metalness: 0.05, vertexColors: true, side: THREE.DoubleSide, ...e }),
    metal: new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.22, metalness: 0.95, vertexColors: true, ...e }),
    lens: new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.25, metalness: 0, clearcoat: 0.7, clearcoatRoughness: 0.05, vertexColors: true, side: THREE.DoubleSide, ...e }),
  };
}

// Gerçekçi fabrika renkleri: [renk, ağırlık]
export const ARAC_RENKLERI = [[0xf4f5f3, 22], [0x0f1113, 16], [0x9a9fa6, 15], [0x4b5057, 13], [0xc9ccd0, 9], [0x1c3557, 7], [0x7d1a1e, 5], [0x2f4a3a, 3], [0x8a7a62, 3], [0xb7bcc4, 4], [0x243b6b, 3]];
