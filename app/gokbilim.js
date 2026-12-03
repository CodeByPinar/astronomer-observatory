// Gökbilim hesapları (tarayıcı ve Node'da çalışır; DOM kullanmaz).
// Yöntemler ve doğruluk:
//  - Gezegenler: E. M. Standish, "Keplerian Elements for Approximate Positions of the Major Planets"
//    (JPL SSD, Tablo 1, 1800–2050). Tipik hata: yay dakikaları mertebesi.
//  - Güneş ve Ay: Astronomical Almanac düşük doğruluklu formülleri (Ay ~0,3°).
//  - Galile uyduları: J. Meeus, Astronomical Algorithms, 2. baskı, Bölüm 44 (düşük doğruluk).
//  - Satürn halka eğimi: Meeus Bölüm 45 (yaklaşık). Presesyon: Meeus Bölüm 21.
//  - Kadirler: Meeus Bölüm 41 yaklaşık formülleri.
export const RAD = Math.PI / 180, DER = 180 / Math.PI;
const sin = (d) => Math.sin(d * RAD), cos = (d) => Math.cos(d * RAD);
export const norm360 = (d) => ((d % 360) + 360) % 360;
const norm180 = (d) => ((((d + 180) % 360) + 360) % 360) - 180;

export const julyenGunu = (t) => t.getTime() / 86400000 + 2440587.5;
export const yuzyil = (jd) => (jd - 2451545.0) / 36525;

// Greenwich ortalama yıldız zamanı (derece), Meeus 12.4
export function gmst(jd) {
  const T = yuzyil(jd);
  return norm360(280.46061837 + 360.98564736629 * (jd - 2451545) + 0.000387933 * T * T - (T * T * T) / 38710000);
}
export const yerelYildizZamani = (jd, boylam) => norm360(gmst(jd) + boylam);

// Ortalama ekliptik eğikliği
export const egiklik = (jd) => 23.439291 - 0.0130042 * yuzyil(jd);

export function ekliptiktenEkvatoral(lam, bet, eps) {
  const ra = Math.atan2(sin(lam) * cos(eps) - Math.tan(bet * RAD) * sin(eps), cos(lam)) * DER;
  const dec = Math.asin(sin(bet) * cos(eps) + cos(bet) * sin(eps) * sin(lam)) * DER;
  return { ra: norm360(ra), dec };
}

// J2000 → tarih ekinoksu presesyonu (Meeus 21.2–21.4)
export function presesyon(ra, dec, jd) {
  const T = yuzyil(jd), sn = T / 3600;
  const zeta = (2306.2181 + 0.30188 * T + 0.017998 * T * T) * sn;
  const z = (2306.2181 + 1.09468 * T + 0.018203 * T * T) * sn;
  const teta = (2004.3109 - 0.42665 * T - 0.041833 * T * T) * sn;
  const A = cos(dec) * sin(ra + zeta);
  const B = cos(teta) * cos(dec) * cos(ra + zeta) - sin(teta) * sin(dec);
  const C = sin(teta) * cos(dec) * cos(ra + zeta) + cos(teta) * sin(dec);
  return { ra: norm360(Math.atan2(A, B) * DER + z), dec: Math.asin(Math.max(-1, Math.min(1, C))) * DER };
}

// Ekvatoral (tarih) → ufuk koordinatları. Azimut kuzeyden doğuya.
export function ufukKoordinati(ra, dec, lst, enlem) {
  const H = lst - ra;
  const alt = Math.asin(sin(enlem) * sin(dec) + cos(enlem) * cos(dec) * cos(H)) * DER;
  const az = Math.atan2(-cos(dec) * sin(H), sin(dec) * cos(enlem) - cos(dec) * sin(enlem) * cos(H)) * DER;
  return { alt, az: norm360(az) };
}
export function ekvatoralKoordinat(alt, az, lst, enlem) {
  const dec = Math.asin(sin(enlem) * sin(alt) + cos(enlem) * cos(alt) * cos(az)) * DER;
  const H = Math.atan2(-sin(az) * cos(alt), sin(alt) * cos(enlem) - cos(alt) * sin(enlem) * cos(az)) * DER;
  return { ra: norm360(lst - H), dec };
}
// Atmosferik kırılma (Bennett), görünür yüksekliğe eklenir
export const kirilma = (alt) => (alt < -1.5 ? 0 : 1.02 / Math.tan((alt + 10.3 / (alt + 5.11)) * RAD) / 60);

