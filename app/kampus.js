// Astronomer Observatory — kampüs dış çevresi.
// Yollar ve işaretlemeler, otoparklar, ana giriş kapısı ve güvenlik noktası, tabelalar,
// araçlar (LOD + örnekleme), bitki örtüsü, kampüs donatıları ve gözlem sahası eklentileri.
// Ana sayfadaki yardımcılar bağlam (c) nesnesiyle verilir; bina ve iç mekân koduna dokunulmaz.
import * as THREE from 'three';
import { HDRLoader } from 'three/addons/loaders/HDRLoader.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { aracUret, aracMalzemeleri, ARAC_TIPLERI, ARAC_RENKLERI } from './arac.js?v=4';
import { agacUret, agacMalzemeleri, AGAC_TURLERI, caliUret, obekUret, citUret, bitkiZamani } from './bitki.js?v=4';

const PI = Math.PI, G = -0.32;
const DOKULAR = ['asphalt_02_diff', 'asphalt_02_nor', 'asphalt_02_rough', 'leafy_grass_diff', 'leafy_grass_nor', 'concrete_pavers_diff', 'concrete_pavers_nor', 'herringbone_pavement_03_diff', 'herringbone_pavement_03_nor', 'bark_brown_02_diff', 'bark_brown_02_nor', 'pine_bark_diff', 'pine_bark_nor', 'gravel_floor_02_diff', 'gravel_floor_02_nor', 'wood_chips_diff', 'wood_chips_nor'];
const MODELLER = ['shrub_02', 'shrub_03', 'fern_02', 'flower_ursinia', 'planter_box_02', 'rock_moss_set_01'];
// Telefonlarda yalnızca kayalar yüklenir; yakın plan bitki modellerinin yerini prosedürel karşılıkları alır
const MODELLER_MOBIL = ['rock_moss_set_01'];

// ------------------------------------------------------------
// Varlık yükleme (Poly Haven, CC0): dokular, HDRI, glTF modeller
// ------------------------------------------------------------
function modelHazirla(gltf) {
  gltf.scene.updateMatrixWorld(true);
  const v = [];
  gltf.scene.traverse((o) => {
    if (!o.isMesh) return;
    const g = o.geometry.clone(), m = o.matrixWorld.clone(); m.setPosition(0, 0, 0); g.applyMatrix4(m);
    g.computeBoundingBox(); const b = g.boundingBox;
    g.translate(-(b.min.x + b.max.x) / 2, -Math.max(b.min.y, -0.02), -(b.min.z + b.max.z) / 2); g.computeBoundingBox(); g.computeBoundingSphere();
    const mat = o.material;
    if (mat.transparent || mat.alphaTest > 0) { mat.transparent = false; mat.alphaTest = 0.45; mat.depthWrite = true; mat.side = THREE.DoubleSide; }
    v.push({ ad: o.parent?.name || o.name, geometri: g, malzeme: mat, boy: g.boundingBox.max.y, yari: Math.max(g.boundingBox.max.x, g.boundingBox.max.z) });
  });
  v.sort((a, b) => a.ad.localeCompare(b.ad));
  return v;
}
export async function varliklariYukle(renderer, { mobil = false } = {}) {
  const V = { doku: {}, model: {}, ortam: null, gok: null, hatalar: [] };
  const tl = new THREE.TextureLoader(), isler = [], an = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  for (const ad of DOKULAR) {
    if (mobil && ad.endsWith('_nor') && !ad.startsWith('asphalt')) continue;
    // Telefonlarda 512 piksellik dokular (toplam ≈1 MB) kullanılır
    isler.push(tl.loadAsync(`/astronomer-observatory/models/dokular/${mobil ? 'm/' : ''}${ad}.jpg`).then((t) => { if (ad.endsWith('_diff')) t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = an; V.doku[ad] = t; }).catch(() => V.hatalar.push(ad)));
  }
  isler.push(tl.loadAsync(mobil ? '/astronomer-observatory/models/hdri/gok_2k.jpg' : '/astronomer-observatory/models/hdri/gok_4k.jpg').then((t) => { t.colorSpace = THREE.SRGBColorSpace; t.wrapS = THREE.RepeatWrapping; t.generateMipmaps = false; t.minFilter = THREE.LinearFilter; V.gok = t; }).catch(() => V.hatalar.push('gok_4k')));
  isler.push(new HDRLoader().loadAsync(mobil ? '/astronomer-observatory/models/hdri/ortam_512.hdr' : '/astronomer-observatory/models/hdri/kloofendal_48d_partly_cloudy_puresky_1k.hdr').then((t) => { t.mapping = THREE.EquirectangularReflectionMapping; const p = new THREE.PMREMGenerator(renderer); V.ortam = p.fromEquirectangular(t).texture; t.dispose(); p.dispose(); }).catch(() => V.hatalar.push('hdri')));
  const gl = new GLTFLoader();
  for (const id of mobil ? MODELLER_MOBIL : MODELLER) isler.push(gl.loadAsync(`/astronomer-observatory/models/polyhaven/${id}/${id}.gltf`).then((g) => { V.model[id] = modelHazirla(g); }).catch(() => V.hatalar.push(id)));
  await Promise.all(isler);
  if (V.hatalar.length) console.warn('[kampüs] yüklenemeyen varlıklar (prosedürel yedek kullanılır):', V.hatalar.join(', '));
  return V;
}

// ------------------------------------------------------------
// Uzaklığa göre ayrıntı seviyesi seçen örnekleyici (LOD + instancing)
// ------------------------------------------------------------
const _renk = new THREE.Color();
export class LodCogul {
  // seviyeler: [{ uzaklik, parcalar: [{ geometri, malzeme, renkli, golge, aoDisi }] }]
  constructor(seviyeler) { this.sv = seviyeler; this.o = []; }
  ekle(m, renk = null) { this.o.push({ m, r: renk, x: m.elements[12], y: m.elements[13], z: m.elements[14] }); return this; }
  insa(ebeveyn, aoDisi) {
    const n = this.o.length; if (!n) return;
    const kutu = new THREE.Box3(); for (const o of this.o) kutu.expandByPoint(_v.set(o.x, o.y, o.z));
    const kure = kutu.getBoundingSphere(new THREE.Sphere()); kure.radius += 16;
    for (const s of this.sv) s.ag = s.parcalar.filter((p) => p.geometri).map((p) => {
      const im = new THREE.InstancedMesh(p.geometri, p.malzeme, n);
      im.count = 0; im.castShadow = p.golge !== false; im.receiveShadow = true; im.boundingSphere = kure.clone();
      if (p.renkli) im.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(n * 3).fill(1), 3);
      if (p.aoDisi) aoDisi.push(im);
      ebeveyn.add(im); return { im, renkli: !!p.renkli };
    });
    this.guncelle(null);
  }
  guncelle(k) {
    if (!this.o.length) return;
    const say = this.sv.map(() => 0);
    for (const o of this.o) {
      let L = this.sv.length - 1;
      if (k) { const d2 = (o.x - k.x) ** 2 + (o.y - k.y) ** 2 + (o.z - k.z) ** 2; L = this.sv.findIndex((s) => d2 < s.uzaklik * s.uzaklik); if (L < 0) continue; }
      const i = say[L]++;
      for (const a of this.sv[L].ag) { a.im.setMatrixAt(i, o.m); if (a.renkli && o.r !== null) a.im.setColorAt(i, _renk.set(o.r)); }
    }
    this.sv.forEach((s, L) => { for (const a of s.ag) { a.im.count = say[L]; a.im.visible = say[L] > 0; a.im.instanceMatrix.needsUpdate = true; if (a.im.instanceColor) a.im.instanceColor.needsUpdate = true; } });
  }
}
const _v = new THREE.Vector3();

