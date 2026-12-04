// Astronomer Observatory — gerçekçi ajan karakterleri.
// Modeller: Microsoft Rocketbox Avatar Library (MIT) — iskeletli, yüz şekilli (blendshape) avatarlar ve
// hareket yakalama oturma animasyonları; ayrıntı ve lisans: public/models/KAYNAKLAR.md.
// Bu modül mevcut karakter arayüzünü ({ kok, guncelle(dt, t, mod) }) aynen sağlar: ajanın masadaki konumu,
// modları (calisiyor / bosta / hata) ve görünürlük mantığı değişmez. Model yüklenemezse çağıran taraf
// eski prosedürel karaktere döner.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { clone as iskeletKlonla } from 'three/addons/utils/SkeletonUtils.js';

const KOK = '/astronomer-observatory/models/karakter/';
// Ajan → avatar eşlemesi (role ve mevcut görünüm tanımına göre). c: animasyon kümesi (m/f)
export const AVATARLAR = {
  atlas: { model: 'Business_Male_02', c: 'm' },      // Genel Yönetici: lacivert takım elbise
  vega: { model: 'Female_Adult_15', c: 'f' },         // Gözlem Planlayıcı: gömlek ve etek
  lyra: { model: 'Business_Female_01', c: 'f' },      // Literatür Araştırmacısı: koyu takım
  orion: { model: 'Medical_Male_01', c: 'm' },        // Astrofizikçi: laboratuvar önlüğü
  nova: { model: 'Business_Female_02', c: 'f' },         // Bilimsel Raporlama: bordo ceket, kendi gözlüğü      // Bilimsel Raporlama: bordo ceket
  mira: { model: 'Female_Adult_14', c: 'f' },         // Gezegen Bilimci: hırka, günlük şık
  sirius: { model: 'Male_Adult_05', c: 'm' },         // Gök Olayları Takipçisi: teknik yelek
  polaris: { model: 'Male_Adult_08', c: 'm' },        // Veri Analisti: açık mavi gömlek
  altair: { model: 'Business_Male_05', c: 'm', sac: false },      // Katalog Uzmanı: takım, mor gömlek
  rigel: { model: 'Business_Female_04', c: 'f' },     // Keşif Takip (görev kontrol): çizgili takım
  deneb: { model: 'Business_Male_06', c: 'm', sac: false },       // Gözlem Koşulları (görev kontrol): beyaz gömlek
  andromeda: { model: 'Female_Adult_07', c: 'f' },    // Astrofotoğrafçı: ceket ve kot
};
// Kadro büyüdükçe ajanlar avatarı adıyla seçer (kayıttaki 'avatar' alanı); her model için animasyon kümesi ve saç dokusu bilgisi:
const MODELLER = { Business_Male_02: { c: 'm' }, Female_Adult_15: { c: 'f' }, Business_Female_01: { c: 'f' }, Medical_Male_01: { c: 'm' }, Business_Female_02: { c: 'f' }, Female_Adult_14: { c: 'f' }, Male_Adult_05: { c: 'm' }, Male_Adult_08: { c: 'm' }, Business_Male_05: { c: 'm', sac: false }, Business_Female_04: { c: 'f' }, Business_Male_06: { c: 'm', sac: false }, Female_Adult_07: { c: 'f' } };
// Oturma yerleşimi: avatarın leğen kemiği sandalyeye göre (metre)
const OTURMA = { y: -0.03, z: -0.06 };
const TABAN = 'sit_table_idle_neutral_01', RAHAT = 'sit_table_idle_relaxed_01';
const TEK = { bosta: ['sit_table_idle_look_around', 'sit_table_idle_touch_face', 'sit_table_idle_scratch_head', 'sit_table_idle_yawn', 'sit_table_idle_stretch_arms', 'sit_table_gestic_thoughtful'], calisiyor: ['sit_table_gestic_thoughtful', 'sit_table_idle_look_around', 'sit_table_idle_touch_face'], hata: ['sit_table_gestic_shrug_01', 'sit_table_idle_scratch_head'] };