// --- Standish Kepler elemanları (J2000 ekliptik, 1800–2050) ---
const ELEMAN = {
  merkur: [[0.38709927, 0.20563593, 7.00497902, 252.2503235, 77.45779628, 48.33076593], [0.00000037, 0.00001906, -0.00594749, 149472.67411175, 0.16047689, -0.12534081]],
  venus: [[0.72333566, 0.00677672, 3.39467605, 181.9790995, 131.60246718, 76.67984255], [0.0000039, -0.00004107, -0.0007889, 58517.81538729, 0.00268329, -0.27769418]],
  dunya: [[1.00000261, 0.01671123, -0.00001531, 100.46457166, 102.93768193, 0], [0.00000562, -0.00004392, -0.01294668, 35999.37244981, 0.32327364, 0]],
  mars: [[1.52371034, 0.0933941, 1.84969142, -4.55343205, -23.94362959, 49.55953891], [0.00001847, 0.00007882, -0.00813131, 19140.30268499, 0.44441088, -0.29257343]],
  jupiter: [[5.202887, 0.04838624, 1.30439695, 34.39644051, 14.72847983, 100.47390909], [-0.00011607, -0.00013253, -0.00183714, 3034.74612775, 0.21252668, 0.20469106]],
  saturn: [[9.53667594, 0.05386179, 2.48599187, 49.95424423, 92.59887831, 113.66242448], [-0.0012506, -0.00050991, 0.00193609, 1222.49362201, -0.41897216, -0.28867794]],
  uranus: [[19.18916464, 0.04725744, 0.77263783, 313.23810451, 170.9542763, 74.01692503], [-0.00196176, -0.00004397, -0.00242939, 428.48202785, 0.40805281, 0.04240589]],
  neptun: [[30.06992276, 0.00859048, 1.77004347, -55.12002969, 44.96476227, 131.78422574], [0.00026291, 0.00005105, 0.00035372, 218.45945325, -0.32241464, -0.00508664]],
};
function heliosentrik(ad, T) {
  const [e0, r] = ELEMAN[ad];
  const [a, e, I, L, wbar, O] = e0.map((v, i) => v + r[i] * T);
  const w = wbar - O, M = norm180(L - wbar);
  let E = M + DER * e * sin(M);
  for (let i = 0; i < 8; i++) { const dE = (M - (E - DER * e * sin(E))) / (1 - e * cos(E)); E += dE; if (Math.abs(dE) < 1e-7) break; }
  const xp = a * (cos(E) - e), yp = a * Math.sqrt(1 - e * e) * sin(E);
  const x = (cos(w) * cos(O) - sin(w) * sin(O) * cos(I)) * xp + (-sin(w) * cos(O) - cos(w) * sin(O) * cos(I)) * yp;
  const y = (cos(w) * sin(O) + sin(w) * cos(O) * cos(I)) * xp + (-sin(w) * sin(O) + cos(w) * cos(O) * cos(I)) * yp;
  const z = sin(w) * sin(I) * xp + cos(w) * sin(I) * yp;
  return { x, y, z };
}