// ------------------------------------------------------------
// Kampüs kurucu
// ------------------------------------------------------------
export function kampusOlustur(c) {
  const { statik, C, M, D, GEO, mx, carp, kutu, silindir, kure, cubuk, yerlestir, duzlem, std, tekrarli, tuval, rng, ozet, YAZI, Carpisma, Yerlesim, ODA, sokakLambasi, babaIsik, bank, refraktor, camEkle, MOBIL, V, animasyonlar, aoDisi, kameraAl } = c;
  const BIRIM = new THREE.Matrix4();
  const disMalz = []; // HDRI yansıması gece kısılır
  const ortamli = (m, guc = 1) => { if (V.ortam) { m.envMap = V.ortam; m.envMapIntensity = guc; m.userData.ortamGuc = guc; disMalz.push(m); } return m; };
  const K = { araclar: [], agaclar: [], lodlar: [], gece: new THREE.Group(), sayac: {} };
  K.gece.visible = false; statik.add(K.gece);

  // ---------- Malzemeler ----------
  const dk = (ad) => V.doku[ad] ?? null;
  const kop = (t, rx, ry) => { const k = t.clone(); k.repeat.set(rx, ry); k.needsUpdate = true; return k; };
  const YUZEY = { asfalt: ['asphalt_02', 4.2, 0.95, 0.8, 0xd8d8d8], parke: ['concrete_pavers', 2.4, 0.88, 0.9, null], balik: ['herringbone_pavement_03', 2.6, 0.86, 0.9, null], cakil: ['gravel_floor_02', 2.6, 0.96, 1, null], malc: ['wood_chips', 1.7, 0.98, 1, 0xb8a898], cim: ['leafy_grass', 3.4, 0.97, 1, null] };
  const YUZEY_RENK = { parke: [1.38, 1.5, 1.66], balik: [1.5, 1.42, 1.38], cakil: [1.15, 1.12, 1.05], cim: [0.6, 1.12, 0.78] };
  K.yuzey = (tur, w, d, renk = null) => {
    const [ad, boy, puruz, nGuc, vars] = YUZEY[tur], diff = dk(`${ad}_diff`), nor = dk(`${ad}_nor`), rough = dk(`${ad}_rough`);
    const m = new THREE.MeshStandardMaterial({ roughness: puruz, metalness: 0 });
    if (diff) {
      m.map = kop(diff, w / boy, d / boy);
      if (renk !== null) m.color.set(renk); else if (YUZEY_RENK[tur]) m.color.setRGB(...YUZEY_RENK[tur]); else if (vars) m.color.set(vars);
      if (nor) { m.normalMap = kop(nor, w / boy, d / boy); m.normalScale.set(nGuc, nGuc); }
      if (rough) { m.roughnessMap = kop(rough, w / boy, d / boy); m.roughness = 1; }
    } else {
      // Yedek: tuval dokuları
      if (tur === 'asfalt') m.map = tekrarli(D.asfalt, w / 8, d / 8);
      else if (tur === 'parke' || tur === 'balik') m.map = tekrarli(D.kaldirim, w / 4, d / 4);
      else m.color.set({ cim: 0x7f9270, malc: 0x5a4636, cakil: 0xb9b3a6 }[tur] ?? 0x888888);
    }
    return ortamli(m, 0.5);
  };
  K.duz = (tur, x0, x1, z0, z1, y = G, renk = null) => duzlem(K.yuzey(tur, Math.abs(x1 - x0), Math.abs(z1 - z0), renk), (x0 + x1) / 2, y, (z0 + z1) / 2, Math.abs(x1 - x0), Math.abs(z1 - z0));
  Object.assign(M, {
    boyaMavi: std(0x1f5fbf, 0.7), boyaYesil: std(0x2f9e5b, 0.7), boyaSari: std(0xe6b422, 0.7), boyaKirmizi: std(0xc8372d, 0.55),
    kirmiziIsik: new THREE.MeshStandardMaterial({ color: 0x220404, emissive: 0xff2a1a, emissiveIntensity: 0.15, roughness: 0.5 }),
    yesilLed: new THREE.MeshStandardMaterial({ color: 0x052010, emissive: 0x35e07a, emissiveIntensity: 1.2 }),
    paslanmaz: ortamli(std(0xc9ccd0, 0.3, 0.9), 0.9),
    betonAcik: std(0xcfcdc8, 0.9),
    bayrak: new THREE.MeshStandardMaterial({ color: 0x1f3a5f, roughness: 0.8, side: THREE.DoubleSide }),
  });
  const AM = aracMalzemeleri(V.ortam); for (const m of Object.values(AM)) if (V.ortam) { m.userData.ortamGuc = 1; disMalz.push(m); }
  const BM = agacMalzemeleri(V.ortam, V.doku);
  if (V.ortam) for (const m of [...Object.values(BM.govde), ...Object.values(BM.yaprak), BM.cit]) { m.userData.ortamGuc = m.envMapIntensity; disMalz.push(m); }
  ortamli(M.kubbe, 0.8);

  // ---------- Zemin işaretleri ve tabela dokuları ----------
  const isaretDoku = {
    ok: () => tuval(128, 256, (g) => { g.fillStyle = '#fff'; g.beginPath(); g.moveTo(64, 8); g.lineTo(116, 96); g.lineTo(82, 96); g.lineTo(82, 248); g.lineTo(46, 248); g.lineTo(46, 96); g.lineTo(12, 96); g.closePath(); g.fill(); }),
    engelli: () => tuval(256, 256, (g) => { g.strokeStyle = g.fillStyle = '#fff'; g.lineCap = 'round'; g.lineJoin = 'round'; g.lineWidth = 18; g.beginPath(); g.arc(118, 52, 20, 0, 2 * PI); g.fill(); g.beginPath(); g.moveTo(118, 84); g.lineTo(122, 150); g.lineTo(178, 150); g.lineTo(204, 212); g.stroke(); g.beginPath(); g.moveTo(122, 112); g.lineTo(172, 112); g.stroke(); g.beginPath(); g.arc(112, 172, 58, 0.25, 4.3); g.stroke(); }),
    sarj: () => tuval(256, 256, (g) => { g.fillStyle = '#fff'; g.beginPath(); g.moveTo(150, 20); g.lineTo(70, 140); g.lineTo(118, 140); g.lineTo(96, 236); g.lineTo(190, 104); g.lineTo(138, 104); g.closePath(); g.fill(); }),
    dur: () => tuval(256, 128, (g) => { g.fillStyle = '#fff'; g.font = `800 104px ${YAZI}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('DUR', 128, 68); }),
    yirmi: () => tuval(256, 256, (g) => { g.strokeStyle = '#fff'; g.lineWidth = 16; g.beginPath(); g.ellipse(128, 128, 104, 116, 0, 0, 2 * PI); g.stroke(); g.fillStyle = '#fff'; g.font = `800 120px ${YAZI}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('20', 128, 136); }),
    tarama: () => tuval(128, 128, (g) => { g.strokeStyle = '#fff'; g.lineWidth = 14; for (let i = -128; i < 256; i += 44) { g.beginPath(); g.moveTo(i, 132); g.lineTo(i + 132, 0); g.stroke(); } }),
  };
  const isaretMalz = {};
  K.isaret = (tur, x, z, ry, w, d, renk = 0xf1f1ee) => {
    const a = `${tur}:${renk}`;
    isaretMalz[a] ??= new THREE.MeshStandardMaterial({ map: isaretDoku[tur](), color: renk, transparent: true, alphaTest: 0.35, roughness: 0.75, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    C.ekle(`isaret:${a}`, GEO.duzlem, isaretMalz[a], mx(x, G + 0.011, z, -PI / 2, ry, 0, w, d, 1, 'YXZ'), null, false);
  };
  const cizgi = (x, z, w, d, ry = 0, mat = M.yolBoya) => C.ekle(mat === M.yolBoya ? 'yolCizgi' : `yc:${mat.uuid}`, GEO.kutu, mat, mx(x, G + 0.008, z, 0, ry, 0, w, 0.01, d), null, false);

  const yuvarlakTabela = (ciz) => tuval(256, 256, (g, w, h) => { g.clearRect(0, 0, w, h); ciz(g, w, h); });
  const tabelaDoku = {
    hiz20: () => yuvarlakTabela((g) => { g.fillStyle = '#d62828'; g.beginPath(); g.arc(128, 128, 124, 0, 2 * PI); g.fill(); g.fillStyle = '#fff'; g.beginPath(); g.arc(128, 128, 96, 0, 2 * PI); g.fill(); g.fillStyle = '#111'; g.font = `800 120px ${YAZI}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('20', 128, 136); }),
    dur: () => yuvarlakTabela((g) => { g.fillStyle = '#c62828'; g.beginPath(); for (let i = 0; i < 8; i++) { const a = PI / 8 + (i * PI) / 4; g.lineTo(128 + Math.cos(a) * 126, 128 + Math.sin(a) * 126); } g.closePath(); g.fill(); g.strokeStyle = '#fff'; g.lineWidth = 8; g.beginPath(); for (let i = 0; i < 8; i++) { const a = PI / 8 + (i * PI) / 4; g.lineTo(128 + Math.cos(a) * 112, 128 + Math.sin(a) * 112); } g.closePath(); g.stroke(); g.fillStyle = '#fff'; g.font = `800 84px ${YAZI}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('DUR', 128, 134); }),
    yaya: () => yuvarlakTabela((g) => { g.fillStyle = '#1557b0'; g.fillRect(4, 4, 248, 248); g.fillStyle = '#fff'; g.beginPath(); g.moveTo(128, 30); g.lineTo(232, 214); g.lineTo(24, 214); g.closePath(); g.fill(); g.fillStyle = '#111'; g.beginPath(); g.arc(128, 92, 13, 0, 2 * PI); g.fill(); g.strokeStyle = '#111'; g.lineWidth = 12; g.lineCap = 'round'; g.beginPath(); g.moveTo(128, 110); g.lineTo(126, 152); g.lineTo(104, 196); g.moveTo(126, 152); g.lineTo(150, 196); g.moveTo(104, 136); g.lineTo(128, 118); g.lineTo(152, 140); g.stroke(); }),
    park: () => yuvarlakTabela((g) => { g.fillStyle = '#1557b0'; g.fillRect(4, 4, 248, 248); g.fillStyle = '#fff'; g.font = `800 190px ${YAZI}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('P', 128, 138); }),
    engelli: () => yuvarlakTabela((g) => { g.fillStyle = '#1557b0'; g.fillRect(4, 4, 248, 248); g.drawImage(isaretDoku.engelli().image, 28, 22, 200, 200); }),
    sarj: () => yuvarlakTabela((g) => { g.fillStyle = '#1e8e4e'; g.fillRect(4, 4, 248, 248); g.drawImage(isaretDoku.sarj().image, 38, 18, 180, 180); g.fillStyle = '#fff'; g.font = `700 34px ${YAZI}`; g.textAlign = 'center'; g.fillText('ŞARJ', 128, 236); }),
  };
  const tabelaMalz = {};
  const tabelaMalzemesi = (a, doku, kesme = true) => (tabelaMalz[a] ??= new THREE.MeshStandardMaterial({ map: doku(), roughness: 0.45, alphaTest: kesme ? 0.5 : 0, emissive: 0xffffff, emissiveMap: null, emissiveIntensity: 0 }));
  // Direkli trafik tabelası (ön yüz yerel +z)
  K.tabela = (tur, x, z, ry, y = 2.25, boyut = 0.62) => {
    const F = mx(x, G, z, 0, ry);
    silindir(M.gumus, F, 0, (y + boyut / 2) / 2, -0.035, 0.028, y + boyut / 2);
    C.ekle(`tabela:${tur}`, GEO.duzlem, tabelaMalzemesi(tur, tabelaDoku[tur]), carp(F, mx(0, y, 0, 0, 0, 0, boyut, boyut, 1)));
    C.ekle('tabelaArka', GEO.duzlem, M.gumus, carp(F, mx(0, y, -0.004, 0, PI, 0, boyut * 0.9, boyut * 0.9, 1)));
    Carpisma.daire(x, z, 0.06, -0.4, 3);
  };
  // Yönlendirme panosu: satirlar = [[ok, metin], …]
  K.yonPanosu = (x, z, ry, baslik, satirlar, w = 3.0) => {
    const h = 0.5 + satirlar.length * 0.42, F = mx(x, G, z, 0, ry), a = `pano:${baslik}:${satirlar.join('|')}`;
    const mat = tabelaMalzemesi(a, () => tuval(768, Math.round((768 * h) / w), (g, W, H) => {
      g.fillStyle = '#1f3a5f'; g.fillRect(0, 0, W, H); g.strokeStyle = '#fff'; g.lineWidth = 6; g.strokeRect(9, 9, W - 18, H - 18);
      const b = H / (h / 0.5); g.fillStyle = '#c9d6ea'; g.font = `600 ${Math.round(b * 0.42)}px ${YAZI}`; g.textBaseline = 'middle'; g.fillText(baslik, 34, b * 0.56);
      const s = (H - b) / satirlar.length;
      satirlar.forEach(([ok, metin], i) => { const y = b + s * (i + 0.46); g.fillStyle = '#fff'; g.font = `700 ${Math.round(s * 0.6)}px ${YAZI}`; g.fillText(ok, 34, y); g.font = `600 ${Math.round(s * 0.5)}px ${YAZI}`; g.fillText(metin, 112, y); if (i) { g.fillStyle = 'rgba(255,255,255,.25)'; g.fillRect(34, b + s * i - 1, W - 68, 2); } });
    }), false);
    for (const s of [-1, 1]) silindir(M.antrasit, F, s * (w / 2 - 0.25), (1.5 + h) / 2, -0.06, 0.045, 1.5 + h);
    kutu(M.antrasit, F, 0, 1.5 + h / 2, -0.03, w, h, 0.04);
    yerlestir(new THREE.Mesh(GEO.duzlem, mat), carp(F, mx(0, 1.5 + h / 2, -0.008, 0, 0, 0, w - 0.04, h - 0.04, 1)), false);
    Carpisma.kutu(F, w / 2, 0.08, -0.4, 3);
  };

  // ---------- Bordür / çizgi boşlukları ----------
  const aciklik = [];
  K.aciklik = (x0, x1, z0, z1) => aciklik.push([Math.min(x0, x1), Math.max(x0, x1), Math.min(z0, z1), Math.max(z0, z1)]);
  const acikta = (x, z) => aciklik.some(([a, b, cc, d]) => x > a && x < b && z > cc && z < d);
  function kesintili(mat, anahtar, ax, az, bx, bz, y, h, kal, golge) {
    const L = Math.hypot(bx - ax, bz - az), ry = Math.atan2(-(bz - az), bx - ax), n = Math.max(1, Math.ceil(L / 0.25));
    let bas = -1;
    for (let i = 0; i <= n + 1; i++) {
      const ic = i <= n && !acikta(ax + ((bx - ax) * i) / n, az + ((bz - az) * i) / n);
      if (ic && bas < 0) bas = i;
      if (!ic && bas >= 0) { const t0 = bas / n, t1 = (i - 1) / n; if (t1 > t0) C.ekle(anahtar, GEO.kutu, mat, mx(ax + (bx - ax) * (t0 + t1) / 2, y, az + (bz - az) * (t0 + t1) / 2, 0, ry, 0, L * (t1 - t0), h, kal), null, golge); bas = -1; }
    }
  }
  K.bordur = (ax, az, bx, bz) => kesintili(M.bordur, `k:${M.bordur.uuid}`, ax, az, bx, bz, G + 0.06, 0.16, 0.16, true);

  // ---------- Yollar ----------
  K.yol = (noktalar, w, lambalar = []) => {
    for (let i = 0; i < noktalar.length - 1; i++) {
      const a = noktalar[i], b = noktalar[i + 1], dx = b[0] - a[0], dz = b[1] - a[1], L = Math.hypot(dx, dz), ry = Math.atan2(-dz, dx);
      const ox = (a[0] + b[0]) / 2, oz = (a[1] + b[1]) / 2, nx = Math.sin(ry), nz = Math.cos(ry), ux = dx / L, uz = dz / L;
      duzlem(K.yuzey('asfalt', L, w), ox, G, oz, L, w, ry);
      for (const s of [-1, 1]) {
        const k1 = w / 2 - 0.3, k2 = w / 2 + 0.08;
        kesintili(M.yolBoya, 'yolCizgi', a[0] + nx * s * k1, a[1] + nz * s * k1, b[0] + nx * s * k1, b[1] + nz * s * k1, G + 0.008, 0.01, 0.12, false);
        K.bordur(a[0] + nx * s * k2, a[1] + nz * s * k2, b[0] + nx * s * k2, b[1] + nz * s * k2);
      }
      for (let t = 4; t < L - 4; t += 9) { const x = a[0] + ux * t, z = a[1] + uz * t; if (!acikta(x, z)) cizgi(x, z, 3, 0.12, ry); }
      const tur = lambalar[i] ?? 'direk';
      if (tur === 'direk') for (let t = 12, k = 0; t < L - 6; t += 30, k++) { const s = k % 2 ? 1 : -1, x = a[0] + ux * t + nx * s * (w / 2 + 1.2), z = a[1] + uz * t + nz * s * (w / 2 + 1.2); if (!acikta(x, z)) sokakLambasi(x, z, ry + (s > 0 ? PI / 2 : -PI / 2)); }
      else if (tur === 'alcak') for (let t = 8; t < L - 4; t += 14) for (const s of [-1, 1]) { const x = a[0] + ux * t + nx * s * (w / 2 + 0.7), z = a[1] + uz * t + nz * s * (w / 2 + 0.7); if (!acikta(x, z)) K.alcakIsik(x, z); }
      if (i > 0) { const m = new THREE.Mesh(new THREE.CircleGeometry(w / 2, 32), K.yuzey('asfalt', w, w)); m.rotation.x = -PI / 2; m.position.set(a[0], G + 0.001, a[1]); m.receiveShadow = true; statik.add(m); }
    }
  };
  // Gözlem alanı için düşük, tam perdeli kehribar işaretçi (ışık havuzu yok)
  K.alcakIsik = (x, z, mat = M.kehribar) => {
    silindir(M.antrasit, BIRIM, x, G + 0.2, z, 0.05, 0.4);
    kutu(M.antrasit, BIRIM, x, G + 0.43, z, 0.16, 0.03, 0.16);
    C.ekle(`alcak:${mat.uuid}`, GEO.silindir, mat, mx(x, G + 0.385, z, 0, 0, 0, 0.045, 0.05, 0.045), null, false);
  };
  // Yaya geçidi: eksen 'x' → yol x boyunca uzanır, geçiş z yönündedir
  K.yayaGecidi = (x, z, eksen, w, tabelali = true) => {
    const yari = w / 2 - 0.25;
    for (let t = -yari + 0.3; t <= yari - 0.3 + 1e-6; t += 1.0) eksen === 'x' ? cizgi(x, z + t, 3.0, 0.5) : cizgi(x + t, z, 0.5, 3.0);
    if (!tabelali) return;
    if (eksen === 'x') { K.tabela('yaya', x + 2.6, z - w / 2 - 0.9, PI / 2); K.tabela('yaya', x - 2.6, z + w / 2 + 0.9, -PI / 2); }
    else { K.tabela('yaya', x + w / 2 + 0.9, z + 2.6, 0); K.tabela('yaya', x - w / 2 - 0.9, z - 2.6, PI); }
  };
  const gecitAcikligi = (x, z, eksen, w) => (eksen === 'x' ? K.aciklik(x - 1.9, x + 1.9, z - w / 2 - 0.6, z + w / 2 + 0.6) : K.aciklik(x - w / 2 - 0.6, x + w / 2 + 0.6, z - 1.9, z + 1.9));

  // ---------- Yükseltilmiş ada (bordürlü) ----------
  K.ada = (x0, x1, z0, z1, ust = 'cim', yukseklik = 0.14) => {
    const w = x1 - x0, d = z1 - z0, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
    kutu(M.bordur, BIRIM, cx, G + yukseklik / 2, cz, w, yukseklik, d);
    duzlem(K.yuzey(ust, w - 0.24, d - 0.24), cx, G + yukseklik + 0.004, cz, w - 0.24, d - 0.24);
    Carpisma.zeminKutu(mx(cx, 0, cz), w / 2, d / 2, G + yukseklik - 0.01);
  };

  // ---------- Araçlar ----------
  const agirlikli = (liste, r) => { const t = liste.reduce((s, [, a]) => s + a, 0); let x = r * t; for (const [v, a] of liste) { x -= a; if (x <= 0) return v; } return liste[0][0]; };
  K.arac = (x, z, ry, tip, renk, { isikli = false, y = G } = {}) => {
    const T = ARAC_TIPLERI[tip], F = mx(x, y, z, 0, ry);
    Carpisma.kutu(F, T.L / 2 + 0.03, T.W / 2 + 0.03, -0.4, 1.7);
    K.araclar.push({ tip, F, renk, isikli });
    K.sayac[tip] = (K.sayac[tip] ?? 0) + 1;
  };

  // ---------- Otoparklar ----------
  const SATIR = 5.2, YOLG = 6.6, ADA = 2.4, BAY = 2.6, NBAY = 12, U0 = 3.0, U1 = U0 + NBAY * BAY, U2 = U1 + 2.2, U3 = U2 + 6.6;
  const otoparkDuzeni = (o, yon) => {
    const gx = yon > 0 ? o.x0 : o.x1, zA = o.z0 + 4.4, mod = (k) => zA + k * (2 * SATIR + YOLG + ADA);
    return { gx, zA, mod, zSon: mod(1) + 2 * SATIR + YOLG, X: (u) => gx + yon * u, yollar: [0, 1].map((k) => [mod(k) + SATIR, mod(k) + SATIR + YOLG]), omurga: [mod(0) + 2 * SATIR + YOLG, mod(1)] };
  };
  K.otopark = (o, yon, yolKenari, doluluk, karisim) => {
    const { gx, zA, mod, zSon, X, yollar, omurga } = otoparkDuzeni(o, yon), r = rng(ozet(o.id) + 11);
    const xa = Math.min(X(0), X(U3)), xb = Math.max(X(0), X(U3));
    K.duz('asfalt', xa, xb, zA, zSon, G - 0.002);
    // Çevre bordürü (giriş açıklıkları K.hazirlik içinde tanımlandı)
    for (const [ax, az, bx, bz] of [[xa, zA, xb, zA], [xa, zSon, xb, zSon], [xa, zA, xa, zSon], [xb, zA, xb, zSon]]) K.bordur(ax, az, bx, bz);
    // Yol bağlantıları ve yaya bağlantısı
    for (const [z0, z1] of yollar) K.duz('asfalt', Math.min(gx, yolKenari), Math.max(gx, yolKenari), z0 - 0.4, z1 + 0.4, G - 0.001);
    K.duz('balik', Math.min(gx, yolKenari), Math.max(gx, yolKenari), omurga[0], omurga[1], G + 0.002);
    // Yaya omurgası (orta ada)
    K.ada(Math.min(X(0.2), X(U2)), Math.max(X(0.2), X(U2)), omurga[0], omurga[1], 'balik');
    const zo = (omurga[0] + omurga[1]) / 2;
    for (const u of [13, 26]) { K.agacCukuru(X(u), zo); K.agac(X(u), zo, 0.72, ozet(`${o.id}o${u}`), 'ihlamur', G + 0.14); }
    for (const [u, s] of [[6.5, 1], [19.5, -1], [32, 1]]) sokakLambasi(X(u), zo, s * PI / 2);
    K.copKutusu(X(1.4), zo); K.copKutusu(X(U2 - 1.2), zo);
    // Sıralar
    let yer = 0, dolu = 0; const ozel = { engelli: 0, sarj: 0 };
    for (let k = 0; k < 2; k++) for (let t = 0; t < 2; t++) {
      const z0 = t === 0 ? mod(k) : mod(k) + SATIR + YOLG, zc = z0 + SATIR / 2, bas = t === 0 ? z0 : z0 + SATIR, yonZ = t === 0 ? -1 : 1, aci = t === 0 ? PI / 2 : -PI / 2;
      const omurgali = (k === 0 && t === 1) || (k === 1 && t === 0);
      // Uç adalar (ağaçlı)
      for (const [ua, ub, tohum] of [[0.2, U0, 1], [U1, U2, 2]]) {
        K.ada(Math.min(X(ua), X(ub)), Math.max(X(ua), X(ub)), z0 + 0.1, z0 + SATIR - 0.1, 'malc');
        const ux = X((ua + ub) / 2); K.agac(ux, zc + (r() - 0.5), 0.62, ozet(`${o.id}${k}${t}${tohum}`), tohum === 1 ? 'hus' : 'kiraz', G + 0.14);
        for (const dz of [-1.5, 1.5]) K.calilik(ux, zc + dz, 1, ozet(`${o.id}c${k}${t}${tohum}${dz}`), G + 0.14);
      }
      // Dış sıraların arkasında bordür
      if (!omurgali) K.bordur(X(U0), bas, X(U1), bas);
      for (let i = 0; i <= NBAY; i++) cizgi(X(U0 + i * BAY), zc, 0.1, SATIR);
      let i = 0;
      // Engelli park yerleri: omurgaya bitişik, girişe en yakın
      if (k === 1 && t === 0) {
        for (const u of [U0 + BAY / 2, U0 + BAY * 2.5]) {
          C.ekle(`yc:${M.boyaMavi.uuid}`, GEO.kutu, M.boyaMavi, mx(X(u), G + 0.006, zc, 0, 0, 0, BAY - 0.14, 0.01, SATIR - 0.14), null, false);
          K.isaret('engelli', X(u), zc, 0, 1.5, 1.5); K.tabela('engelli', X(u), bas + yonZ * 0.5, 0, 1.9, 0.5); ozel.engelli++; yer++;
        }
        K.isaret('tarama', X(U0 + BAY * 1.5), zc, 0, BAY - 0.3, SATIR - 0.3, 0xe6b422);
        if (r() < 0.5) { K.arac(X(U0 + BAY / 2), zc, aci, 'hatchback', 0xc9ccd0); dolu++; }
        i = 3;
      }
      // Elektrikli araç şarj yerleri
      if (k === 0 && t === 1) {
        for (let j = 0; j < 4; j++) {
          const u = U0 + (j + 0.5) * BAY;
          for (const [w, d, dx, dz] of [[BAY - 0.1, 0.12, 0, -SATIR / 2 + 0.2], [0.12, SATIR - 0.3, -BAY / 2 + 0.11, 0], [0.12, SATIR - 0.3, BAY / 2 - 0.11, 0]]) C.ekle(`yc:${M.boyaYesil.uuid}`, GEO.kutu, M.boyaYesil, mx(X(u) + dx, G + 0.0085, zc + dz, 0, 0, 0, w, 0.01, d), null, false);
          K.isaret('sarj', X(u), zc - 0.6, 0, 1.3, 1.3, 0x4fd08a);
          ozel.sarj++; yer++;
          if (r() < 0.75) { K.arac(X(u) + (r() - 0.5) * 0.12, zc + 0.15, aci + (r() - 0.5) * 0.04, 'hatchback', agirlikli(ARAC_RENKLERI, r())); dolu++; }
        }
        for (const j of [1, 3]) K.sarjIstasyonu(X(U0 + j * BAY), bas + 0.55, 0);
        K.tabela('sarj', X(U0 + 2 * BAY), bas + 0.5, PI, 2.3, 0.56);
        i = 4;
      }
      for (; i < NBAY; i++) {
        yer++;
        const u = U0 + (i + 0.5) * BAY;
        // Teker durdurucu
        kutu(M.betonAcik, BIRIM, X(u), G + 0.06, bas - yonZ * 0.55, 1.8, 0.12, 0.16);
        if (r() >= doluluk) continue;
        const tip = agirlikli(karisim, r()), ters = r() < 0.16, uzun = ARAC_TIPLERI[tip].L;
        K.arac(X(u) + (r() - 0.5) * 0.16, bas - yonZ * (uzun / 2 - 0.2 + r() * 0.16), aci + (ters ? PI : 0) + (r() - 0.5) * 0.05, tip, tip === 'van' || tip === 'pikap' ? 0xf4f5f3 : agirlikli(ARAC_RENKLERI, r()));
        dolu++;
      }
    }
    // Yön okları, DUR çizgisi, bağlantı şeridi
    const [y0, y1] = yollar, c0 = (y0[0] + y0[1]) / 2, c1 = (y1[0] + y1[1]) / 2;
    for (const u of [9, 24]) { K.isaret('ok', X(u), c0, yon > 0 ? -PI / 2 : PI / 2, 0.9, 3.2); K.isaret('ok', X(u), c1, yon > 0 ? PI / 2 : -PI / 2, 0.9, 3.2); }
    K.isaret('ok', X(U2 + 3.3), (c0 + c1) / 2, PI, 0.9, 3.2);
    cizgi(X(0.5), c1, 0.4, YOLG - 0.6); K.isaret('dur', X(3.2), c1 + yon * 1.5, yon > 0 ? PI / 2 : -PI / 2, 2.6, 1.3);
    const yk = (gx + yolKenari) / 2;
    K.tabela('dur', yk, y1[yon > 0 ? 0 : 1] + (yon > 0 ? -0.9 : 0.9), yon > 0 ? -PI / 2 : PI / 2);
    K.tabela('park', yk, y0[yon > 0 ? 1 : 0] + (yon > 0 ? 0.9 : -0.9), yon > 0 ? PI / 2 : -PI / 2);
    // Tampon yeşil bantlar: çit, ağaç ve aydınlatma
    for (const [z, s] of [[zA - 2.1, 1], [zSon + 2.1, -1]]) {
      K.cit(Math.min(X(0.5), X(U3 - 0.5)), z, Math.max(X(0.5), X(U3 - 0.5)), z);
      for (const u of [10, 30]) sokakLambasi(X(u), z + s * 1.0, s > 0 ? -PI / 2 : PI / 2);
      for (const u of [4, 16.5, 23.5, 37]) K.agac(X(u), z - s * 1.3 + (r() - 0.5) * 0.5, 0.78, ozet(`${o.id}t${u}${s}`), ['cinar', 'ihlamur', 'hus', 'cam'][(r() * 4) | 0]);
    }
    const uk = U3 + 0.9; K.cit(X(uk), zA - 1.5, X(uk), zSon + 1.5);
    o.parkYeri = yer; o.ekipman = [`${yer} park yeri`, `${ozel.engelli || 0} engelli park yeri`, `${ozel.sarj || 0} elektrikli araç şarj noktası`, 'Ağaçlı yaya omurgası', 'Aydınlatma direkleri'].filter((e) => !e.startsWith('0 '));
    return { yer, dolu };
  };
  K.agacCukuru = (x, z) => { kutu(M.antrasit, BIRIM, x, G + 0.146, z, 1.1, 0.012, 1.1); };

  // ---------- Donatılar ----------
  K.sarjIstasyonu = (x, z, ry) => {
    const F = mx(x, G + 0.14, z, 0, ry);
    kutu(M.beyazMetal, F, 0, 0.78, 0, 0.36, 1.56, 0.22); kutu(M.antrasit, F, 0, 1.58, 0, 0.4, 0.05, 0.26); kutu(M.antrasit, F, 0, 0.04, 0, 0.44, 0.08, 0.3);
    for (const s of [-1, 1]) {
      kutu(M.plastikSiyah, F, 0, 1.2, s * 0.112, 0.24, 0.18, 0.006);
      C.ekle('sarjLed', GEO.kutu, M.yesilLed, carp(F, mx(0, 1.42, s * 0.112, 0, 0, 0, 0.26, 0.02, 0.006)), null, false);
      kutu(M.plastikSiyah, F, 0.1, 0.92, s * 0.13, 0.07, 0.16, 0.05);
      cubuk(M.plastikSiyah, F, [0.1, 0.86, s * 0.14], [0.02, 0.5, s * 0.2], 0.014); cubuk(M.plastikSiyah, F, [0.02, 0.5, s * 0.2], [-0.1, 0.9, s * 0.14], 0.014);
    }
    Carpisma.kutu(F, 0.24, 0.17, -0.4, 1.7);
  };
  K.copKutusu = (x, z, y = G + 0.14) => {
    silindir(M.paslanmaz, BIRIM, x, y + 0.42, z, 0.21, 0.84); silindir(M.antrasit, BIRIM, x, y + 0.86, z, 0.225, 0.05); silindir(M.plastikSiyah, BIRIM, x, y + 0.89, z, 0.13, 0.012);
    Carpisma.daire(x, z, 0.24, -0.4, 1.0);
  };
  K.geriDonusum = (x, z, ry) => {
    const F = mx(x, G, z, 0, ry);
    [[0x2f6fd6, -0.5], [0xe6b422, 0], [0x2f9e5b, 0.5]].forEach(([renk, dx]) => { kutu(M.paslanmaz, F, dx, 0.45, 0, 0.44, 0.9, 0.4); kutu(M.plastikBeyaz, F, dx, 0.93, 0, 0.46, 0.06, 0.42, 0, 0, 0, renk); kutu(M.plastikSiyah, F, dx, 0.74, 0.201, 0.26, 0.07, 0.006); });
    Carpisma.kutu(F, 0.75, 0.22, -0.4, 1.0);
  };
  K.bisiklet = (x, z, ry, renk) => {
    const F = mx(x, G, z, 0, ry), tk = (dx) => C.ekle('bisikletTeker', geoTeker, M.lastik, carp(F, mx(dx, 0.34, 0)));
    tk(-0.52); tk(0.52);
    const boya = std(renk, 0.4, 0.4);
    cubuk(boya, F, [-0.52, 0.34, 0], [-0.2, 0.82, 0], 0.017); cubuk(boya, F, [-0.2, 0.82, 0], [0.36, 0.8, 0], 0.017); cubuk(boya, F, [-0.1, 0.34, 0], [-0.2, 0.82, 0], 0.017);
    cubuk(boya, F, [-0.1, 0.34, 0], [0.36, 0.8, 0], 0.019); cubuk(boya, F, [-0.52, 0.34, 0], [-0.1, 0.34, 0], 0.013); cubuk(M.gumus, F, [0.52, 0.34, 0], [0.36, 0.86, 0], 0.014);
    cubuk(M.gumus, F, [0.36, 0.95, -0.24], [0.36, 0.95, 0.24], 0.012); cubuk(M.gumus, F, [0.36, 0.8, 0], [0.36, 0.95, 0], 0.012);
    kutu(M.plastikSiyah, F, -0.24, 0.9, 0, 0.24, 0.04, 0.12); cubuk(M.gumus, F, [-0.2, 0.82, 0], [-0.23, 0.9, 0], 0.012);
    silindir(M.gumus, F, -0.1, 0.34, 0, 0.08, 0.012, PI / 2);
  };
  const geoTeker = new THREE.TorusGeometry(0.32, 0.022, 6, 22);
  K.bisikletDuragi = (x, z, adet) => {
    // Mevcut park demirlerinin (x…x+adet·0.9) üzerine cam sundurma ve bisikletler
    const w = adet * 0.9 + 0.6, cx = x + (adet - 1) * 0.45, F = mx(cx, G, z);
    for (const s of [-1, 1]) { kutu(M.antrasit, F, s * (w / 2), 1.15, -0.95, 0.08, 2.3, 0.08); cubuk(M.antrasit, F, [s * (w / 2), 2.3, -0.95], [s * (w / 2), 2.05, 1.0], 0.035); }
    kutu(M.antrasit, F, 0, 2.3, -0.95, w + 0.1, 0.07, 0.07); kutu(M.antrasit, F, 0, 2.05, 1.0, w + 0.1, 0.05, 0.05);
    const cam = new THREE.PlaneGeometry(w, 1.98); cam.rotateX(-PI / 2 + 0.128); cam.translate(cx, G + 2.185, z + 0.025); c.camParcalari.push(cam);
    const r = rng(404), renkler = [0xc8372d, 0x1f3a5f, 0x2f9e5b, 0x111316, 0xe6b422, 0xf1f1ee];
    for (let i = 0; i < adet; i++) if (r() < 0.72) K.bisiklet(x + i * 0.9 + 0.2, z + (r() - 0.5) * 0.12, PI / 2 + (r() - 0.5) * 0.1, renkler[(r() * renkler.length) | 0]);
    Carpisma.kutu(F, w / 2, 0.75, -0.4, 1.2);
    K.tabela('park', cx - w / 2 - 0.5, z - 0.9, 0, 1.9, 0.42);
  };
  K.sezlong = (x, z, ry) => {
    const F = mx(x, G, z, 0, ry);
    kutu(M.mese, F, 0, 0.3, 0.25, 0.62, 0.05, 1.1, 0, -0.1); kutu(M.mese, F, 0, 0.62, -0.62, 0.62, 0.05, 0.85, 0, 0.72);
    for (const s of [-1, 1]) { kutu(M.antrasit, F, s * 0.28, 0.15, 0.6, 0.04, 0.3, 0.04); kutu(M.antrasit, F, s * 0.28, 0.2, -0.3, 0.04, 0.4, 0.04); }
    Carpisma.kutu(F, 0.36, 0.95, -0.4, 0.9);
  };

  // ---------- Bitki örtüsü ----------
  const yakinTurler = [['cinar', 24], ['ihlamur', 24], ['hus', 17], ['cam', 13], ['ladin', 9], ['kiraz', 7], ['akcaagac', 6]];
  const uzakTurler = [['cam', 34], ['ladin', 26], ['cinar', 20], ['ihlamur', 12], ['hus', 8]];
  K.agac = (x, z, olcek = 1, tohum = 1, tur = null, y = G) => {
    const r = rng(tohum), uzak = Math.hypot(x, z - 10) > 125;
    let ad = tur;
    if (!AGAC_TURLERI[ad]) ad = tur === 'konik' ? (r() < 0.6 ? 'ladin' : 'cam') : tur === 'yaprak' ? agirlikli([['cinar', 4], ['ihlamur', 4], ['hus', 3], ['akcaagac', 1]], r()) : agirlikli(uzak ? uzakTurler : yakinTurler, r());
    const varyant = (r() * 3) | 0, s = olcek * (0.86 + r() * 0.3), T = agacUret(ad, varyant, false);
    Carpisma.daire(x, z, T.govdeYaricap * s + 0.12, -0.4, 4);
    K.agaclar.push({ ad, varyant, F: mx(x, y - 0.02, z, 0, r() * 2 * PI, 0, s, s * (0.94 + r() * 0.12), s) });
    K.sayac[ad] = (K.sayac[ad] ?? 0) + 1;
  };
  const cokluKat = {};
  const katman = (anahtar, seviyeler) => (cokluKat[anahtar] ??= (() => { const l = new LodCogul(seviyeler); K.lodlar.push(l); return l; })());
  const caliLod = [0, 1, 2, 3].map((v) => caliUret(v, true)), caliYedek = [0, 1, 2, 3].map((v) => caliUret(v, false));
  // Çalı kümesi: yakında Poly Haven modeli, uzakta kart öbeği
  K.calilik = (x, z, olcek = 1, tohum = 1, y = G, dogal = false) => {
    const r = rng(tohum), v = (r() * 4) | 0, model = dogal ? V.model.shrub_02?.[v] : null, s = olcek * (0.75 + r() * 0.4);
    const F = mx(x, y - 0.02, z, 0, r() * 2 * PI, 0, s, s, s);
    katman(`cali${v}${model ? 'd' : ''}`, model
      ? [{ uzaklik: MOBIL ? 16 : 40, parcalar: [{ geometri: model.geometri, malzeme: model.malzeme, aoDisi: true }] }, { uzaklik: 420, parcalar: [{ geometri: caliLod[v], malzeme: BM.yaprak.cali, aoDisi: true }] }]
      : [{ uzaklik: MOBIL ? 25 : 60, parcalar: [{ geometri: caliYedek[v], malzeme: BM.yaprak.cali, aoDisi: true }] }, { uzaklik: 420, parcalar: [{ geometri: caliLod[v], malzeme: BM.yaprak.cali, aoDisi: true }] }]).ekle(F);
    Carpisma.daire(x, z, 0.38 * s, -0.4, 1.0);
    K.sayac.cali = (K.sayac.cali ?? 0) + 1;
  };
  const otGeo = obekUret(0.85, 0.95, 3), cicekGeo = obekUret(0.5, 0.62, 3);
  // Süs otu ve çiçek öbekleri (her zaman kart; hafif)
  K.ot = (x, z, s = 1, y = G) => C.ekle('susOtu', otGeo, BM.yaprak.ot, mx(x, y, z, 0, (x * 7.3 + z * 3.1) % 6.28, 0, s, s, s), null, false);
  K.cicek = (x, z, tur, s = 1, y = G) => C.ekle(`cicek:${tur}`, cicekGeo, BM.yaprak[tur], mx(x, y, z, 0, (x * 5.1 + z * 9.7) % 6.28, 0, s, s, s), null, false);
  K.model = (id, v, F, uzaklik) => {
    const m = V.model[id]?.[v % (V.model[id]?.length ?? 1)]; if (!m) return false;
    if (uzaklik) katman(`${id}${v}`, [{ uzaklik, parcalar: [{ geometri: m.geometri, malzeme: m.malzeme, aoDisi: m.malzeme.alphaTest > 0, golge: !MOBIL }] }]).ekle(F);
    else C.ekle(`ph:${id}:${v}`, m.geometri, m.malzeme, F);
    return true;
  };
  // Çiçek tarhı: malç zemin, bordür, çiçek/ot/eğrelti karışımı
  K.tarh = (x0, x1, z0, z1, tohum, palet = ['cicekOtSari', 'cicekOtMor', 'cicekOtKirmizi'], y = G) => {
    const w = x1 - x0, d = z1 - z0, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, r = rng(tohum);
    kutu(M.antrasit, BIRIM, cx, y + 0.04, cz, w + 0.12, 0.1, d + 0.12);
    duzlem(K.yuzey('malc', w, d), cx, y + 0.094, cz, w, d);
    const n = Math.round(w * d * (MOBIL ? 2.2 : 4.2));
    for (let i = 0; i < n; i++) {
      const x = x0 + 0.2 + r() * (w - 0.4), z = z0 + 0.2 + r() * (d - 0.4), t = r(), bolge = palet[Math.min(palet.length - 1, Math.max(0, Math.floor(((x - x0) / w) * palet.length + (r() - 0.5) * 0.7)))];
      if (t < 0.72) K.cicek(x, z, bolge, 0.8 + r() * 0.5, y + 0.09);
      else if (t < 0.86) K.ot(x, z, 0.5 + r() * 0.35, y + 0.09);
      else if (!K.model('fern_02', (r() * 4) | 0, mx(x, y + 0.09, z, 0, r() * 6.28, 0, 1.5, 1.5, 1.5), MOBIL ? 14 : 34)) K.ot(x, z, 0.5, y + 0.09);
    }
    if (V.model.flower_ursinia && !MOBIL) for (let i = 0; i < Math.min(14, w * d * 0.8); i++) K.model('flower_ursinia', (r() * 5) | 0, mx(x0 + 0.3 + r() * (w - 0.6), y + 0.09, z0 + 0.3 + r() * (d - 0.6), 0, r() * 6.28, 0, 2.4, 2.4, 2.4), 24);
    Carpisma.zeminKutu(mx(cx, 0, cz), w / 2, d / 2, y + 0.09);
  };
  // Budanmış çit (çarpışmalı)
  K.cit = (ax, az, bx, bz, yuk = 0.95, kal = 0.7) => {
    const L = Math.hypot(bx - ax, bz - az), ry = Math.atan2(-(bz - az), bx - ax), parca = Math.ceil(L / 12);
    for (let i = 0; i < parca; i++) {
      const t0 = i / parca, t1 = (i + 1) / parca, m = new THREE.Mesh(citUret(L / parca + 0.05, yuk, kal, ozet(`${ax}${az}${i}`)), BM.cit);
      m.position.set(ax + (bx - ax) * (t0 + t1) / 2, G - 0.02, az + (bz - az) * (t0 + t1) / 2); m.rotation.y = ry; m.castShadow = m.receiveShadow = true; statik.add(m);
    }
    Carpisma.segment(ax, az, bx, bz, kal / 2, -0.4, G + yuk);
  };
  K.kaya = (x, z, v, s, ry = 0) => {
    if (!K.model('rock_moss_set_01', v, mx(x, G - 0.25 * s, z, 0, ry, 0, s, s, s))) kure(M.tas, BIRIM, x, G + 0.3 * s, z, 0.9 * s, 0.6 * s, 0.8 * s);
    Carpisma.daire(x, z, 0.9 * s, -0.4, 1.2 * s);
  };
  // Saksılı bitki: ahşap kasa (Poly Haven) veya beton saksı
  K.saksi = (x, z, ry, tohum, y = G) => {
    const r = rng(tohum), F = mx(x, y, z, 0, ry);
    if (K.model('planter_box_02', 0, F)) {
      for (const dx of [-0.36, 0, 0.36]) { const t = r(); if (t < 0.45) K.model('shrub_03', (r() * 4) | 0, carp(F, mx(dx, 0.4, 0, 0, r() * 6.28, 0, 2.3, 2.3, 2.3)), MOBIL ? 14 : 36); else if (t < 0.75) C.ekle('susOtu', otGeo, BM.yaprak.ot, carp(F, mx(dx, 0.4, 0, 0, r() * 6.28, 0, 0.62, 0.62, 0.62)), null, false); else C.ekle('cicek:cicekOtMor', cicekGeo, BM.yaprak.cicekOtMor, carp(F, mx(dx, 0.4, 0, 0, r() * 6.28, 0, 0.9, 0.9, 0.9)), null, false); }
      Carpisma.kutu(F, 0.66, 0.26, -0.4, y + 1.2);
    } else { C.ekle('disSaksi', GEO.saksi, M.betonAcik, carp(F, mx(0, 0, 0, 0, 0, 0, 1.6, 1.4, 1.6))); C.ekle('susOtu', otGeo, BM.yaprak.ot, carp(F, mx(0, 0.66, 0, 0, 0, 0, 0.8, 0.8, 0.8)), null, false); Carpisma.daire(x, z, 0.42, -0.4, y + 1.2); }
  };
  // Büyük beton saksıda süs ağacı
  K.saksiAgac = (x, z, tohum, tur = 'akcaagac', y = G) => {
    silindir(M.betonAcik, BIRIM, x, y + 0.36, z, 0.56, 0.72); silindir(M.toprak, BIRIM, x, y + 0.715, z, 0.5, 0.02);
    const T = agacUret(tur, tohum % 3, false), s = 0.55, r = rng(tohum);
    K.agaclar.push({ ad: tur, varyant: tohum % 3, F: mx(x, y + 0.7, z, 0, r() * 6.28, 0, s, s, s) }); void T;
    Carpisma.daire(x, z, 0.6, -0.4, y + 1.6);
  };

  // ------------------------------------------------------------
  // Hazırlık: yollar kurulmadan önce bordür boşlukları
  // ------------------------------------------------------------
  const GECITLER = [[21, 56.6, 'z', 6.5], [-21, 56.6, 'z', 6.5], [0, -52, 'x', 7], [-46, -52, 'x', 7], [46, -52, 'x', 7], [-26, -52, 'x', 7], [26, -52, 'x', 7], [80, 113, 'z', 7]];
  const KAPI = { x: 80, z: 126 };
  K.hazirlik = () => {
    for (const [id, yon, kenar] of [['otopark-ziyaretci', 1, 24.25], ['otopark-personel', -1, -24.25]]) {
      const d = otoparkDuzeni(ODA[id], yon);
      for (const [z0, z1] of d.yollar) K.aciklik(Math.min(kenar, d.gx) - 0.5, Math.max(kenar, d.gx) + 0.5, z0 - 0.3, z1 + 0.3);
      K.aciklik(Math.min(kenar, d.gx) - 0.5, Math.max(kenar, d.gx) + 0.5, d.omurga[0], d.omurga[1]);
    }
    for (const g of GECITLER) gecitAcikligi(...g);
    // Kavşaklar: tali yolların ana yola açıldığı ağızlar
    K.aciklik(17.6, 24.4, 88, 96); K.aciklik(-24.4, -17.6, 88, 96);
    // Hizmet cebi ve ana kapı genişlemesi
    K.aciklik(-56.2, -36.4, -56.4, -55); K.aciklik(74.2, 85.8, KAPI.z - 14.2, KAPI.z + 14.2);
    // Araç bırakma döngüsünün tali yola bağlandığı ağız
    K.aciklik(17.5, 24.5, 20, 31.6);
  };

  // ------------------------------------------------------------
  // Ana giriş kapısı ve güvenlik noktası
  // ------------------------------------------------------------
  K.anaKapi = () => {
    const { x, z } = KAPI, F = mx(x, G, z);
    // Genişleyen yol ve refüj
    K.duz('asfalt', x - 5.5, x - 3.4, z - 14, z + 14, G + 0.0005); K.duz('asfalt', x + 3.4, x + 5.5, z - 14, z + 14, G + 0.0005);
    for (const s of [-1, 1]) { K.bordur(x + s * 5.58, z - 14, x + s * 5.58, z + 14); for (const t of [-14, 14]) kutu(M.bordur, BIRIM, x + s * 4.55, G + 0.06, z + t, 2.1, 0.16, 0.16); }
    K.ada(x - 1.0, x + 1.0, z - 6, z + 6, 'parke');
    for (const t of [-6.6, 6.6]) { silindir(M.bordur, BIRIM, x, G + 0.07, z + t * 0.93, 1.0, 0.14); K.alcakIsik(x, z + t, M.disLamba); }
    // Güvenlik kulübesi
    const B = mx(x, G + 0.14, z);
    kutu(M.disCephe, B, 0, 0.5, 0, 1.7, 1.0, 2.9); kutu(M.antrasit, B, 0, 2.42, 0, 2.3, 0.14, 3.5);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) kutu(M.antrasit, B, sx * 0.81, 1.68, sz * 1.41, 0.08, 1.36, 0.08);
    camEkle(B, 0, 1.68, 1.45, 1.6, 1.34); camEkle(B, 0, 1.68, -1.45, 1.6, 1.34); camEkle(B, 0.85, 1.68, 0, 2.8, 1.34, PI / 2); camEkle(B, -0.85, 1.68, 0, 2.8, 1.34, PI / 2);
    kutu(M.mese, B, 0, 1.0, 0.7, 1.5, 0.04, 1.2); kutu(M.ekranKasa, B, 0, 1.25, 1.1, 0.5, 0.32, 0.03); kutu(M.kumas, B, 0, 0.75, 0.1, 0.45, 0.5, 0.45);
    C.ekle('lambaCam', GEO.kutu, M.disLamba, carp(B, mx(0, 2.345, 0, 0, 0, 0, 1.2, 0.01, 0.3)), null, false);
    kutu(M.antrasit, B, 0, 0.98, -1.46, 0.75, 1.9, 0.02);
    Carpisma.kutu(B, 0.9, 1.5, -0.4, 2.6);
    // Sundurma ve kurumsal alınlık
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) { kutu(M.antrasit, F, sx * 6.3, 2.45, sz * 3.2, 0.34, 4.9, 0.34); Carpisma.daire(x + sx * 6.3, z + sz * 3.2, 0.26, -0.4, 5); }
    kutu(M.beyazMetal, F, 0, 5.05, 0, 14.4, 0.42, 8.2); kutu(M.antrasit, F, 0, 4.82, 0, 14.0, 0.06, 7.8);
    for (const s of [-1, 1]) {
      yerlestir(new THREE.Mesh(GEO.duzlem, M.tabelaIsik), carp(F, mx(0, 5.07, s * 4.115, 0, s > 0 ? 0 : PI, 0, 6.6, 1.28, 1)), false);
      for (const dx of [-4.2, 0, 4.2]) { C.ekle('lambaCam', GEO.kutu, M.disLamba, carp(F, mx(dx, 4.78, s * 2.0, 0, 0, 0, 1.6, 0.01, 0.22)), null, false); C.ekle('havuz', GEO.duzlem, c.ortam.havuzMat, mx(x + dx, G + 0.012, z + s * 2.0, -PI / 2, 0, 0, 7, 7, 1), null, false); }
    }
    // Bariyerler: giriş şeridi doğuda (sağdan trafik), çıkış batıda
    for (const [s, bz] of [[1, z - 2.0], [-1, z + 2.0]]) {
      const P = mx(x + s * 1.45, G, bz);
      kutu(M.beyazMetal, P, 0, 0.55, 0, 0.36, 1.1, 0.36); kutu(M.boyaSari, P, 0, 1.12, 0, 0.38, 0.05, 0.38);
      for (let i = 0; i < 8; i++) kutu(i % 2 ? M.plastikBeyaz : M.boyaKirmizi, P, s * (0.3 + i * 0.4 + 0.2), 0.98, 0, 0.4, 0.09, 0.05);
      C.ekle('bariyerIsik', GEO.kutu, M.kirmiziIsik, carp(P, mx(s * 3.45, 0.98, 0, 0, 0, 0, 0.06, 0.1, 0.07)), null, false);
      Carpisma.kutu(carp(P, mx(s * 1.9, 0, 0)), 1.6, 0.06, 0.3, 0.9); Carpisma.kutu(P, 0.2, 0.2, -0.4, 1.2);
      cizgi(x + s * 3.3, bz + s * 1.3, 3.4, 0.4); K.isaret('dur', x + s * 3.3, bz + s * 3.2, s > 0 ? 0 : PI, 2.6, 1.3);
    }
    // Hız kesiciler ve hız sınırı işaretleri
    for (const [s, bz] of [[1, z + 11], [-1, z - 11]]) { for (let i = 0; i < 7; i++) kutu(i % 2 ? M.plastikSiyah : M.boyaSari, BIRIM, x + s * (1.3 + i * 0.6), G + 0.03, bz, 0.6, 0.06, 0.42); }
    K.isaret('yirmi', x + 3.3, z + 17, 0, 2.0, 3.4); K.isaret('ok', x + 1.75, z + 24, 0, 0.9, 3.2); K.isaret('ok', x - 1.75, z + 24, PI, 0.9, 3.2);
    // Kanat duvarları, çit, bayrak direkleri
    for (const s of [-1, 1]) {
      const wx = x + s * 12.8;
      kutu(M.tas, BIRIM, wx, G + 0.75, z, 12, 1.5, 0.55); kutu(M.antrasit, BIRIM, wx, G + 1.53, z, 12.2, 0.07, 0.66);
      Carpisma.segment(wx - 6, z, wx + 6, z, 0.3, -0.4, 1.4);
      K.cit(x + s * 19.2, z + 0.9, x + s * 34, z + 0.9, 1.25, 0.9);
      for (let i = 0; i < 5; i++) K.calilik(wx - 4.6 + i * 2.3, z + 1.6 + (i % 2) * 0.5, 1.05, ozet(`kapi${s}${i}`));
      for (const dx of [-4.5, -1.5, 1.5, 4.5]) C.ekle('yikama', GEO.duzlem, c.ortam.yikamaMat, mx(wx + dx, G + 0.75, z + 0.29, 0, 0, 0, 2.2, 1.5, 1), null, false);
    }
    for (let i = 0; i < 3; i++) {
      const fx = x + 17 + i * 2.2, fz = z - 5.5;
      silindir(M.paslanmaz, BIRIM, fx, G + 4.5, fz, 0.045, 9); silindir(M.betonAcik, BIRIM, fx, G + 0.08, fz, 0.3, 0.16); kure(M.paslanmaz, BIRIM, fx, G + 9.05, fz, 0.07);
      const b = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 2.6, 4, 8), i === 1 ? M.bayrakLogo : M.bayrak); const p = b.geometry.attributes.position; for (let k = 0; k < p.count; k++) p.setZ(k, Math.sin(p.getY(k) * 2.2 + i) * 0.07 * (p.getX(k) + 0.55)); b.geometry.computeVertexNormals();
      b.position.set(fx + 0.6, G + 7.5, fz); b.castShadow = true; statik.add(b); Carpisma.daire(fx, fz, 0.2, -0.4, 9);
    }
    // Tarhlar ve peyzaj
    K.tarh(x + 4.6, x + 11.4, z - 7.1, z - 5.3, 501, ['cicekOtMor', 'cicekOtSari', 'cicekOtMor']);
    for (const [dx, dz, tur] of [[-8.5, -2.6, 'servi'], [-11.5, -2.6, 'servi'], [-14.5, -2.6, 'servi'], [-17.5, -2.6, 'servi'], [-23, -7, 'cinar'], [27, 5, 'cinar'], [-28, 6, 'cam'], [31, -9, 'cam']]) K.agac(x + dx, z + dz, tur === 'servi' ? 0.95 : 1, ozet(`kp${dx}${dz}`), tur);
    K.kaya(x + 9.2, z - 11.5, 1, 0.7, 0.6); K.kaya(x - 9, z - 6, 3, 0.55, 2.1); K.kaya(x + 21, z - 10, 4, 0.8, 1.2);
    K.geriDonusum(x - 7.8, z - 6.2, PI / 2); K.copKutusu(x, z + 5.3, G + 0.14);
    // Trafik tabelaları
    K.tabela('hiz20', x + 4.6, z + 30, 0); K.tabela('hiz20', x - 4.6, z - 17, PI); K.tabela('dur', x + 6.3, z + 5.4, 0, 2.2, 0.6);
    Yerlesim.ekle('ana-kapi', 'Güvenlik kulübesi', B, -0.9, 0.9, -1.5, 1.5, false);
  };

  // ------------------------------------------------------------
  // Kampüs geneli eklentiler
  // ------------------------------------------------------------
  K.kur = () => {
    M.bayrakLogo = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.8, side: THREE.DoubleSide });
    // Yaya geçitleri
    GECITLER.forEach(([x, z, e, w], i) => K.yayaGecidi(x, z, e, w, i < 3 || i === 7));
    // Kuzey yolu boyunca kaldırım ve kubbe aksı bağlantısı
    K.duz('parke', -72, 74, -48.42, -46.2, G - 0.004); K.duz('parke', -1.6, 1.6, -46.4, -44.8, G - 0.0035);
    // Yönlendirme panoları ve trafik tabelaları
    K.yonPanosu(85.4, 101.5, 0, 'Astronomer Observatory', [['←', 'Ana Giriş · Ziyaretçi Otoparkı'], ['←', 'Personel Otoparkı'], ['←', 'Gözlem Sahası · Teslimat']], 3.6);
    K.yonPanosu(31.5, 86.6, PI / 2, 'Kampüs', [['→', 'Ana Giriş · Ziyaretçi Otoparkı'], ['↑', 'Personel Otoparkı']], 3.2);
    K.yonPanosu(-11.5, 86.6, PI / 2, 'Kampüs', [['→', 'Personel Otoparkı'], ['↑', 'Gözlem Sahası · Radyo Teleskobu']], 3.2);
    K.yonPanosu(-91.2, -40, 0, 'Gözlem Sahası', [['→', 'Gözlemevleri · Açık Platform'], ['!', 'Farları kısın · Azami 10 km/s']], 3.4);
    for (const [x, z, ry] of [[60, 87.6, PI / 2], [-91.4, 60, 0], [-60, -47.6, -PI / 2], [17, 72, PI], [-17, 72, 0]]) K.tabela('hiz20', x, z, ry);
    for (const [x, z, ry] of [[16.9, 86.4, PI], [-25.1, 86.4, PI]]) K.tabela('dur', x, z, ry);
    // Hizmet cebi (ekipman deposu önü) ve hizmet araçları
    K.duz('asfalt', -56, -36.6, -60.25, -55.45, G + 0.0006);
    for (const [ax, az, bx, bz] of [[-56, -60.3, -36.6, -60.3], [-56, -60.3, -56, -55.5], [-36.6, -60.3, -36.6, -55.5]]) K.bordur(ax, az, bx, bz);
    cizgi(-46.3, -57.9, 0.1, 4.4); K.arac(-51.4, -57.9, 0, 'van', 0xf4f5f3); K.arac(-40.2, -57.9, PI, 'pikap', 0xf4f5f3);
    // Etkin araçlar (gece farları yanar)
    K.arac(20.4, 26.2, PI / 2 + 0.12, 'sedan', 0x0f1113, { isikli: true });
    K.arac(KAPI.x + 3.3, KAPI.z + 2.6, PI / 2, 'suv', 0x9a9fa6, { isikli: true });
    K.arac(-52, 93.75, 0, 'hatchback', 0xf4f5f3, { isikli: true });
    K.arac(-94.25, 12, PI / 2, 'sedan', 0x4b5057, { isikli: true });
    // Araç bırakma adası: çiçek halkası
    const { x: dx0, z: dz0 } = c.DONGU, r = rng(88);
    for (let i = 0; i < (MOBIL ? 70 : 150); i++) { const a = r() * 2 * PI, d = 1.9 + r() * 1.35; (r() < 0.8 ? K.cicek : K.ot)(dx0 + Math.cos(a) * d, dz0 + Math.sin(a) * d, ['cicekOtMor', 'cicekOtSari', 'cicekOtMor'][(r() * 3) | 0], 0.75 + r() * 0.4, G + 0.24); }
    // Giriş meydanı: saksılar, çöp kutuları, bisiklet durağı
    for (const [x, z, ry] of [[-4.2, 13.4, 0], [-11.8, 13.4, 0], [4.2, 13.4, 0], [11.8, 13.4, 0], [36.8, 24.7, PI / 2], [30, 32.9, 0]]) K.saksi(x, z, ry, ozet(`s${x}${z}`), -0.33);
    K.saksiAgac(13.6, 16.4, 4, 'akcaagac', -0.33); K.saksiAgac(-13.6, 16.4, 7, 'akcaagac', -0.33); K.saksiAgac(41.6, 26.2, 2, 'kiraz', -0.33);
    K.geriDonusum(33.6, 33.0, 0); K.copKutusu(36.7, 29.2, -0.33); K.copKutusu(-9.6, 16.6, -0.33); K.copKutusu(15.8, 20.6, -0.33);
    K.bisikletDuragi(35.5, 17.6, 6);
    // Dinlenme bahçesi: tarhlar, çalılar, çöp kutuları
    for (const [x0, z0, t] of [[-55, 26.7, 21], [-44.6, 26.7, 22], [-55, 19.5, 23], [-44.6, 19.5, 24]]) K.tarh(x0, x0 + 4.6, z0, z0 + 1.8, t, t % 2 ? ['cicekOtSari', 'cicekOtKirmizi'] : ['cicekOtMor', 'cicekOtSari']);
    K.cit(-66.5, 30.7, -49.2, 30.7, 0.9, 0.6); K.cit(-44.8, 30.7, -29.2, 30.7, 0.9, 0.6);
    for (const [x, z] of [[-62, 18.8], [-58, 29.4], [-33, 18.8], [-36, 29.4], [-66, 26.5]]) K.calilik(x, z, 1.1, ozet(`b${x}${z}`));
    K.copKutusu(-52.2, 22.6, G); K.copKutusu(-41.8, 25.4, G); K.geriDonusum(-29.7, 26.6, -PI / 2);
    K.kaya(-65.5, 21.5, 0, 0.6, 0.4); K.kaya(-31.8, 20.4, 2, 0.5, 2.4);
    // Radyo alanı
    K.kaya(-88, -9, 5, 0.8, 1); K.calilik(-84, 11.5, 1.1, 61); K.calilik(-89, 11, 1, 62);
    // Yol kenarı peyzajı
    const rr = rng(909);
    for (let x = -84; x <= 68; x += 9.5) { if (Math.abs(x - 21) < 7 || Math.abs(x + 21) < 7) continue; K.calilik(x + (rr() - 0.5) * 3, 97.6 + rr() * 1.5, 1.05, ozet(`y${x}`), G, rr() < 0.6); if (rr() < 0.5) K.ot(x + 2.2, 97.2, 1.1 + rr() * 0.4); }
    for (const [x, z, v, s] of [[30, 99.5, 0, 0.7], [-34, 100, 2, 0.9], [-101.5, 30, 4, 0.8], [-101, -30, 1, 0.7], [66, -58.5, 3, 0.6]]) K.kaya(x, z, v, s, x);
    K.gozlemSahasi();
    K.anaKapi();
  };

  // ------------------------------------------------------------
  // Gözlem sahası: teleskop yerleştirme alanları, gözlem çayırı, kısık kırmızı aydınlatma
  // ------------------------------------------------------------
  K.gozlemSahasi = () => {
    // Yeni yürüyüş yolları (kırmızı işaretçili)
    const yol = (x0, z0, x1, z1, w = 2.2) => { const yatay = Math.abs(x1 - x0) > Math.abs(z1 - z0); yatay ? K.duz('parke', x0, x1, z0 - w / 2, z0 + w / 2, G - 0.0045) : K.duz('parke', x0 - w / 2, x0 + w / 2, z0, z1, G - 0.005); const L = Math.hypot(x1 - x0, z1 - z0); for (let t = 3; t < L - 1; t += 8) { const k = t / L; K.alcakIsik(x0 + (x1 - x0) * k + (yatay ? 0 : w / 2 + 0.35), z0 + (z1 - z0) * k + (yatay ? w / 2 + 0.35 : 0), M.kirmiziIsik); } };
    yol(13, -55.6, 13, -97.6); yol(-36, -97.6, 42, -97.6);
    // Teleskop yerleştirme alanları: beton taban, çelik ayak, enerji/veri bağlantı noktası
    const padler = [-30, -20, -8, 4, 22, 32];
    padler.forEach((x, i) => {
      const z = -102.6, F = mx(x, G, z);
      silindir(M.betonAcik, F, 0, 0.05, 0, 1.7, 0.1); C.ekle('padHalka', geoHalka, M.boyaSari, carp(F, mx(0, 0.104, 0, -PI / 2, 0, 0, 1.52, 1.52, 1)), null, false);
      K.duz('parke', x - 0.7, x + 0.7, z + 1.5, -98.6, G - 0.0048);
      kutu(M.antrasit, F, 1.25, 0.45, -0.9, 0.22, 0.9, 0.16); C.ekle('sarjLed', GEO.kutu, M.kirmiziIsik, carp(F, mx(1.25, 0.8, -0.815, 0, 0, 0, 0.1, 0.03, 0.006)), null, false);
      Carpisma.zeminDaire(x, z, 1.7, G + 0.09);
      const ad = `Teleskop alanı ${i + 1}`;
      if (i === 1 || i === 4) refraktor(carp(F, mx(0, 0.1, 0, 0, i === 1 ? 0.6 : -0.9, 0)), 'gozlem-sahasi', `${ad} · refraktör`);
      else { silindir(M.paslanmaz, F, 0, 0.55, 0, 0.11, 0.9); silindir(M.antrasit, F, 0, 1.02, 0, 0.17, 0.04); silindir(M.antrasit, F, 0, 0.12, 0, 0.26, 0.04); Carpisma.daire(x, z, 0.2, -0.4, 1.1); Yerlesim.ekle('gozlem-sahasi', `${ad} · montaj ayağı`, F, -0.3, 0.3, -0.3, 0.3); }
    });
    // Gökyüzü gözlem çayırı: açık alan, şezlonglar, kısık kırmızı işaretçiler
    const cx = 51, cz = -98, R = 8.6;
    const cayir = new THREE.Mesh(new THREE.CircleGeometry(R, 56), K.yuzey('cim', R * 2, R * 2, new THREE.Color(0.66, 1.3, 0.8))); cayir.rotation.x = -PI / 2; cayir.position.set(cx, G - 0.012, cz); cayir.receiveShadow = true; statik.add(cayir);
    const halka = new THREE.Mesh(new THREE.RingGeometry(R, R + 0.9, 64), K.yuzey('cakil', 12, 12)); halka.rotation.x = -PI / 2; halka.position.set(cx, G - 0.011, cz); halka.receiveShadow = true; statik.add(halka);
    for (let i = 0; i < 8; i++) { const a = (i / 8) * 2 * PI + 0.2; K.sezlong(cx + Math.cos(a) * 4.6, cz + Math.sin(a) * 4.6, -a + PI / 2 + PI); }
    for (let i = 0; i < 10; i++) { const a = (i / 10) * 2 * PI; K.alcakIsik(cx + Math.cos(a) * (R + 0.45), cz + Math.sin(a) * (R + 0.45), M.kirmiziIsik); }
    const P = mx(cx, G, cz); silindir(M.betonAcik, P, 0, 0.2, 0, 0.75, 0.4); C.ekle('gunSaati', GEO.duzlem, std(0xffffff, 0.6, 0, { map: D.kadran }), carp(P, mx(0, 0.402, 0, -PI / 2, 0, 0, 1.4, 1.4, 1)), null, false); Carpisma.daire(cx, cz, 0.78, -0.4, 0.5);
    Yerlesim.ekle('gozlem-sahasi', 'Gökyüzü gözlem çayırı', P, -R, R, -R, R, false);
    K.copKutusu(41.2, -96.2, G);
    // Kontrollü aydınlatma uyarısı
    K.yonPanosu(13 + 2.6, -58.2, 0, 'Karanlık Gökyüzü Alanı', [['●', 'Yalnızca kırmızı ışık kullanın'], ['●', 'Beyaz ışık ve flaş yasaktır']], 3.0);
    for (const [x, z, v, s] of [[-62, -100, 2, 0.9], [62, -84, 5, 0.7], [-14, -106.5, 0, 0.5]]) K.kaya(x, z, v, s, z);
  };
  const geoHalka = new THREE.RingGeometry(0.94, 1, 48);

  // Ağaç yasak bölgeleri (ana sayfadaki engellere ek)
  const YASAK = [[58, 104, 106, 146], [-58, -35, -62, -54], [38, 62, -110, -86], [-38, 44, -106, -94], [10, 16, -100, -54]];
  K.agacYasak = (x, z) => YASAK.some(([a, b, cc, d]) => x > a && x < b && z > cc && z < d);

  // ------------------------------------------------------------
  // Son adım: LOD örnekleyicilerini kur
  // ------------------------------------------------------------
  K.bitir = () => {
    // Araçlar
    const tipler = {};
    for (const a of K.araclar) (tipler[a.tip] ??= []).push(a);
    for (const [tip, liste] of Object.entries(tipler)) {
      const hi = aracUret(tip, false), lo = aracUret(tip, true);
      const parca = (u) => [{ geometri: u.parcalar.boya, malzeme: AM.boya, renkli: true }, { geometri: u.parcalar.cam, malzeme: AM.cam }, { geometri: u.parcalar.mat, malzeme: AM.mat }, { geometri: u.parcalar.metal, malzeme: AM.metal }, { geometri: u.parcalar.lens, malzeme: AM.lens, golge: false }];
      const l = new LodCogul([{ uzaklik: MOBIL ? 20 : 48, parcalar: parca(hi) }, { uzaklik: Infinity, parcalar: parca(lo) }]);
      for (const a of liste) l.ekle(a.F, a.renk);
      K.lodlar.push(l);
      // Etkin araç ışıkları
      for (const a of liste.filter((x) => x.isikli)) {
        const yon = new THREE.Vector3(1, 0, 0).transformDirection(a.F), aci = Math.atan2(-yon.z, yon.x);
        for (const p of hi.farlar) { const w = p.clone().applyMatrix4(a.F), m = new THREE.Mesh(GEO.kure, farMat); m.position.copy(w).addScaledVector(yon, 0.02); m.scale.set(0.05, 0.05, 0.09); m.rotation.y = aci + PI / 2; K.gece.add(m); const h = new THREE.Mesh(GEO.duzlem, farHale); h.position.copy(w).addScaledVector(yon, 0.06); h.rotation.y = aci + PI / 2; h.scale.set(0.9, 0.9, 1); K.gece.add(h); }
        for (const p of hi.stoplar) { const w = p.clone().applyMatrix4(a.F), h = new THREE.Mesh(GEO.duzlem, stopHale); h.position.copy(w).addScaledVector(yon, -0.05); h.rotation.y = aci - PI / 2; h.scale.set(0.6, 0.4, 1); K.gece.add(h); }
        const o = new THREE.Vector3().setFromMatrixPosition(a.F), hv = new THREE.Mesh(GEO.duzlem, farHavuz);
        hv.position.copy(o).addScaledVector(yon, hi.T.L / 2 + 7.4).setY(G + 0.02); hv.rotation.order = 'YXZ'; hv.rotation.set(-PI / 2, aci, 0); hv.scale.set(15, 7, 1); K.gece.add(hv);
      }
    }
    // Ağaçlar
    const agacGrup = {};
    for (const a of K.agaclar) (agacGrup[`${a.ad}:${a.varyant}`] ??= []).push(a);
    for (const [anahtar, liste] of Object.entries(agacGrup)) {
      const [ad, v] = anahtar.split(':'), hi = agacUret(ad, +v, false), lo = agacUret(ad, +v, true), T = AGAC_TURLERI[ad];
      const l = new LodCogul([
        { uzaklik: MOBIL ? 90 : 520, parcalar: [{ geometri: hi.govde, malzeme: BM.govde[T.kabuk] }, { geometri: hi.yaprak, malzeme: BM.yaprak[T.yaprak], aoDisi: true }] },
        { uzaklik: Infinity, parcalar: [{ geometri: lo.govde, malzeme: BM.govde[T.kabuk], golge: false }, { geometri: lo.yaprak, malzeme: BM.yaprak[T.yaprak], aoDisi: true }] },
      ]);
      for (const a of liste) l.ekle(a.F);
      K.lodlar.push(l);
    }
    for (const l of K.lodlar) l.insa(statik, aoDisi);
    // Güncelleme: kamera 1,5 m'den fazla yer değiştirdiğinde seviyeler yeniden dağıtılır
    const son = new THREE.Vector3(1e9, 0, 0); let bekle = 0;
    animasyonlar.push((dt, t) => {
      bitkiZamani(t);
      bekle -= dt; if (bekle > 0) return; bekle = 0.2;
      const k = kameraAl().position; if (k.distanceToSquared(son) < 2.25) return;
      son.copy(k); for (const l of K.lodlar) l.guncelle(k);
    });
    K.istatistik = () => ({ arac: K.araclar.length, agac: K.agaclar.length, sayac: K.sayac, lod: K.lodlar.length, ucgen: Object.fromEntries(Object.keys(ARAC_TIPLERI).map((t) => [t, [aracUret(t, false).ucgen, aracUret(t, true).ucgen]])) });
  };
  D.farHuzme ??= tuval(256, 128, (g, w, h) => { const img = g.createImageData(w, h), d = img.data; for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const u = x / w, v = (y / h - 0.5) * 2, yay = 0.16 + u * 0.84, k = Math.max(0, 1 - (v / yay) ** 2) * Math.pow(1 - u, 1.25) * Math.min(1, u * 9), i = (y * w + x) * 4; d[i] = d[i + 1] = d[i + 2] = 255 * k; d[i + 3] = 255; } g.putImageData(img, 0, 0); }, { renk: false });
  const farMat = new THREE.MeshBasicMaterial({ color: 0xfff6e0 });
  const farHale = new THREE.MeshBasicMaterial({ color: 0xfff1cf, map: D.hale, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
  const stopHale = new THREE.MeshBasicMaterial({ color: 0xff2414, map: D.hale, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
  const farHavuz = new THREE.MeshBasicMaterial({ color: 0xfff0cf, map: D.farHuzme, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false });
  for (const m of [farHale, stopHale, farHavuz]) m.fog = true;

  // Gündüz/gece geçişi (g: 0 gündüz … 1 gece)
  K.ortamUygula = (g) => {
    for (const m of disMalz) m.envMapIntensity = m.userData.ortamGuc * (1 - 0.94 * g);
    K.gece.visible = g > 0.02;
    farHale.opacity = 0.95 * g; stopHale.opacity = 0.8 * g; farHavuz.opacity = 0.34 * g;
    M.kirmiziIsik.emissiveIntensity = 0.15 + 1.6 * g;
    M.yesilLed.emissiveIntensity = 1.0 + 1.4 * g;
    for (const m of Object.values(tabelaMalz)) { if (!m.emissiveMap) { m.emissiveMap = m.map; m.needsUpdate = true; } m.emissiveIntensity = 0.1 * g; }
  };
  return K;
}
