// Astronomer Observatory — prosedürel bitki örtüsü.
// Ağaçlar: dallanan gövde + alfa dokulu yaprak kartları (tür ve tohuma göre farklı biçim).
// Ayrıca çalı, çit, süs otu ve çiçek öbekleri. Tüm geometri örneklemeye (instancing) uygundur.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const PI = Math.PI;
const lerp = (a, b, t) => a + (b - a) * t;
function rng(tohum) {
  let a = tohum >>> 0;
  return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const ozet = (s) => [...String(s)].reduce((h, c) => (Math.imul(h, 31) + c.charCodeAt(0)) | 0, 7);

export const AGAC_TURLERI = {
  cinar: { ad: 'Çınar', yaprak: 'genis', kabuk: 'kahve', boy: [9.5, 12.5], tac: [0.4, 0.3], catal: [0.26, 0.34], lider: 0.3, kume: 150, kart: 0.21 },
  ihlamur: { ad: 'Ihlamur', yaprak: 'genis', kabuk: 'kahve', boy: [7.5, 9.5], tac: [0.3, 0.36], catal: [0.28, 0.36], lider: 0.8, kume: 140, kart: 0.2, ton: [0.92, 1.04, 0.9] },
  hus: { ad: 'Huş', yaprak: 'hus', kabuk: 'hus', boy: [7.5, 9.5], tac: [0.2, 0.36], catal: [0.3, 0.4], lider: 1, kume: 105, kart: 0.2, ince: true },
  cam: { ad: 'Kızılçam', yaprak: 'igne', kabuk: 'cam', boy: [9, 13], tac: [0.3, 0.17], catal: [0.52, 0.62], lider: 0.25, kume: 105, kart: 0.2, ustte: true },
  ladin: { ad: 'Ladin', yaprak: 'igne', kabuk: 'cam', boy: [8, 12], konik: true },
  servi: { ad: 'Servi', yaprak: 'servi', kabuk: 'kahve', boy: [7, 10], sutun: true },
  kiraz: { ad: 'Süs kirazı', yaprak: 'cicek', kabuk: 'kahve', boy: [3.6, 5], tac: [0.42, 0.33], catal: [0.3, 0.38], lider: 0.2, kume: 90, kart: 0.3 },
  akcaagac: { ad: 'Japon akçaağacı', yaprak: 'kizil', kabuk: 'kahve', boy: [3.2, 4.4], tac: [0.46, 0.3], catal: [0.26, 0.34], lider: 0.1, kume: 80, kart: 0.3 },
};

// ------------------------------------------------------------
// Yaprak dokuları (tuval, alfa kanallı)
// ------------------------------------------------------------
function yaprakTuvali(tur) {
  const B = 512, c = document.createElement('canvas'); c.width = c.height = B;
  const g = c.getContext('2d'), r = rng(ozet(tur) + 5), cx = B / 2;
  const yaprak = (x, y, a, L, W, renk, damar = true) => {
    g.save(); g.translate(x, y); g.rotate(a);
    g.fillStyle = renk; g.beginPath(); g.moveTo(0, 0); g.bezierCurveTo(L * 0.3, -W, L * 0.8, -W * 0.7, L, 0); g.bezierCurveTo(L * 0.8, W * 0.7, L * 0.3, W, 0, 0); g.fill();
    if (damar) { g.strokeStyle = 'rgba(255,255,255,.1)'; g.lineWidth = 1; g.beginPath(); g.moveTo(0, 0); g.lineTo(L, 0); g.stroke(); }
    g.restore();
  };
  const dagil = (n, yay, fn) => { for (let i = 0; i < n; i++) { const a = r() * 2 * PI, d = Math.pow(r(), 0.62) * yay * (0.82 + 0.18 * Math.sin(a * 5 + 1)); fn(cx + Math.cos(a) * d, cx + Math.sin(a) * d * 0.94, i / n, a); } };
  const hsl = (h, s, l) => `hsl(${h | 0},${s | 0}%,${l | 0}%)`;
  if (tur === 'genis' || tur === 'cali') {
    const k = tur === 'cali' ? 0.62 : 1;
    dagil(tur === 'cali' ? 420 : 250, 228, (x, y, t) => yaprak(x, y, r() * 2 * PI, (34 + r() * 22) * k, (15 + r() * 8) * k, hsl(92 + r() * 22, 34 + r() * 18, 13 + t * 22 + r() * 8)));
  } else if (tur === 'hus') {
    dagil(260, 226, (x, y, t) => yaprak(x, y, r() * 2 * PI, 20 + r() * 12, 10 + r() * 5, hsl(74 + r() * 24, 42 + r() * 16, 22 + t * 22 + r() * 8), false));
  } else if (tur === 'kizil') {
    dagil(240, 226, (x, y, t) => { const a0 = r() * 2 * PI, L = 22 + r() * 16, renk = hsl(358 + r() * 22, 58 + r() * 20, 17 + t * 22 + r() * 8); for (let k = -2; k <= 2; k++) yaprak(x, y, a0 + k * 0.5, L * (1 - Math.abs(k) * 0.16), 5, renk, false); });
  } else if (tur === 'cicek') {
    dagil(150, 226, (x, y, t) => yaprak(x, y, r() * 2 * PI, 30 + r() * 16, 12 + r() * 6, hsl(98 + r() * 18, 32 + r() * 14, 14 + t * 14 + r() * 6)));
    dagil(330, 232, (x, y, t) => { const R = 7 + r() * 6, ton = r(); for (let k = 0; k < 5; k++) { const a = (k / 5) * 2 * PI + ton; g.fillStyle = hsl(338 + ton * 14, 62 + r() * 20, 76 + t * 14 + r() * 5); g.beginPath(); g.ellipse(x + Math.cos(a) * R * 0.6, y + Math.sin(a) * R * 0.6, R * 0.62, R * 0.42, a, 0, 2 * PI); g.fill(); } g.fillStyle = '#c9516f'; g.beginPath(); g.arc(x, y, R * 0.22, 0, 2 * PI); g.fill(); });
  } else if (tur === 'igne') {
    for (let i = 0; i < 30; i++) {
      const a = r() * 2 * PI, d0 = r() * 60, L = 110 + r() * 110, n = 34;
      const x0 = cx + Math.cos(a) * d0, y0 = cx + Math.sin(a) * d0, ton = 14 + (i / 30) * 16;
      g.strokeStyle = hsl(28, 30, 18); g.lineWidth = 3; g.beginPath(); g.moveTo(x0, y0); g.lineTo(x0 + Math.cos(a) * L, y0 + Math.sin(a) * L); g.stroke();
      for (let k = 0; k < n; k++) { const t = k / n, x = x0 + Math.cos(a) * L * t, y = y0 + Math.sin(a) * L * t, nl = (22 + r() * 16) * (1 - t * 0.45); for (const s of [-1, 1]) { const na = a + s * (0.7 + r() * 0.5); g.strokeStyle = hsl(112 + r() * 28, 26 + r() * 16, ton + r() * 10); g.lineWidth = 2.2; g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(na) * nl, y + Math.sin(na) * nl); g.stroke(); } }
    }
  } else if (tur === 'servi') {
    dagil(2600, 236, (x, y, t) => { g.strokeStyle = hsl(118 + r() * 26, 24 + r() * 16, 9 + t * 20 + r() * 7); g.lineWidth = 3 + r() * 2.5; const a = -PI / 2 + (r() - 0.5) * 1.6, L = 10 + r() * 14; g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * L, y + Math.sin(a) * L); g.stroke(); });
  } else if (tur === 'ot') {
    for (let i = 0; i < 150; i++) { const x0 = cx + (r() - 0.5) * 150, egim = (x0 - cx) / 75 + (r() - 0.5) * 0.7, L = 300 + r() * 190; g.strokeStyle = hsl(62 + r() * 34, 30 + r() * 22, 30 + r() * 30); g.lineWidth = 3.5 + r() * 3; g.beginPath(); g.moveTo(x0, B); g.quadraticCurveTo(x0 + egim * 50, B - L * 0.6, x0 + egim * 165, B - L); g.stroke(); }
  } else if (tur.startsWith('cicekOt')) {
    const palet = { cicekOtSari: [[48, 92, 58], [36, 90, 55], [0, 0, 96]], cicekOtMor: [[268, 48, 56], [282, 42, 62], [250, 46, 64]], cicekOtKirmizi: [[352, 72, 50], [14, 82, 55], [330, 62, 62]] }[tur];
    for (let i = 0; i < 110; i++) { const x0 = cx + (r() - 0.5) * 300, egim = (r() - 0.5) * 1.1, L = 190 + r() * 210; g.strokeStyle = hsl(96 + r() * 28, 36 + r() * 16, 20 + r() * 18); g.lineWidth = 3 + r() * 3; g.beginPath(); g.moveTo(x0, B); g.quadraticCurveTo(x0 + egim * 30, B - L * 0.6, x0 + egim * 90, B - L); g.stroke(); }
    for (let i = 0; i < 46; i++) { const x = 50 + r() * (B - 100), y = 40 + r() * 290, R = 15 + r() * 13, [h, s, l] = palet[(r() * palet.length) | 0], n = 7; for (let k = 0; k < n; k++) { const a = (k / n) * 2 * PI; g.fillStyle = hsl(h + r() * 8, s, l + r() * 10); g.beginPath(); g.ellipse(x + Math.cos(a) * R * 0.55, y + Math.sin(a) * R * 0.55, R * 0.55, R * 0.3, a, 0, 2 * PI); g.fill(); } g.fillStyle = tur === 'cicekOtSari' ? '#7a4a12' : '#f1d36a'; g.beginPath(); g.arc(x, y, R * 0.26, 0, 2 * PI); g.fill(); }
  }
  return c;
}
function citTuvali() {
  const B = 512, c = document.createElement('canvas'); c.width = c.height = B; const g = c.getContext('2d'), r = rng(909);
  g.fillStyle = '#17240f'; g.fillRect(0, 0, B, B);
  for (let i = 0; i < 5200; i++) {
    const x = r() * B, y = r() * B, a = r() * 2 * PI, L = 9 + r() * 9, W = 4 + r() * 3, t = i / 5200;
    for (const [ox, oy] of [[0, 0], [B, 0], [-B, 0], [0, B], [0, -B]]) { g.save(); g.translate(x + ox, y + oy); g.rotate(a); g.fillStyle = `hsl(${(96 + r() * 24) | 0},${(34 + r() * 18) | 0}%,${(11 + t * 22 + r() * 7) | 0}%)`; g.beginPath(); g.ellipse(0, 0, L, W, 0, 0, 2 * PI); g.fill(); g.restore(); }
  }
  return c;
}
function husKabugu() {
  const c = document.createElement('canvas'); c.width = 256; c.height = 512; const g = c.getContext('2d'), r = rng(31);
  g.fillStyle = '#e6e3da'; g.fillRect(0, 0, 256, 512);
  for (let i = 0; i < 90; i++) { g.fillStyle = `rgba(${40 + r() * 30},${36 + r() * 26},${32 + r() * 20},${0.5 + r() * 0.5})`; const w = 10 + r() * 60, h = 2 + r() * 7; g.fillRect(r() * 256, r() * 512, w, h); }
  for (let i = 0; i < 12; i++) { g.fillStyle = 'rgba(30,26,22,.85)'; g.beginPath(); g.ellipse(r() * 256, r() * 512, 10 + r() * 16, 5 + r() * 8, 0, 0, 2 * PI); g.fill(); }
  return c;
}