// --- Fiziksel veriler: NASA Planetary Fact Sheet (nssdc.gsfc.nasa.gov/planetary/factsheet) ---
export const GEZEGEN_FIZIK = {
  merkur: { ad: 'Merkür', cap: 4879, kutle: 0.33, yogunluk: 5429, yorunge: 88.0, donme: 1407.6, sicaklik: 167, uydu: 0 },
  venus: { ad: 'Venüs', cap: 12104, kutle: 4.87, yogunluk: 5243, yorunge: 224.7, donme: -5832.5, sicaklik: 464, uydu: 0 },
  dunya: { ad: 'Dünya', cap: 12756, kutle: 5.97, yogunluk: 5514, yorunge: 365.2, donme: 23.9, sicaklik: 15, uydu: 1 },
  mars: { ad: 'Mars', cap: 6792, kutle: 0.642, yogunluk: 3934, yorunge: 687.0, donme: 24.6, sicaklik: -65, uydu: 2 },
  jupiter: { ad: 'Jüpiter', cap: 142984, kutle: 1898, yogunluk: 1326, yorunge: 4331, donme: 9.9, sicaklik: -110, uydu: null },
  saturn: { ad: 'Satürn', cap: 120536, kutle: 568, yogunluk: 687, yorunge: 10747, donme: 10.7, sicaklik: -140, uydu: null },
  uranus: { ad: 'Uranüs', cap: 51118, kutle: 86.8, yogunluk: 1270, yorunge: 30589, donme: -17.2, sicaklik: -195, uydu: null },
  neptun: { ad: 'Neptün', cap: 49528, kutle: 102, yogunluk: 1638, yorunge: 59800, donme: 16.1, sicaklik: -200, uydu: null },
  ay: { ad: 'Ay', cap: 3475, kutle: 0.073, yogunluk: 3344, yorunge: 27.3, donme: 655.7, sicaklik: -20, uydu: null },
  gunes: { ad: 'Güneş', cap: 1392700, kutle: 1988500, yogunluk: 1408, yorunge: null, donme: 609.12, sicaklik: 5505, uydu: null },
};
const AU_KM = 149597870.7;

// Güneş (Astronomical Almanac düşük doğruluk)
export function gunes(jd) {
  const n = jd - 2451545.0;
  const L = norm360(280.46 + 0.9856474 * n), g = norm360(357.528 + 0.9856003 * n);
  const lam = L + 1.915 * sin(g) + 0.02 * sin(2 * g);
  const R = 1.00014 - 0.01671 * cos(g) - 0.00014 * cos(2 * g);
  const eps = 23.439 - 0.0000004 * n;
  return { lam: norm360(lam), bet: 0, R, ...ekliptiktenEkvatoral(lam, 0, eps) };
}

// Ay (Astronomical Almanac düşük doğruluk, ~0,3°)
export function ay(jd) {
  const T = yuzyil(jd);
  const lam = 218.32 + 481267.881 * T + 6.29 * sin(135.0 + 477198.87 * T) - 1.27 * sin(259.3 - 413335.36 * T) + 0.66 * sin(235.7 + 890534.22 * T) +
    0.21 * sin(269.9 + 954397.74 * T) - 0.19 * sin(357.5 + 35999.05 * T) - 0.11 * sin(186.5 + 966404.03 * T);
  const bet = 5.13 * sin(93.3 + 483202.02 * T) + 0.28 * sin(228.2 + 960400.89 * T) - 0.28 * sin(318.3 + 6003.15 * T) - 0.17 * sin(217.6 - 407332.21 * T);
  const par = 0.9508 + 0.0518 * cos(135.0 + 477198.87 * T) + 0.0095 * cos(259.3 - 413335.36 * T) + 0.0078 * cos(235.7 + 890534.22 * T) + 0.0028 * cos(269.9 + 954397.74 * T);
  const uzaklikKm = 6378.14 / Math.sin(par * RAD);
  return { lam: norm360(lam), bet, paralaks: par, uzaklikKm, ...ekliptiktenEkvatoral(norm360(lam), bet, egiklik(jd)) };
}