const yukleyici = new GLTFLoader(), dokuYukleyici = new THREE.TextureLoader(), onbellek = new Map();
// Dönüştürülen avatarlar aynı köşe tamponunu paylaşan çok sayıda parçadan (avatar başına 3–25 çizim) oluşur.
// Aynı malzemeyi kullanan parçalar, dizinleri art arda eklenerek tek ağda birleştirilir: karakter başına 2–4 çizim.
function parcalariBirlestir(kok) {
  const gruplar = new Map();
  kok.traverse((o) => {
    if (!o.isSkinnedMesh || !o.geometry.index) return;
    const k = o.geometry.attributes.position; if (!gruplar.has(k)) gruplar.set(k, new Map());
    const m = gruplar.get(k); if (!m.has(o.material)) m.set(o.material, []); m.get(o.material).push(o);
  });
  for (const m of gruplar.values()) for (const l of m.values()) {
    if (l.length < 2) continue;
    const ilk = l[0].geometry, toplam = l.reduce((t, o) => t + o.geometry.index.count, 0), dizi = new (ilk.attributes.position.count > 65535 ? Uint32Array : Uint16Array)(toplam);
    let n = 0; for (const o of l) { dizi.set(o.geometry.index.array, n); n += o.geometry.index.count; }
    const g = new THREE.BufferGeometry();
    for (const [ad, oz] of Object.entries(ilk.attributes)) g.setAttribute(ad, oz);
    g.morphAttributes = ilk.morphAttributes; g.morphTargetsRelative = ilk.morphTargetsRelative; g.setIndex(new THREE.BufferAttribute(dizi, 1));
    g.boundingBox = ilk.boundingBox; g.boundingSphere = ilk.boundingSphere;
    l[0].geometry = g; for (const o of l.slice(1)) o.parent.remove(o);
  }
}
const glb = (ad) => { if (!onbellek.has(ad)) onbellek.set(ad, yukleyici.loadAsync(`${KOK}${ad}.glb`).then((g) => { if (!ad.startsWith('anim_')) parcalariBirlestir(g.scene); return g; })); return onbellek.get(ad); };
// Dokular avatar başına bir kez yüklenir; aynı avatarı kullanan ajanlar aynı dokuyu ve malzemeyi paylaşır.
const dokuOnbellek = new Map();
const doku = (avatar, dosya, srgb) => { const a = `${avatar}/${dosya}`; if (!dokuOnbellek.has(a)) dokuOnbellek.set(a, dokuYukleyici.loadAsync(`${KOK}doku/${a}`).then((t) => { if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; }).catch(() => null)); return dokuOnbellek.get(a); };
const sinirla = (x, a, b) => Math.max(a, Math.min(b, x)), yum = (x) => { x = sinirla(x, 0, 1); return x * x * (3 - 2 * x); };
function rng(tohum) { let a = tohum >>> 0; return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const ozet = (s) => [...String(s)].reduce((h, c) => (Math.imul(h, 31) + c.charCodeAt(0)) | 0, 7);

const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3(), _d = new THREE.Vector3(), _e = new THREE.Vector3();
const _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _q3 = new THREE.Quaternion();
const dunyaKonum = (k, v) => v.setFromMatrixPosition(k.matrixWorld);
// Kemiğe dünya uzayında bir dönüş farkı uygular
function dunyaDondur(kemik, fark) {
  kemik.getWorldQuaternion(_q2).premultiply(fark);
  kemik.parent.getWorldQuaternion(_q3).invert();
  kemik.quaternion.copy(_q3.multiply(_q2));
  kemik.updateWorldMatrix(false, true);
}
const yonCevir = (kemik, simdi, hedef, agirlik = 1) => { if (simdi.lengthSq() < 1e-10 || hedef.lengthSq() < 1e-10) return; _q.setFromUnitVectors(simdi.normalize(), hedef.normalize()); if (agirlik < 1) _q.slerp(_q3.identity(), 1 - agirlik); dunyaDondur(kemik, _q.clone()); };

// Gözlük: baş kemiğine bağlı ince çerçeve (göz kemiklerinin konumuna göre yerleşir)
function gozlukEkle(K, renk = 0x16171b) {
  const bas = K.Bip01_Head, sol = K.Bip01_LEye, sag = K.Bip01_REye; if (!bas || !sol || !sag) return;
  const ters = bas.matrixWorld.clone().invert(), eL = dunyaKonum(sol, new THREE.Vector3()).applyMatrix4(ters), eR = dunyaKonum(sag, new THREE.Vector3()).applyMatrix4(ters);
  const tq = bas.getWorldQuaternion(new THREE.Quaternion()).invert(), z = new THREE.Vector3(0, 0, -1).applyQuaternion(tq), x = eR.clone().sub(eL).normalize(), y = new THREE.Vector3().crossVectors(z, x).normalize();
  z.crossVectors(x, y);
  const g = new THREE.Group(), olcek = bas.getWorldScale(new THREE.Vector3()).x, ara = eL.distanceTo(eR) * olcek;
  g.position.copy(eL).add(eR).multiplyScalar(0.5).addScaledVector(z, (globalThis.__gozlukZ ?? 0.027) / olcek).addScaledVector(y, -0.001 / olcek);
  g.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z)); g.scale.setScalar(1 / olcek);
  const mat = new THREE.MeshStandardMaterial({ color: renk, roughness: 0.35, metalness: 0.5 }), cam = new THREE.MeshPhysicalMaterial({ color: 0xdfeaf2, roughness: 0.05, metalness: 0, transparent: true, opacity: 0.08, depthWrite: false });
  const ekle = (geo, m, px, py, pz, rx = 0, ry = 0) => { const o = new THREE.Mesh(geo, m); o.position.set(px, py, pz); o.rotation.set(rx, ry, 0); g.add(o); return o; };
  const cember = new THREE.TorusGeometry(0.0205, 0.0011, 6, 28), mercek = new THREE.CircleGeometry(0.02, 24);
  for (const s of [-1, 1]) {
    ekle(cember, mat, s * ara / 2, 0, 0).scale.set(1.12, 0.9, 1); ekle(mercek, cam, s * ara / 2, 0, 0).scale.set(1.12, 0.9, 1);
    ekle(new THREE.BoxGeometry(0.0018, 0.0018, 0.095), mat, s * (ara / 2 + 0.026), 0.003, -0.047, 0, -s * 0.06);
  }
  ekle(new THREE.BoxGeometry(Math.max(0.004, ara - 0.044), 0.0016, 0.0016), mat, 0, 0.004, 0);
  g.traverse((o) => { if (o.isMesh) o.castShadow = false; });
  bas.add(g);
}