const ruzgar = { value: 0 };
export function bitkiZamani(t) { ruzgar.value = t; }
function tuvalDokusu(c, tekrar = false) { const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; if (tekrar) t.wrapS = t.wrapT = THREE.RepeatWrapping; return t; }
// Yaprak malzemesi: çift yüzlü, normal çevrilmez (yumuşak taç aydınlatması), hafif rüzgâr salınımı
function yaprakMalzemesi(doku, ortam, { ruzgarli = true, alfa = 0.42 } = {}) {
  const m = new THREE.MeshStandardMaterial({ map: doku, alphaTest: alfa, side: THREE.DoubleSide, vertexColors: true, roughness: 0.82, metalness: 0, ...(ortam ? { envMap: ortam, envMapIntensity: 0.7 } : {}) });
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uRuzgar = ruzgar;
    sh.fragmentShader = sh.fragmentShader.replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\n  normal = normalize( vNormal ); nonPerturbedNormal = normal;');
    if (ruzgarli) sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform float uRuzgar;').replace('#include <begin_vertex>', `#include <begin_vertex>
      #ifdef USE_INSTANCING
        float rf = instanceMatrix[3].x * 0.37 + instanceMatrix[3].z * 0.23;
      #else
        float rf = 0.0;
      #endif
      float rg = max( 0.0, position.y ) * 0.0045;
      transformed.x += sin( uRuzgar * 1.1 + rf + position.y * 0.35 ) * rg + sin( uRuzgar * 3.1 + position.x * 2.3 + position.z * 1.7 + rf ) * 0.012;
      transformed.z += cos( uRuzgar * 0.9 + rf * 1.3 + position.y * 0.3 ) * rg * 0.8;`);
  };
  return m;
}

export function agacMalzemeleri(ortam = null, dokular = {}) {
  const e = ortam ? { envMap: ortam, envMapIntensity: 0.6 } : {};
  const kabuk = (ad, renk, tekrar) => {
    const d = dokular[ad + '_diff'], n = dokular[ad + '_nor'];
    const hazirla = (t, srgb) => { if (!t) return null; const k = t.clone(); k.wrapS = k.wrapT = THREE.RepeatWrapping; k.repeat.set(1, tekrar); if (srgb) k.colorSpace = THREE.SRGBColorSpace; k.needsUpdate = true; return k; };
    return new THREE.MeshStandardMaterial({ color: d ? 0xffffff : renk, map: hazirla(d, true), normalMap: hazirla(n, false), roughness: 0.95, ...e });
  };
  const yaprak = {};
  for (const t of ['genis', 'hus', 'igne', 'servi', 'cicek', 'kizil', 'cali']) yaprak[t] = yaprakMalzemesi(tuvalDokusu(yaprakTuvali(t)), ortam);
  for (const t of ['ot', 'cicekOtSari', 'cicekOtMor', 'cicekOtKirmizi']) { const d = tuvalDokusu(yaprakTuvali(t)); d.generateMipmaps = false; d.minFilter = THREE.LinearFilter; yaprak[t] = yaprakMalzemesi(d, ortam, { alfa: 0.5 }); }
  const cit = new THREE.MeshStandardMaterial({ map: tuvalDokusu(citTuvali(), true), roughness: 0.9, vertexColors: true, ...e });
  return {
    govde: { kahve: kabuk('bark_brown_02', 0x5d4d3f, 1), cam: kabuk('pine_bark', 0x6b4a36, 1), hus: new THREE.MeshStandardMaterial({ map: tuvalDokusu(husKabugu(), true), roughness: 0.8, ...e }) },
    yaprak, cit,
  };
}

// ------------------------------------------------------------
// Geometri yardımcıları
// ------------------------------------------------------------
class Tup {
  constructor() { this.p = []; this.n = []; this.uv = []; this.i = []; }
  // noktalar: [{ p: Vector3, r }]
  ekle(noktalar, kenar) {
    const taban = this.p.length / 3, T = new THREE.Vector3(), A = new THREE.Vector3(), B = new THREE.Vector3(), Y = new THREE.Vector3(0, 1, 0), X = new THREE.Vector3(1, 0, 0);
    let uz = 0;
    noktalar.forEach((nk, k) => {
      const once = noktalar[Math.max(0, k - 1)].p, sonra = noktalar[Math.min(noktalar.length - 1, k + 1)].p;
      T.copy(sonra).sub(once).normalize();
      A.crossVectors(T, Math.abs(T.y) > 0.92 ? X : Y).normalize(); B.crossVectors(T, A).normalize();
      if (k) uz += nk.p.distanceTo(noktalar[k - 1].p);
      for (let j = 0; j <= kenar; j++) {
        const a = (j / kenar) * 2 * PI, cx = Math.cos(a), sy = Math.sin(a);
        const nx = A.x * cx + B.x * sy, ny = A.y * cx + B.y * sy, nz = A.z * cx + B.z * sy;
        this.p.push(nk.p.x + nx * nk.r, nk.p.y + ny * nk.r, nk.p.z + nz * nk.r); this.n.push(nx, ny, nz); this.uv.push((j / kenar) * 2, uz / 1.6);
      }
    });
    for (let k = 0; k < noktalar.length - 1; k++) for (let j = 0; j < kenar; j++) { const a = taban + k * (kenar + 1) + j, b = a + 1, c = a + kenar + 1, d = c + 1; this.i.push(a, b, c, b, d, c); }
  }
  bitir() { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2)); g.setIndex(this.i); return g; }
}
class Kartlar {
  constructor() { this.p = []; this.n = []; this.uv = []; this.c = []; this.i = []; }
  // Merkez, yüzey normali, boyut; gölgeleme normali ayrı verilir
  ekle(m, yon, w, h, donus, nrm, renk, sabit = null) {
    const N = yon.clone().normalize(), U = new THREE.Vector3(), V = new THREE.Vector3();
    if (sabit) { U.copy(sabit.u); V.copy(sabit.v); }
    else { U.crossVectors(Math.abs(N.y) > 0.9 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0), N).normalize(); V.crossVectors(N, U); const c = Math.cos(donus), s = Math.sin(donus), u2 = U.clone().multiplyScalar(c).addScaledVector(V, s), v2 = V.clone().multiplyScalar(c).addScaledVector(U, -s); U.copy(u2); V.copy(v2); }
    const t = this.p.length / 3;
    for (const [a, b] of [[-0.5, -0.5], [0.5, -0.5], [0.5, 0.5], [-0.5, 0.5]]) {
      this.p.push(m.x + U.x * a * w + V.x * b * h, m.y + U.y * a * w + V.y * b * h, m.z + U.z * a * w + V.z * b * h);
      this.n.push(nrm.x, nrm.y, nrm.z); this.uv.push(a + 0.5, b + 0.5); this.c.push(renk[0], renk[1], renk[2]);
    }
    this.i.push(t, t + 1, t + 2, t, t + 2, t + 3);
  }
  bitir() { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3)); g.setIndex(this.i); return g; }
}
const V3 = (x, y, z) => new THREE.Vector3(x, y, z);
const yukari = V3(0, 1, 0);

// ------------------------------------------------------------
// Ağaç üretimi
// ------------------------------------------------------------
const agacOnbellek = new Map();
export function agacUret(tur, varyant = 0, dusuk = false) {
  const anahtar = `${tur}:${varyant}:${dusuk ? 1 : 0}`;
  if (agacOnbellek.has(anahtar)) return agacOnbellek.get(anahtar);
  const T = AGAC_TURLERI[tur], r = rng(ozet(tur) * 31 + varyant * 977 + 3), H = lerp(T.boy[0], T.boy[1], r());
  const tup = new Tup(), kart = new Kartlar(), kenar = dusuk ? 5 : 8;
  const r0 = Math.max(0.085, H * (T.ince ? 0.016 : 0.024)), ton = T.ton ?? [1, 1, 1];
  const renk = (g) => { const j = 0.94 + r() * 0.12; return [g * j * ton[0] * (0.96 + r() * 0.08), g * j * ton[1], g * j * ton[2] * (0.94 + r() * 0.1)]; };
  let yaricap = 1;
  if (T.konik) {
    // Ladin: düz gövde, kat kat sarkık dallar
    tup.ekle([{ p: V3(0, -0.2, 0), r: r0 * 1.35 }, { p: V3(0, 0.3, 0), r: r0 }, { p: V3(0.03, H * 0.5, 0.02), r: r0 * 0.6 }, { p: V3(0, H * 0.98, 0), r: 0.02 }], kenar);
    const kat = dusuk ? 6 : 13, Rm = H * (0.2 + r() * 0.04), h0 = H * (0.1 + r() * 0.06); yaricap = Rm;
    for (let k = 0; k < kat; k++) {
      const t = k / (kat - 1), y = lerp(h0, H * 0.93, t), R = Rm * (Math.pow(1 - t, 0.82) + 0.1) * (0.9 + r() * 0.2), n = dusuk ? 4 : Math.max(5, Math.round(9 - t * 4)), faz = r() * 2 * PI;
      for (let j = 0; j < n; j++) {
        const a = faz + (j / n) * 2 * PI + (r() - 0.5) * 0.3, dis = V3(Math.cos(a), 0, Math.sin(a)), dusus = 0.22 + r() * 0.16;
        const u = V3(-dis.z, 0, dis.x), v = dis.clone().multiplyScalar(1).addScaledVector(yukari, -dusus).normalize();
        const m = dis.clone().multiplyScalar(R * 0.5).setY(y - R * dusus * 0.5), g = 0.62 + 0.38 * t + (r() - 0.5) * 0.1;
        const nrm = dis.clone().multiplyScalar(0.55).addScaledVector(yukari, 0.83).normalize();
        kart.ekle(m, yukari, R * (dusuk ? 1.5 : 1.05), R * 1.04, 0, nrm, renk(g), { u, v });
        if (!dusuk) kart.ekle(m.clone().addScaledVector(yukari, -R * 0.1), yukari, R * 0.5, R * 0.95, 0, nrm, renk(g * 0.82), { u: yukari.clone().multiplyScalar(-1).addScaledVector(u, 0.2).normalize(), v });
      }
    }
    for (let j = 0; j < 3; j++) { const a = (j / 3) * PI, d = V3(Math.cos(a), 0, Math.sin(a)); kart.ekle(V3(0, H * 0.93, 0), d, H * 0.1, H * 0.16, 0, V3(d.x * 0.3, 0.95, d.z * 0.3).normalize(), renk(1)); }
  } else if (T.sutun) {
    // Servi: dar iğ biçimli taç
    tup.ekle([{ p: V3(0, -0.2, 0), r: r0 * 1.3 }, { p: V3(0, 0.4, 0), r: r0 }, { p: V3(0, H * 0.9, 0), r: 0.03 }], kenar);
    const Rm = H * (0.085 + r() * 0.02), n = dusuk ? 22 : 170; yaricap = Rm;
    for (let k = 0; k < n; k++) {
      const t = 0.07 + 0.93 * Math.pow((k + r()) / n, 0.9), y = H * t, R = Rm * Math.pow(Math.sin(PI * Math.pow(t, 0.62)), 0.75) + 0.06, a = k * 2.399 + r() * 0.5;
      const dis = V3(Math.cos(a), 0, Math.sin(a)), s = (dusuk ? 2.1 : 1.15) * (0.75 + r() * 0.5) * Math.max(0.55, R / Rm) * H * 0.105;
      const m = dis.clone().multiplyScalar(R * (0.55 + r() * 0.3)).setY(y), yon = dis.clone().addScaledVector(yukari, 0.25 + r() * 0.3);
      kart.ekle(m, yon, s * 0.9, s * 1.5, (r() - 0.5) * 0.5, dis.clone().multiplyScalar(0.8).addScaledVector(yukari, 0.5).normalize(), renk(0.6 + 0.4 * t + (r() - 0.5) * 0.14));
    }
  } else {
    // Geniş yapraklı ve çam: çatallanan gövde + taç zarfına yayılan yaprak kümeleri
    const hf = H * lerp(T.catal[0], T.catal[1], r()), egim = V3((r() - 0.5) * 0.5, 0, (r() - 0.5) * 0.5), catal = V3(egim.x, hf, egim.z);
    tup.ekle([{ p: V3(0, -0.2, 0), r: r0 * 1.45 }, { p: V3(0, 0.25, 0), r: r0 * 1.05 }, { p: V3(egim.x * 0.4, hf * 0.55, egim.z * 0.4), r: r0 * 0.9 }, { p: catal, r: r0 * 0.78 }], kenar);
    const Rx = H * T.tac[0] * (0.9 + r() * 0.2), Ry = H * T.tac[1] * (0.9 + r() * 0.2); yaricap = Rx;
    const mrk = V3(egim.x * 1.2, T.ustte ? H - Ry * 0.95 : hf + (H - hf) * 0.52, egim.z * 1.2);
    const uclar = [];
    if (T.lider > 0) { const tepe = V3(mrk.x + (r() - 0.5) * 0.4, lerp(hf, H - Ry * 0.25, T.lider), mrk.z + (r() - 0.5) * 0.4); tup.ekle([{ p: catal, r: r0 * 0.74 }, { p: catal.clone().lerp(tepe, 0.5).add(V3((r() - 0.5) * 0.3, 0, (r() - 0.5) * 0.3)), r: r0 * 0.5 }, { p: tepe, r: r0 * 0.12 }], kenar); uclar.push(tepe); }
    const nDal = dusuk ? 3 : 4 + ((r() * 3) | 0), faz = r() * 2 * PI;
    for (let d = 0; d < nDal; d++) {
      const a = faz + (d / nDal) * 2 * PI + (r() - 0.5) * 0.6, yuk = T.ustte ? 0.5 + r() * 0.3 : 0.45 + r() * 0.5, L = Rx * (0.72 + r() * 0.3);
      const b0 = T.lider > 0.5 ? catal.clone().lerp(uclar[0], r() * 0.55) : catal.clone();
      const uc = V3(mrk.x + Math.cos(a) * L, Math.min(H - 0.4, b0.y + L * yuk + (T.ustte ? Ry * 0.6 : 0)), mrk.z + Math.sin(a) * L);
      const orta = b0.clone().lerp(uc, 0.5).add(V3(0, L * 0.12, 0));
      tup.ekle([{ p: b0, r: r0 * 0.5 }, { p: orta, r: r0 * 0.32 }, { p: uc, r: r0 * 0.08 }], dusuk ? 4 : 6); uclar.push(uc);
      if (!dusuk) for (let k = 0; k < 2; k++) { const t0 = 0.4 + r() * 0.35, k0 = b0.clone().lerp(orta, t0 * 2 > 1 ? 1 : t0 * 2).lerp(uc, Math.max(0, t0 * 2 - 1)), a2 = a + (k ? 1 : -1) * (0.6 + r() * 0.6), l2 = L * (0.4 + r() * 0.25); const u2 = V3(k0.x + Math.cos(a2) * l2, k0.y + l2 * (0.3 + r() * 0.5), k0.z + Math.sin(a2) * l2); tup.ekle([{ p: k0, r: r0 * 0.24 }, { p: u2, r: r0 * 0.05 }], 4); uclar.push(u2); }
    }
    const n = dusuk ? 30 : T.kume, s0 = H * T.kart * (dusuk ? 1.5 : 1);
    for (let k = 0; k < n; k++) {
      let yon;
      if (k < uclar.length && !dusuk) yon = uclar[k].clone().sub(mrk).divide(V3(Rx, Ry, Rx));
      else { const u = r() * 2 - 1, a = r() * 2 * PI, q = Math.sqrt(1 - u * u); yon = V3(q * Math.cos(a), T.ustte ? Math.abs(u) * 0.9 - 0.15 : u * 0.9 + 0.12, q * Math.sin(a)); }
      const yogun = 0.6 + 0.4 * Math.pow(r(), 0.5), topak = 1 + 0.16 * Math.sin(yon.x * 5 + varyant) * Math.cos(yon.z * 4 + 1.3);
      const m = V3(mrk.x + yon.x * Rx * yogun * topak, mrk.y + yon.y * Ry * yogun * topak, mrk.z + yon.z * Rx * yogun * topak);
      if (m.y < hf * 0.72) m.y = hf * 0.72 + r() * 0.4;
      const dis = m.clone().sub(mrk).normalize(), nrm = dis.clone().multiplyScalar(0.72).addScaledVector(yukari, 0.5).normalize();
      const g = (0.56 + 0.44 * Math.max(0, Math.min(1, 0.5 + dis.y * 0.62))) * (0.8 + 0.2 * yogun);
      const s = s0 * (0.8 + r() * 0.45);
      kart.ekle(m, dis.clone().add(V3((r() - 0.5) * 0.9, (r() - 0.5) * 0.9 + 0.25, (r() - 0.5) * 0.9)), s, s, r() * 2 * PI, nrm, renk(g));
      if (!dusuk) kart.ekle(m.clone().add(V3((r() - 0.5) * s * 0.4, (r() - 0.5) * s * 0.3, (r() - 0.5) * s * 0.4)), V3(r() - 0.5, 0.3 + r() * 0.9, r() - 0.5), s * 0.92, s * 0.92, r() * 2 * PI, nrm, renk(g * 0.9));
    }
  }
  const govde = tup.bitir(), yaprak = kart.bitir();
  const sonuc = { tur, govde, yaprak, yukseklik: H, yaricap, govdeYaricap: r0, ucgen: (govde.index.count + yaprak.index.count) / 3 };
  agacOnbellek.set(anahtar, sonuc);
  return sonuc;
}

// ------------------------------------------------------------
// Çalı (uzak seviye / doldurucu), süs otu ve çiçek öbeği, çit
// ------------------------------------------------------------
export function caliUret(varyant = 0, dusuk = false) {
  const r = rng(700 + varyant * 13), k = new Kartlar(), n = dusuk ? 7 : 22, R = 0.55 + r() * 0.2, Hc = 0.7 + r() * 0.35;
  for (let i = 0; i < n; i++) {
    const a = r() * 2 * PI, u = r(), q = Math.sqrt(1 - u * u * 0.8), dis = V3(Math.cos(a) * q, u * 0.9 + 0.1, Math.sin(a) * q).normalize();
    const m = V3(dis.x * R * 0.7, 0.18 + dis.y * Hc * 0.62, dis.z * R * 0.7), s = (dusuk ? 1.25 : 0.72) * (0.8 + r() * 0.4), g = 0.6 + 0.4 * dis.y + (r() - 0.5) * 0.1;
    k.ekle(m, dis.clone().add(V3((r() - 0.5) * 0.6, 0.2, (r() - 0.5) * 0.6)), s, s, r() * 2 * PI, dis.clone().multiplyScalar(0.7).addScaledVector(yukari, 0.5).normalize(), [g * 0.95, g, g * 0.92]);
  }
  return k.bitir();
}
// Çapraz dikey kartlardan öbek (ot / çiçek)
export function obekUret(yukseklik = 0.6, genislik = 0.7, adet = 3) {
  const k = new Kartlar();
  for (let i = 0; i < adet; i++) { const a = (i / adet) * PI + 0.3, d = V3(Math.cos(a), 0, Math.sin(a)); k.ekle(V3(0, yukseklik / 2, 0), d, genislik, yukseklik, 0, V3(d.x * 0.25, 0.95, d.z * 0.25).normalize(), [1, 1, 1], { u: V3(-d.z, 0, d.x), v: V3(0, 1, 0) }); }
  return k.bitir();
}
// Budanmış çit: hafif düzensiz yüzeyli kutu (dünya ölçekli doku)
export function citUret(uzunluk, yukseklik = 0.9, kalinlik = 0.7, tohum = 1) {
  const g = new THREE.BoxGeometry(uzunluk, yukseklik, kalinlik, Math.max(2, Math.round(uzunluk / 0.45)), 3, 2), p = g.attributes.position, uv = g.attributes.uv, nr = g.attributes.normal, r = rng(tohum), c = [];
  const gur = new Map();
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i), a = `${x.toFixed(3)},${y.toFixed(3)},${z.toFixed(3)}`;
    if (!gur.has(a)) gur.set(a, [(r() - 0.5) * 0.07, (r() - 0.5) * 0.06, (r() - 0.5) * 0.07]);
    const d = gur.get(a), alt = y < -yukseklik / 2 + 0.01;
    p.setXYZ(i, x + d[0], y + (alt ? 0 : d[1]) + yukseklik / 2, z + d[2]);
    const nx = Math.abs(nr.getX(i)), ny = Math.abs(nr.getY(i));
    uv.setXY(i, (nx > 0.5 ? z : x) / 1.1, (ny > 0.5 ? z : y) / 1.1);
    const golge = 0.62 + 0.38 * ((y + yukseklik / 2) / yukseklik); c.push(golge, golge, golge);
  }
  g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); g.computeVertexNormals();
  return g;
}

export { mergeGeometries };