// Gezegen: yer merkezli görünür konum (ışık zamanı düzeltmeli)
export function gezegen(ad, jd) {
  const T0 = yuzyil(jd), d = heliosentrik('dunya', T0);
  let p = heliosentrik(ad, T0), D = 0;
  for (let i = 0; i < 2; i++) {
    const dx = p.x - d.x, dy = p.y - d.y, dz = p.z - d.z;
    D = Math.hypot(dx, dy, dz);
    p = heliosentrik(ad, yuzyil(jd - 0.0057755183 * D));
  }
  const x = p.x - d.x, y = p.y - d.y, z = p.z - d.z;
  D = Math.hypot(x, y, z);
  const r = Math.hypot(p.x, p.y, p.z), R = Math.hypot(d.x, d.y, d.z);
  const lam = norm360(Math.atan2(y, x) * DER), bet = Math.asin(z / D) * DER;
  const j2000 = ekliptiktenEkvatoral(lam, bet, 23.4392911);
  const faz = Math.acos(Math.max(-1, Math.min(1, (r * r + D * D - R * R) / (2 * r * D)))) * DER;
  return { lam, bet, r, D, faz, j2000 };
}

function kadir(ad, r, D, i, B = 0) {
  const k = 5 * Math.log10(r * D);
  switch (ad) {
    case 'merkur': return -0.42 + k + 0.038 * i - 0.000273 * i * i + 0.000002 * i ** 3;
    case 'venus': return -4.4 + k + 0.0009 * i + 0.000239 * i * i - 0.00000065 * i ** 3;
    case 'mars': return -1.52 + k + 0.016 * i;
    case 'jupiter': return -9.4 + k + 0.005 * i;
    case 'saturn': return -8.88 + k + 0.044 * i - 2.6 * Math.abs(sin(B)) + 1.25 * sin(B) ** 2;
    case 'uranus': return -7.19 + k;
    case 'neptun': return -6.87 + k;
    default: return null;
  }
}

// Satürn halka düzleminin Dünya'dan görünen eğimi (Meeus 45, yaklaşık)
export function saturnHalkaEgimi(lam, bet, jd) {
  const T = yuzyil(jd);
  const i = 28.075216 - 0.012998 * T + 0.000004 * T * T, O = 169.50847 + 1.394681 * T + 0.000412 * T * T;
  return Math.asin(sin(i) * cos(bet) * sin(lam - O) - cos(i) * sin(bet)) * DER;
}

// Galile uyduları (Meeus 44 düşük doğruluk). X batı(+), Y kuzey(+); birim: Jüpiter ekvator yarıçapı
export function galileUydulari(jd) {
  const d = jd - 2451545.0;
  const V = 172.74 + 0.00111588 * d, M = 357.529 + 0.9856003 * d;
  const N = 20.02 + 0.0830853 * d + 0.329 * sin(V), J = 66.115 + 0.9025179 * d - 0.329 * sin(V);
  const A = 1.915 * sin(M) + 0.02 * sin(2 * M), B = 5.555 * sin(N) + 0.168 * sin(2 * N);
  const K = J + A - B, R = 1.00014 - 0.01671 * cos(M) - 0.00014 * cos(2 * M), r = 5.20872 - 0.25208 * cos(N) - 0.00611 * cos(2 * N);
  const Dl = Math.sqrt(r * r + R * R - 2 * r * R * cos(K)), psi = Math.asin((R / Dl) * sin(K)) * DER;
  const lam = 34.35 + 0.083091 * d + 0.329 * sin(V) + B, De = 3.12 * sin(lam + 42.8);
  const t = d - Dl / 173;
  let u1 = 163.8069 + 203.4058646 * t + psi - B, u2 = 358.414 + 101.2916335 * t + psi - B, u3 = 5.7176 + 50.234518 * t + psi - B, u4 = 224.8092 + 21.48798 * t + psi - B;
  const G = 331.18 + 50.310482 * t, H = 87.45 + 21.569231 * t;
  const k1 = 0.473 * sin(2 * (u1 - u2)), k2 = 1.065 * sin(2 * (u2 - u3)), k3 = 0.165 * sin(G), k4 = 0.843 * sin(H);
  const r1 = 5.9057 - 0.0244 * cos(2 * (u1 - u2)), r2 = 9.3966 - 0.0882 * cos(2 * (u2 - u3)), r3 = 14.9883 - 0.0216 * cos(G), r4 = 26.3627 - 0.1939 * cos(H);
  u1 += k1; u2 += k2; u3 += k3; u4 += k4;
  const k = (ad, u, rr) => ({ ad, X: rr * sin(u), Y: -rr * cos(u) * sin(De), onde: cos(u) > 0 });
  return [k('Io', u1, r1), k('Europa', u2, r2), k('Ganymede', u3, r3), k('Callisto', u4, r4)];
}