export async function rocketboxKarakter(ajan, { mobil = false } = {}) {
  const tanim = MODELLER[ajan.avatar] ? { model: ajan.avatar, ...MODELLER[ajan.avatar] } : AVATARLAR[ajan.avatar ?? ajan.id]; if (!tanim) return null;
  let kendiGozluk = false;
  const ek = mobil ? '_m' : '';
  const [gltf, anim, tGovde, nGovde, tKafa, nKafa, tSac] = await Promise.all([
    glb(tanim.model), glb(`anim_${tanim.c}`),
    doku(tanim.model, `body_color${ek}.jpg`, true), mobil ? null : doku(tanim.model, 'body_normal.jpg'),
    doku(tanim.model, `head_color${ek}.jpg`, true), mobil ? null : doku(tanim.model, 'head_normal.jpg'),
    tanim.sac === false ? null : doku(tanim.model, `opacity${ek}.png`, true),
  ]);
  const r = rng(ozet(ajan.id) + 91), kok = new THREE.Group(), ic = new THREE.Group(), sahne = iskeletKlonla(gltf.scene); // her ajan kendi iskelet kopyasını alır (geometri ve malzeme paylaşılır)
  // Avatar santimetre ölçeğinde ve +z'ye bakar; istasyonda ajan −z'ye (masaya) bakar
  ic.rotation.y = Math.PI; ic.scale.setScalar(0.01 * Math.max(0.94, Math.min(1.06, ajan.gorunum?.boy ?? 1))); ic.position.set(0, OTURMA.y, OTURMA.z); ic.add(sahne); kok.add(ic);
  const aglar = [], K = {};
  sahne.traverse((o) => {
    if (o.isBone || o.type === 'Object3D') K[o.name] = o;
    if (!o.isSkinnedMesh) return;
    aglar.push(o); o.castShadow = o.receiveShadow = true; o.frustumCulled = false;
    const m = o.material, ad = m.name;
    if (ad === 'govde') { m.map = tGovde; m.normalMap = nGovde; m.roughness = 0.82; }
    else if (ad === 'kafa') { m.map = tKafa; m.normalMap = nKafa; m.roughness = 0.6; }
    else if (/glasses/i.test(ad)) {
      // Modelin kendi gözlüğü: kütüphanede ayrı dokusu yok; çerçevesiz, hafif füme cam olarak çizilir
      kendiGozluk = true; m.map = null; m.color.set(0x1c2128); m.roughness = 0.1; m.metalness = 0.6; m.transparent = true; m.opacity = 0.3; m.depthWrite = false; o.castShadow = false; o.renderOrder = 3;
    }
    else if (ad === 'sac') { if (tSac) { m.map = tSac; m.alphaTest = tanim.alfa ?? 0.38; m.alphaToCoverage = true; m.side = THREE.DoubleSide; m.roughness = 0.55; } else o.visible = false; }
    m.needsUpdate = true;
  });
  kok.updateMatrixWorld(true);

  // ---- Dinlenme pozundan ölçümler ----
  const ILERI = new THREE.Vector3(0, 0, -1), ASAGI = new THREE.Vector3(0, -1, 0);
  const yerel = (kemik, dunyaYonu) => dunyaYonu.clone().applyQuaternion(kemik.getWorldQuaternion(new THREE.Quaternion()).invert()).normalize();
  const bas = K.Bip01_Head, boyun = K.Bip01_Neck, omurga = K.Bip01_Spine1 ?? K.Bip01_Spine;
  const basIleri = yerel(bas, ILERI);
  const kollar = ['L', 'R'].map((y) => {
    const ust = K[`Bip01_${y}_UpperArm`], on = K[`Bip01_${y}_Forearm`], el = K[`Bip01_${y}_Hand`], orta = K[`Bip01_${y}_Finger2`];
    const parmaklar = [0, 1, 2, 3, 4].map((i) => [K[`Bip01_${y}_Finger${i}`], K[`Bip01_${y}_Finger${i}1`], K[`Bip01_${y}_Finger${i}2`]].filter(Boolean).map((k) => {
      // Bükülme ekseni: parmak yönü × avuç içi yönü (dinlenme pozunda avuç aşağı bakar)
      const cocuk = k.children.find((c) => c.isBone), yon = cocuk ? dunyaKonum(cocuk, new THREE.Vector3()).sub(dunyaKonum(k, new THREE.Vector3())).normalize() : null;
      return { k, yon };
    }));
    for (const p of parmaklar) { let son = null; for (const e of p) { const yon = e.yon ?? son; son = yon; e.eksen = yerel(e.k, new THREE.Vector3().crossVectors(yon, ASAGI)); e.q0 = e.k.quaternion.clone(); } }
    return { y, s: y === 'L' ? -1 : 1, ust, on, el, parmaklar, parmakYerel: orta.position.clone().normalize(), avucYerel: yerel(el, ASAGI), faz: r() * 6 };
  });
  if (ajan.gorunum?.gozluk && !kendiGozluk) gozlukEkle(K);

  // ---- Animasyon ----
  const karistirici = new THREE.AnimationMixer(sahne), eylem = {};
  // İskelette karşılığı olmayan yardımcı izler (hareket çıkarımı, ayak izi) atılır; yoksa her klip için uyarı basılır
  for (const k of anim.animations) { k.tracks = k.tracks.filter((iz) => !/^(MotionExtractionHelper|Bip01_Footsteps)\./.test(iz.name)); const e = karistirici.clipAction(k); eylem[k.name] = e; }
  let taban = null, tek = null, tekBitis = 0, sonraki = 4 + r() * 10, mod0 = null, yazma = 0, bakma = 0, kirpma = 2 + r() * 3, kirp = 0, zaman = r() * 100, fareT = 0;
  const tabanAyarla = (ad, sure = 0.8) => {
    const e = eylem[ad] ?? eylem[TABAN]; if (!e || e === taban) return;
    e.enabled = true; e.setLoop(THREE.LoopRepeat, Infinity); e.setEffectiveWeight(1);
    if (!e.isRunning()) { e.reset(); e.time = r() * e.getClip().duration; e.play(); }
    if (taban) taban.crossFadeTo(e, sure, false); else e.fadeIn(0.01);
    taban = e;
  };
  // Ses sistemi için durum: yazıyor mu, eli farede mi, kaç kez belirgin hareket etti (sandalye sesi)
  const ses = { yaziyor: false, fare: false, hareket: 0 };
  const tekOynat = (ad) => { ses.hareket++;
    const e = eylem[ad]; if (!e || !taban) return;
    e.reset(); e.setLoop(THREE.LoopOnce, 1); e.clampWhenFinished = true; e.setEffectiveWeight(1); e.fadeIn(0.7).play();
    taban.fadeOut(0.7); tek = e; tekBitis = e.getClip().duration - 0.9;
  };
  const tekBitir = () => { if (!tek) return; tek.fadeOut(0.9); taban.reset(); taban.time = r() * taban.getClip().duration; taban.setEffectiveWeight(1).fadeIn(0.9).play(); tek = null; };

  // Masa üstü hedefleri (karakter köküne göre; istasyon kökü karakterin 5 cm önündedir)
  const KLAVYE = { y: 0.812, z: -0.455 }, FARE = new THREE.Vector3(0.34, 0.815, -0.46), EKRAN = new THREE.Vector3(0, 1.14, -1.02), MASA_Z = -0.37, MASA_Y = 0.795;
  const hedef = new THREE.Vector3(), kutup = new THREE.Vector3();

  function kolCoz(kol, T, w, elYonu) {
    const S = dunyaKonum(kol.ust, new THREE.Vector3()), E = dunyaKonum(kol.on, new THREE.Vector3()), H = dunyaKonum(kol.el, new THREE.Vector3());
    const l1 = S.distanceTo(E), l2 = E.distanceTo(H); if (l1 < 1e-5 || l2 < 1e-5) return;
    const yon = new THREE.Vector3().copy(T).sub(S), d = sinirla(yon.length(), Math.abs(l1 - l2) + 1e-3, l1 + l2 - 1e-3); yon.normalize();
    // Dirsek: omuz-el doğrusuna dik düzlemde, aşağı ve dışa doğru
    kutup.set(kol.s * 0.5, -1, 0.35).applyQuaternion(kok.getWorldQuaternion(_q)); kutup.addScaledVector(yon, -kutup.dot(yon)).normalize();
    const aci = Math.acos(sinirla((l1 * l1 + d * d - l2 * l2) / (2 * l1 * d), -1, 1));
    const E2 = new THREE.Vector3().copy(yon).multiplyScalar(Math.cos(aci)).addScaledVector(kutup, Math.sin(aci)).multiplyScalar(l1).add(S);
    yonCevir(kol.ust, E.sub(S), E2.sub(S));
    const E3 = dunyaKonum(kol.on, new THREE.Vector3()), H3 = dunyaKonum(kol.el, new THREE.Vector3()), T2 = new THREE.Vector3().copy(yon).multiplyScalar(d).add(S);
    yonCevir(kol.on, H3.sub(E3), T2.sub(E3));
    if (w > 0.01 && elYonu) {
      // El: parmaklar ileri (hafif içe), avuç aşağı
      const q = kol.el.getWorldQuaternion(new THREE.Quaternion()), f = _a.copy(kol.parmakYerel).applyQuaternion(q);
      const q1 = new THREE.Quaternion().setFromUnitVectors(f, elYonu).multiply(q), p = _b.copy(kol.avucYerel).applyQuaternion(q1);
      const asagi = _c.set(0, -1, 0); p.addScaledVector(elYonu, -p.dot(elYonu)).normalize(); asagi.addScaledVector(elYonu, -asagi.dot(elYonu)).normalize();
      const aci2 = Math.atan2(_d.crossVectors(p, asagi).dot(elYonu), p.dot(asagi)), qT = new THREE.Quaternion().setFromAxisAngle(elYonu, aci2).multiply(q1);
      q.slerp(qT, w); kol.el.parent.getWorldQuaternion(_q3).invert(); kol.el.quaternion.copy(_q3.multiply(q)); kol.el.updateWorldMatrix(false, true);
    }
  }

  const golgeli = aglar.filter((o) => o.castShadow);
  // Tek iskelet: klonlanan her ağ kendi iskelet kopyasını alır; hepsi ilkine bağlanır (karakter başına tek kemik dokusu).
  // Kemik matrisleri yalnızca animasyon güncellendiği karelerde yeniden hesaplanır; seyrek güncellenen uzak
  // karakterler her karede kemik dokusu yüklemez.
  const iskelet = aglar[0]?.skeleton; let kirli = true;
  if (iskelet) {
    for (const o of aglar.slice(1)) if (o.skeleton !== iskelet && o.skeleton.bones.length === iskelet.bones.length) o.bind(iskelet, o.bindMatrix);
    const asil = iskelet.update.bind(iskelet); iskelet.update = () => { if (kirli) { asil(); kirli = false; } };
  }
  return {
    kok, ses,
    // Ayrıntı düzeyi: 0 yakın (gölgeli) · 1, 2, 4 uzak (gölgesiz) · 3 görüş alanı dışında (çizilmez)
    lod(seviye) { ic.visible = seviye !== 3; for (const o of golgeli) o.castShadow = seviye === 0; },
    guncelle(dt, t, mod) {
      zaman += dt;
      // Mod → taban animasyon ve ara sıra tek seferlik doğal hareketler
      if (mod !== mod0) { mod0 = mod; tabanAyarla(mod === 'bosta' ? RAHAT : TABAN); if (tek) tekBitir(); sonraki = (mod === 'hata' ? 1.5 : 5) + r() * 8; }
      if (tek) { if (tek.time >= tekBitis || !tek.isRunning()) tekBitir(); }
      else if ((sonraki -= dt) <= 0) { const l = (TEK[mod] ?? TEK.bosta).filter((a) => eylem[a]); tekOynat(l[(r() * l.length) | 0]); sonraki = (mod === 'hata' ? 5 : mod === 'calisiyor' ? 16 : 9) + r() * (mod === 'calisiyor' ? 22 : 12); }
      karistirici.update(dt); kirli = true;
      if (!taban) return; // animasyon yoksa prosedürel katmanlar birikmesin
      const k = 1 - Math.exp(-dt * 3.2);
      yazma += ((mod === 'calisiyor' && !tek ? 1 : 0) - yazma) * k; bakma += ((mod === 'calisiyor' && !tek ? 0.75 : mod === 'hata' ? 0.35 : 0) - bakma) * k;
      ses.yaziyor = yazma > 0.6 && fareT < 0.5; ses.fare = mod === 'calisiyor' && fareT > 0.6;
      kok.updateWorldMatrix(true, true);
      const kq = kok.getWorldQuaternion(new THREE.Quaternion());
      // Çalışırken öne doğru hafif eğilme
      if (yazma > 0.01 && omurga) dunyaDondur(omurga, new THREE.Quaternion().setFromAxisAngle(_a.set(1, 0, 0).applyQuaternion(kq), -0.1 * yazma));
      // Kollar: klavye / fare hedefi; masa üstünde ellerin masaya gömülmesi engellenir
      fareT = (zaman % 11) < 2.6 ? Math.min(1, fareT + dt * 2.5) : Math.max(0, fareT - dt * 2.5);
      for (const kol of kollar) {
        const H = dunyaKonum(kol.el, hedef).clone(), yerelH = kok.worldToLocal(H.clone());
        const fare = kol.s === 1 ? yum(fareT) : 0, w = yazma;
        const tx = kol.s * 0.115 + Math.sin(zaman * 0.9 + kol.faz) * 0.035, tz = KLAVYE.z + Math.sin(zaman * 1.3 + kol.faz * 2) * 0.012;
        const T = new THREE.Vector3(tx, KLAVYE.y + Math.abs(Math.sin(zaman * 7 + kol.faz)) * 0.004, tz);
        if (fare > 0) T.lerp(_a.copy(FARE).add(_b.set(Math.sin(zaman * 2.1) * 0.03, 0, Math.cos(zaman * 1.7) * 0.02)), fare);
        yerelH.lerp(T, w);
        if (yerelH.z < MASA_Z && yerelH.y < MASA_Y) yerelH.y += (MASA_Y - yerelH.y) * yum((MASA_Z - yerelH.z) / 0.06);
        const elYonu = w > 0.01 ? _e.set(-kol.s * 0.22 * (1 - fare), -0.1, -1).normalize().applyQuaternion(kq).clone() : null;
        kolCoz(kol, kok.localToWorld(yerelH), w, elYonu);
        // Parmaklar: yazarken hafif kıvrık ve sırayla vuruş; farede sakin
        if (w > 0.01) kol.parmaklar.forEach((p, i) => p.forEach((e, j) => {
          const vurus = i === 0 ? 0 : Math.max(0, Math.sin(zaman * (8.5 + i * 1.3) + kol.faz + i * 1.7)) ** 5 * (1 - fare) * (0.5 + 0.5 * Math.sin(zaman * 0.7 + kol.faz));
          const aci = i === 0 ? 0.1 : [0.16, 0.34, 0.2][j] + (j === 0 ? vurus * 0.3 : vurus * 0.08);
          e.k.quaternion.slerp(_q2.copy(e.q0).multiply(_q.setFromAxisAngle(e.eksen, aci)), w);
        }));
      }
      // Baş: çalışırken monitöre bakar, ekranlar arasında yavaşça gezinir
      if (bakma > 0.01 && bas) {
        const T = kok.localToWorld(_a.copy(EKRAN).add(_b.set(Math.sin(zaman * 0.23 + kollar[0].faz) * 0.34, Math.sin(zaman * 0.31) * 0.05, 0)));
        const yon = T.sub(dunyaKonum(bas, _c)).normalize(), simdi = _d.copy(basIleri).applyQuaternion(bas.getWorldQuaternion(_q2));
        if (boyun) { yonCevir(boyun, simdi.clone(), yon.clone(), bakma * 0.35); simdi.copy(basIleri).applyQuaternion(bas.getWorldQuaternion(_q2)); }
        yonCevir(bas, simdi, yon, bakma * 0.8);
      }
      // Göz kırpma ve yüz ifadesi
      kirpma -= dt; if (kirpma <= 0) { kirp = 0.16; kirpma = 2.2 + r() * 4.5; }
      const kapak = kirp > 0 ? Math.sin(Math.PI * (1 - (kirp -= dt) / 0.16)) : 0;
      for (const a of aglar) {
        const s = a.morphTargetDictionary, f = a.morphTargetInfluences; if (!s) continue;
        if (s.EyeBlinkLeft != null) f[s.EyeBlinkLeft] = f[s.EyeBlinkRight] = sinirla(kapak, 0, 1);
        const kas = mod === 'hata' ? 0.55 : 0; if (s.BrowDownLeft != null) { f[s.BrowDownLeft] += (kas - f[s.BrowDownLeft]) * k; f[s.BrowDownRight] = f[s.BrowDownLeft]; }
        const gul = mod === 'bosta' ? 0.16 + 0.1 * Math.sin(zaman * 0.21) : 0.03; if (s.MouthSmileLeft != null) { f[s.MouthSmileLeft] += (gul - f[s.MouthSmileLeft]) * k; f[s.MouthSmileRight] = f[s.MouthSmileLeft]; }
      }
    },
  };
}