// Tüm Güneş Sistemi cisimleri: tarih ekvatoral + ufuk konumu
export const SISTEM_IDLERI = ['gunes', 'ay', 'merkur', 'venus', 'mars', 'jupiter', 'saturn', 'uranus', 'neptun'];
export function gunesSistemi(zaman, konum) {
  const jd = julyenGunu(zaman), lst = yerelYildizZamani(jd, konum.boylam), eps = egiklik(jd);
  const g = gunes(jd), sonuc = {};
  const ufuk = (ra, dec) => { const h = ufukKoordinati(ra, dec, lst, konum.enlem); return { ...h, altGorunur: h.alt + kirilma(h.alt) }; };
  sonuc.gunes = { id: 'gunes', ad: 'Güneş', ra: g.ra, dec: g.dec, uzaklikAU: g.R, cap: (2 * 959.63) / g.R, kadir: -26.74, ...ufuk(g.ra, g.dec) };
  const a = ay(jd);
  const ah = ufukKoordinati(a.ra, a.dec, lst, konum.enlem);
  ah.alt -= a.paralaks * Math.cos(ah.alt * RAD); // topo-merkezli paralaks
  const elong = Math.acos(cos(a.bet) * cos(a.lam - g.lam)) * DER;
  const fazAcisi = 180 - elong - 0.1468 * ((1 - 0.0549 * sin(elong)) / (1 - 0.0167 * sin(elong))) * sin(elong);
  const aydinlik = (1 + cos(fazAcisi)) / 2;
  const buyuyen = norm360(a.lam - g.lam) < 180;
  sonuc.ay = { id: 'ay', ad: 'Ay', ra: a.ra, dec: a.dec, uzaklikKm: a.uzaklikKm, cap: (2 * Math.atan(1737.4 / a.uzaklikKm) * DER * 3600), aydinlik, buyuyen, fazAcisi, kadir: -12.7 + 0.026 * Math.abs(fazAcisi) + 4e-9 * fazAcisi ** 4, ...ah, altGorunur: ah.alt + kirilma(ah.alt) };
  for (const id of ['merkur', 'venus', 'mars', 'jupiter', 'saturn', 'uranus', 'neptun']) {
    const p = gezegen(id, jd), q = presesyon(p.j2000.ra, p.j2000.dec, jd);
    const B = id === 'saturn' ? saturnHalkaEgimi(p.lam, p.bet, jd) : null;
    sonuc[id] = {
      id, ad: GEZEGEN_FIZIK[id].ad, ra: q.ra, dec: q.dec, raJ2000: p.j2000.ra, decJ2000: p.j2000.dec, uzaklikAU: p.D, gunesUzakligiAU: p.r,
      cap: (GEZEGEN_FIZIK[id].cap / (p.D * AU_KM)) * DER * 3600, faz: p.faz, aydinlik: (1 + cos(p.faz)) / 2, kadir: kadir(id, p.r, p.D, p.faz, B ?? 0), halkaEgimi: B,
      elongasyon: Math.acos(Math.max(-1, Math.min(1, (g.R ** 2 + p.D ** 2 - p.r ** 2) / (2 * g.R * p.D)))) * DER,
      ...ufuk(q.ra, q.dec),
    };
  }
  sonuc._meta = { jd, lst, eps };
  return sonuc;
}

// Güneş yüksekliğine göre gökyüzü durumu
export function karanlik(gunesAlt) {
  if (gunesAlt > 0) return { ad: 'Gündüz', seviye: 0 };
  if (gunesAlt > -6) return { ad: 'Sivil alacakaranlık', seviye: 1 };
  if (gunesAlt > -12) return { ad: 'Denizci alacakaranlığı', seviye: 2 };
  if (gunesAlt > -18) return { ad: 'Astronomik alacakaranlık', seviye: 3 };
  return { ad: 'Astronomik karanlık', seviye: 4 };
}

// Doğuş / batış / meridyen geçişi: 5 dakikalık örnekleme + doğrusal ara değer
export function dogusBatis(zaman, konum, fn, esik = -0.5667) {
  const bas = new Date(zaman); bas.setUTCHours(bas.getUTCHours() - 12, 0, 0, 0);
  let onceki = null, dogus = null, batis = null, gecis = null, enYuksek = -90;
  for (let i = 0; i <= 288; i++) {
    const t = new Date(bas.getTime() + i * 300e3), h = fn(t);
    if (onceki) {
      if (onceki.alt < esik && h.alt >= esik && !dogus) dogus = new Date(onceki.t.getTime() + ((esik - onceki.alt) / (h.alt - onceki.alt)) * 300e3);
      if (onceki.alt >= esik && h.alt < esik && !batis) batis = new Date(onceki.t.getTime() + ((onceki.alt - esik) / (onceki.alt - h.alt)) * 300e3);
    }
    if (h.alt > enYuksek) { enYuksek = h.alt; gecis = t; }
    onceki = { t, alt: h.alt };
  }
  return { dogus, batis, gecis, enYuksek };
}

// Biçimlendirme
const iki = (n) => String(n).padStart(2, '0');
export function saatAcisi(derece, ondalik = 1) {
  const h = norm360(derece) / 15, s = Math.floor(h), m = Math.floor((h - s) * 60), sn = ((h - s) * 60 - m) * 60;
  return `${iki(s)}ˢ ${iki(m)}ᵈ ${sn.toFixed(ondalik).padStart(ondalik ? 3 + ondalik : 2, '0')}ˢⁿ`;
}
export function derece(d, ondalik = 0) {
  const isaret = d < 0 ? '−' : '+', a = Math.abs(d), g = Math.floor(a), m = Math.floor((a - g) * 60), s = ((a - g) * 60 - m) * 60;
  return `${isaret}${iki(g)}° ${iki(m)}′ ${s.toFixed(ondalik).padStart(ondalik ? 3 + ondalik : 2, '0')}″`;
}
export function acisalBoyut(sn) {
  if (sn >= 3600) return `${(sn / 3600).toFixed(2)}°`;
  if (sn >= 60) return `${(sn / 60).toFixed(1)}′`;
  return `${sn.toFixed(1)}″`;
}
export const yonAdi = (az) => ['K', 'KKD', 'KD', 'DKD', 'D', 'DGD', 'GD', 'GGD', 'G', 'GGB', 'GB', 'BGB', 'B', 'BKB', 'KB', 'KKB'][Math.round(norm360(az) / 22.5) % 16];
// B−V renk indeksinden yaklaşık yıldız rengi
export function yildizRengi(bv) {
  if (bv == null || !Number.isFinite(bv)) return [255, 250, 240];
  const t = Math.max(-0.4, Math.min(2.0, bv));
  const stops = [[-0.4, [155, 176, 255]], [0, [202, 216, 255]], [0.4, [248, 247, 255]], [0.6, [255, 244, 234]], [0.9, [255, 230, 196]], [1.4, [255, 204, 144]], [2.0, [255, 170, 110]]];
  for (let i = 1; i < stops.length; i++) if (t <= stops[i][0]) {
    const [a, ca] = stops[i - 1], [b, cb] = stops[i], f = (t - a) / (b - a);
    return ca.map((c, k) => Math.round(c + (cb[k] - c) * f));
  }
  return stops.at(-1)[1];
}
