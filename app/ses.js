// Astronomer Observatory — ses yöneticisi (AudioManager).
// Three.js AudioListener / PositionalAudio üzerine kurulu, olaya ve konuma tepki veren ses sistemi:
//   · oda ortamları (dinleyicinin bulunduğu odaya göre yumuşak geçiş, komşu odalardan boğuk sızıntı),
//   · dış mekân (gündüz/gece), ajan sesleri (klavye, fare, sandalye; mesafe ve yoğunluk sınırıyla),
//   · etkileşim sesleri (arayüz, kapı, teleskop, kamera), isteğe bağlı ortam müziği.
// Ses dosyaları /app/sesler/ altındadır ve scripts/ses-uret.mjs ile sentezlenir (özgün; telif kısıtı yok).
// Tarayıcı kuralları gereği ses, kullanıcının ilk etkileşiminden önce başlatılmaz. Dosya eksikse sessizce atlanır.
import * as THREE from 'three';
import { TERCIH, tercihYaz, tercihDinle } from './tercihler.js';

const KOK = '/astronomer-observatory/app/sesler/';
export const SES_VARSAYILAN = { ana: 0.8, ortam: 0.7, muzik: 0.2, etkilesim: 0.7, ajan: 0.6, cevre: 0.7, sinematik: 0.8, gece: 0.7, uzamsal: true, sessiz: false, departman: {} };
export const sesAyar = () => ({ ...SES_VARSAYILAN, ...(TERCIH.sesAyar ?? {}), departman: { ...(TERCIH.sesAyar?.departman ?? {}) } });
export function sesAyarYaz(anahtar, deger) { const a = sesAyar(); if (anahtar.startsWith('departman.')) a.departman[anahtar.slice(10)] = deger; else a[anahtar] = deger; tercihYaz('sesAyar', a); }
export const sesAyarSifirla = () => tercihYaz('sesAyar', structuredClone(SES_VARSAYILAN));

// Oda → ortam döngüsü. Ayarlardaki "departman sesleri" bu anahtarlarla açılıp kapanır.
const ODA_ORTAM = { arastirma: 'ort-arastirma', gezegen: 'ort-arastirma', otegezegen: 'ort-arastirma', kozmoloji: 'ort-arastirma', astrofoto: 'ort-arastirma', astrofizik: 'ort-astrofizik', spektroskopi: 'ort-astrofizik', radyo: 'ort-radyo', kontrol: 'ort-kontrol', uydu: 'ort-kontrol', kubbe: 'ort-kubbe', planetaryum: 'ort-kubbe', veri: 'ort-veri', superbilgisayar: 'ort-superbilgisayar', kutuphane: 'ort-kutuphane', arsiv: 'ort-kutuphane', konferans: 'ort-konferans', egitim: 'ort-ofis', yonetim: 'ort-ofis', atolye: 'ort-atolye', atrium: 'ort-atrium' };
export const DEPARTMAN_SESLERI = ['ort-arastirma', 'ort-astrofizik', 'ort-kontrol', 'ort-kubbe', 'ort-veri', 'ort-kutuphane', 'ort-konferans', 'ort-superbilgisayar', 'diger'];
const departmanAnahtari = (ort) => (DEPARTMAN_SESLERI.includes(ort) ? ort : 'diger');
const KATEGORILER = ['ortam', 'cevre', 'ajan', 'etkilesim', 'muzik'];
const AZAMI_KONUMSAL = 14, AZAMI_DUZ = 6, AZAMI_ORTAM = 3, AZAMI_TUS_SN = 16;

const D = { hazir: false, basliyor: false, kamera: null, sahne: null, durumAl: null, ajanAl: null, dinleyici: null, ac: null, G: {}, liste: {}, tampon: new Map(), eksik: new Set(), yuklenen: 0, toplam: 0,
  konumsal: [], duz: [], dongu: new Map(), surekli: new Map(), son: new Map(), ajan: new Map(), film: false, arkaPlan: false, gece: 0, oda: undefined, ic: false, t: 0, ortamT: 0, olayT: {}, tuslar: [] };
const _v = new THREE.Vector3();
const rastgele = (a, b) => a + Math.random() * (b - a);
const yumusat = (param, deger, sure = 0.4) => { try { param.setTargetAtTime(deger, D.ac.currentTime, sure); } catch { param.value = deger; } };

// ---------- Yükleme ----------
function tamponAl(ad) {
  if (!D.tampon.has(ad)) D.tampon.set(ad, fetch(`${KOK}${ad}.mp3`).then((r) => { if (!r.ok) throw new Error(`HTTP ${r.status}`); return r.arrayBuffer(); }).then((b) => D.ac.decodeAudioData(b)).then((t) => { D.yuklenen++; D.tampon.set(ad, t); return t; })
    .catch((e) => { if (!D.eksik.has(ad)) console.warn(`[ses] ${ad} yüklenemedi (${e.message}); bu ses atlanacak.`); D.eksik.add(ad); D.tampon.set(ad, null); return null; }));
  return D.tampon.get(ad);
}
const hazirTampon = (ad) => { const t = D.tampon.get(ad); if (t === undefined) { tamponAl(ad); return null; } return t instanceof AudioBuffer ? t : null; };
async function onYukle() {
  const adlar = Object.keys(D.liste); D.toplam = adlar.length;
  // Önce sık kullanılanlar, ardından kalanlar; aynı anda en çok 4 istek
  const once = adlar.filter((a) => /^(ui-|klavye|adim|ort-atrium|dis-|pencere|bildirim)/.test(a)), sira = [...once, ...adlar.filter((a) => !once.includes(a))];
  let i = 0; const isci = async () => { while (i < sira.length) await tamponAl(sira[i++]); };
  await Promise.all([isci(), isci(), isci(), isci()]);
}

// ---------- Kurulum ----------
function seviyeleriUygula() {
  if (!D.hazir) return;
  const a = sesAyar(), geceCarpani = 1 + (a.gece - 1) * D.gece;
  yumusat(D.dinleyici.gain.gain, a.sessiz ? 0 : a.ana * geceCarpani * (D.arkaPlan ? 0.12 : 1), 0.25);
  for (const k of KATEGORILER) yumusat(D.G[k].gain, D.film ? 0 : a[k], 0.35);
}
async function baslat() {
  if (D.hazir || D.basliyor || !D.kamera) return; D.basliyor = true;
  try {
    D.dinleyici = new THREE.AudioListener(); D.kamera.add(D.dinleyici); D.ac = D.dinleyici.context;
    if (D.ac.state === 'suspended') await D.ac.resume().catch(() => {});
    for (const k of KATEGORILER) { D.G[k] = D.ac.createGain(); D.G[k].gain.value = 0; D.G[k].connect(D.dinleyici.getInput()); }
    D.dinleyici.gain.gain.value = 0;
    try { const r = await fetch(`${KOK}liste.json`); if (r.ok) D.liste = (await r.json()).sesler ?? {}; else throw new Error(`HTTP ${r.status}`); }
    catch (e) { console.warn('[ses] Ses listesi yüklenemedi; ses sistemi sessiz kalacak:', e.message); D.liste = {}; }
    D.hazir = true; seviyeleriUygula();
    onYukle();
    document.addEventListener('visibilitychange', () => { D.arkaPlan = document.hidden; seviyeleriUygula(); });
    tercihDinle((d) => { if (d?.anahtar === 'sesAyar') seviyeleriUygula(); });
    arayuzDinle();
  } catch (e) { console.warn('[ses] Ses sistemi başlatılamadı:', e); } finally { D.basliyor = false; }
}

// ---------- Ses havuzu ----------
function sesOlustur(konumsal) {
  const ses = konumsal ? new THREE.PositionalAudio(D.dinleyici) : new THREE.Audio(D.dinleyici), lp = D.ac.createBiquadFilter();
  lp.type = 'lowpass'; lp.frequency.value = 18000; ses.setFilter(lp);
  const k = { ses, lp, oncelik: 0, bitis: 0, tutucu: null };
  if (konumsal) { ses.setDistanceModel('inverse'); k.tutucu = new THREE.Object3D(); k.tutucu.add(ses); D.sahne.add(k.tutucu); }
  return k;
}
function sesBul(havuz, azami, konumsal, oncelik) {
  let k = havuz.find((x) => !x.ses.isPlaying);
  if (!k && havuz.length < azami) { k = sesOlustur(konumsal); havuz.push(k); }
  if (!k) { k = havuz.filter((x) => x.oncelik <= oncelik).sort((a, b) => a.oncelik - b.oncelik || a.bitis - b.bitis)[0]; if (!k) return null; try { k.ses.stop(); } catch {} }
  return k;
}
const kanalaBagla = (ses, kategori) => { try { ses.gain.disconnect(); } catch {} ses.gain.connect(D.G[kategori] ?? D.G.etkilesim); };
const cesit = (ad, n) => `${ad}-${1 + Math.floor(Math.random() * n)}`;

// Tek seferlik ses. konum verilirse 3B dünyadaki yerinden duyulur; oda verilirse dinleyici başka odadayken boğuklaşır.
function cal(ad, { konum = null, kategori = 'etkilesim', seviye = 1, oncelik = 1, hiz = 1, aralik = 0, oda, ref = 2.5, anahtar = ad } = {}) {
  if (!D.hazir || D.film || sesAyar().sessiz) return false;
  const simdi = D.ac.currentTime;
  if (aralik && simdi - (D.son.get(anahtar) ?? -99) < aralik) return false;
  const t = hazirTampon(ad); if (!t) return false;
  let v = seviye, kesim = 18000;
  if (konum && oda !== undefined && D.oda !== undefined && oda !== D.oda) { v *= 0.32; kesim = 900; } // başka odadan: yalıtım
  const uzamsal = konum && sesAyar().uzamsal;
  if (konum && !uzamsal) { const u = D.kamera.getWorldPosition(_v).distanceTo(konum); v *= ref / (ref + Math.max(0, u - ref)); if (v < 0.01) return false; }
  const k = uzamsal ? sesBul(D.konumsal, AZAMI_KONUMSAL, true, oncelik) : sesBul(D.duz, AZAMI_DUZ, false, oncelik); if (!k) return false;
  if (uzamsal) { k.tutucu.position.copy(konum); k.tutucu.updateMatrixWorld(true); k.ses.setRefDistance(ref); k.ses.setRolloffFactor(1.4); k.ses.setMaxDistance(60); }
  kanalaBagla(k.ses, kategori); k.lp.frequency.value = kesim;
  k.ses.setBuffer(t); k.ses.setVolume(Math.max(0, Math.min(1.2, v))); k.ses.setPlaybackRate(hiz); k.oncelik = oncelik; k.bitis = simdi + t.duration / hiz;
  try { k.ses.play(); } catch { return false; }
  D.son.set(anahtar, simdi); return true;
}

// ---------- Döngüler (oda ortamı, dış mekân, müzik) ----------
function donguKur(ad, kategori) {
  const t = hazirTampon(ad); if (!t) return null;
  const m = D.liste[ad] ?? {}, src = D.ac.createBufferSource(), lp = D.ac.createBiquadFilter(), g = D.ac.createGain();
  src.buffer = t; src.loop = true;
  if (m.dongu) { src.loopStart = m.bas ?? 0.12; src.loopEnd = (m.bas ?? 0.12) + m.sure; } // MP3 dolgusunun içinden kusursuz döngü
  lp.type = 'lowpass'; lp.frequency.value = 18000; g.gain.value = 0;
  src.connect(lp).connect(g).connect(D.G[kategori]);
  src.start(0, (m.bas ?? 0) + Math.random() * (m.sure ?? t.duration) * 0.9);
  const d = { src, lp, g, sifir: 0 }; D.dongu.set(ad, d); return d;
}
function donguHedef(ad, kategori, seviye, boguk = false) {
  let d = D.dongu.get(ad);
  if (!d) { if (seviye < 0.01) return; d = donguKur(ad, kategori); if (!d) return; }
  yumusat(d.g.gain, seviye, 0.55); yumusat(d.lp.frequency, boguk ? 650 : 18000, 0.35);
  if (seviye < 0.005) { d.sifir ||= D.t; if (D.t - d.sifir > 4) { try { d.src.stop(); d.src.disconnect(); d.g.disconnect(); } catch {} D.dongu.delete(ad); } } else d.sifir = 0;
}

// Konumlu sürekli ses (kubbe dönüşü, teleskop motoru, konuşma uğultusu): seviye 0 olunca söner ve durur.
function surekli(anahtar, ad, konum, seviye, { kategori = 'cevre', ref = 6, oda } = {}) {
  if (!D.hazir) return;
  let s = D.surekli.get(anahtar);
  if (!s) {
    if (seviye < 0.01 || D.surekli.size >= 6) return; const t = hazirTampon(ad); if (!t) return;
    const ses = new THREE.PositionalAudio(D.dinleyici), tutucu = new THREE.Object3D(), m = D.liste[ad] ?? {};
    ses.setBuffer(t); ses.setLoop(true); if (m.dongu) { ses.loopStart = m.bas ?? 0.12; ses.loopEnd = (m.bas ?? 0.12) + m.sure; }
    ses.setDistanceModel('inverse'); ses.setRefDistance(ref); ses.setRolloffFactor(1.2); ses.setVolume(0); kanalaBagla(ses, kategori);
    tutucu.add(ses); D.sahne.add(tutucu); s = { ses, tutucu, sifir: 0 }; D.surekli.set(anahtar, s);
    try { ses.play(); } catch {}
  }
  s.tutucu.position.copy(konum);
  const v = seviye * (oda !== undefined && D.oda !== undefined && oda !== D.oda ? 0.35 : 1) * (sesAyar().uzamsal ? 1 : ref / (ref + Math.max(0, D.kamera.getWorldPosition(_v).distanceTo(konum) - ref)));
  yumusat(s.ses.gain.gain, D.film ? 0 : v, 0.25);
  if (seviye < 0.01) { s.sifir ||= D.t; if (D.t - s.sifir > 1.5) { try { s.ses.stop(); } catch {} D.sahne.remove(s.tutucu); D.surekli.delete(anahtar); } } else s.sifir = 0;
}

// ---------- Ortam: dinleyicinin konumuna göre hedef seviyeler ----------
function ortamGuncelle(d) {
  const a = sesAyar(), hedef = new Map();
  for (const o of d.odalar ?? []) {
    const ort = ODA_ORTAM[o.id] ?? (o.dolasim ? 'ort-atrium' : null); if (!ort || a.departman[departmanAnahtari(ort)] === false) continue;
    const w = (o.uzak <= 0 ? 1 : 0.3 * Math.max(0, 1 - o.uzak / 7)) * (o.dolasim ? 0.55 : 1) * d.yakinlik;
    const m = hedef.get(ort); if (!m || w > m.w) hedef.set(ort, { w, boguk: o.uzak > 0 });
  }
  const secilen = new Map([...hedef].sort((x, y) => y[1].w - x[1].w).slice(0, AZAMI_ORTAM));
  for (const ad of new Set([...D.dongu.keys(), ...secilen.keys()])) if (ad.startsWith('ort-')) { const h = secilen.get(ad); donguHedef(ad, 'ortam', h?.w ?? 0, h?.boguk ?? true); }
  // Dış mekân: içerideyken camın ardından hafifçe duyulur; gündüz ve gece katmanları gece değerine göre karışır
  const dis = d.ic ? 0.12 * d.yakinlik + (1 - d.yakinlik) * 0.8 : 1;
  donguHedef('dis-gunduz', 'cevre', dis * (1 - d.gece), d.ic); donguHedef('dis-gece', 'cevre', dis * d.gece * 0.9, d.ic);
  donguHedef('muzik-uzay', 'muzik', d.fp ? 0 : 1);
  if (Math.abs(d.gece - D.gece) > 0.02) { D.gece = d.gece; seviyeleriUygula(); }
}

// Ortam olayları: dinleyicinin bulunduğu yere göre seyrek, konumlu tek seferlik sesler
function ortamOlaylari(d) {
  const zamani = (ad, a, b) => { D.olayT[ad] ??= D.t + rastgele(a, b) * 0.5; if (D.t < D.olayT[ad]) return false; D.olayT[ad] = D.t + rastgele(a, b); return true; };
  const yakinNokta = (a, b, y0, y1) => { const ac = Math.random() * Math.PI * 2, u = rastgele(a, b); return new THREE.Vector3(d.konum.x + Math.cos(ac) * u, rastgele(y0, y1), d.konum.z + Math.sin(ac) * u); };
  if (!d.ic && d.yakinlik > 0.5) {
    if (d.gece < 0.35 && zamani('kus', 3, 9)) cal(cesit('kus', 5), { konum: yakinNokta(10, 32, 4, 11), kategori: 'cevre', seviye: rastgele(0.35, 0.7), oncelik: 0, hiz: rastgele(0.92, 1.1), ref: 9 });
    if (zamani('arac', 35, 80)) cal(Math.random() < 0.8 ? 'arac-gecis' : 'arac-park', { konum: yakinNokta(40, 70, 1, 1.5), kategori: 'cevre', seviye: 0.8, oncelik: 0, ref: 22 });
  }
  if (d.ic && d.odaId) {
    const ort = ODA_ORTAM[d.odaId];
    if (ort === 'ort-kutuphane' && zamani('sayfa', 5, 14)) cal(Math.random() < 0.75 ? cesit('sayfa', 2) : 'kitap', { konum: yakinNokta(2, 7, 0.9, 1.4), kategori: 'ortam', seviye: rastgele(0.3, 0.55), oncelik: 0, ref: 3 });
    if (ort === 'ort-kontrol' && zamani('telsiz', 7, 16)) cal(Math.random() < 0.6 ? cesit('telsiz', 3) : cesit('bip', 2), { konum: yakinNokta(2, 7, 1, 1.6), kategori: 'ortam', seviye: rastgele(0.3, 0.5), oncelik: 0, ref: 3 });
  }
}

// ---------- Ajan sesleri: en yakın birkaç ajan, toplam tuş yoğunluğu sınırlı ----------
function ajanSesleri() {
  const liste = D.ajanAl?.() ?? [], gorulen = new Set(), simdi = D.t;
  D.tuslar = D.tuslar.filter((z) => simdi - z < 1);
  let isbirligi = null;
  for (const a of liste) {
    gorulen.add(a.id);
    let s = D.ajan.get(a.id); if (!s) { s = { sonraki: simdi + rastgele(0, 0.6), seri: 0, hareket: a.ses?.hareket ?? 0, fare: 0 }; D.ajan.set(a.id, s); }
    if (a.ince === 'isbirligi' && !isbirligi) isbirligi = a;
    if (!a.ses) continue;
    if (a.ses.yaziyor && simdi >= s.sonraki && D.tuslar.length < AZAMI_TUS_SN) {
      const bosluk = Math.random() < 0.14;
      if (cal(bosluk ? 'klavye-bosluk' : cesit('klavye', 6), { konum: a.konum, kategori: 'ajan', seviye: rastgele(0.35, 0.62), oncelik: 0, hiz: rastgele(0.93, 1.09), oda: a.odaId, ref: 1.3 })) D.tuslar.push(simdi);
      // Yazı ritmi: kısa seriler ve aralarda duraklama
      s.seri = s.seri > 0 ? s.seri - 1 : Math.floor(rastgele(3, 14)); s.sonraki = simdi + (s.seri > 0 ? rastgele(0.07, 0.2) : rastgele(0.45, 1.7));
    }
    if (a.ses.fare && simdi >= s.fare) { cal(cesit('fare', 2), { konum: a.konum, kategori: 'ajan', seviye: 0.45, oncelik: 0, oda: a.odaId, ref: 1.3 }); s.fare = simdi + rastgele(0.7, 2.4); }
    if (a.ses.hareket !== s.hareket) { s.hareket = a.ses.hareket; if (Math.random() < 0.45) cal(cesit('sandalye', 2), { konum: a.konum, kategori: 'ajan', seviye: rastgele(0.3, 0.5), oncelik: 0, oda: a.odaId, ref: 1.6, aralik: 1.5, anahtar: 'sandalye' }); }
  }
  for (const id of D.ajan.keys()) if (!gorulen.has(id)) D.ajan.delete(id);
  // İş birliğindeki en yakın ajanın çevresinde düşük seviyeli konuşma uğultusu
  if (isbirligi) surekli('mirilti', 'mirilti', isbirligi.konum, 0.5, { kategori: 'ajan', ref: 2.2, oda: isbirligi.odaId });
  else if (D.surekli.has('mirilti')) surekli('mirilti', 'mirilti', D.surekli.get('mirilti').tutucu.position, 0, { kategori: 'ajan' });
}

// ---------- Arayüz sesleri ----------
function arayuzDinle() {
  document.addEventListener('click', (e) => { if (e.target.closest?.('button, [role="tab"], [role="radio"], select, input[type="checkbox"], .satir[data-ajan], tr[tabindex]')) cal('ui-tik', { seviye: 0.4, aralik: 0.05, oncelik: 2 }); }, true);
  const katman = document.querySelector('#pencere-katmani');
  if (katman) new MutationObserver((l) => { for (const m of l) { if ([...m.addedNodes].some((n) => n.nodeType === 1)) cal('pencere-ac', { seviye: 0.5, aralik: 0.12, oncelik: 2 }); if ([...m.removedNodes].some((n) => n.nodeType === 1)) cal('pencere-kapat', { seviye: 0.5, aralik: 0.12, oncelik: 2 }); } }).observe(katman, { childList: true });
}

export const SES = {
  // kamera, sahne: Three.js nesneleri · durum(): dinleyici bilgisi · ajanlar(): yakındaki ajanların ses durumu
  kur({ kamera, sahne, durum, ajanlar }) {
    Object.assign(D, { kamera, sahne, durumAl: durum, ajanAl: ajanlar });
    const ilk = () => { removeEventListener('pointerdown', ilk, true); removeEventListener('keydown', ilk, true); baslat(); };
    addEventListener('pointerdown', ilk, true); addEventListener('keydown', ilk, true);
  },
  baslat,
  get hazir() { return D.hazir; },
  cal,
  arayuz: (ad, seviye = 0.55) => cal(ad, { seviye, aralik: 0.08, oncelik: 2 }),
  surekli,
  adim: (yumusak) => cal(yumusak ? cesit('adim-yumusak', 3) : cesit('adim-sert', 4), { seviye: yumusak ? 0.5 : 0.42, hiz: rastgele(0.94, 1.07), aralik: 0.16, anahtar: 'adim', oncelik: 1 }),
  inis: () => cal('inis', { seviye: 0.6, aralik: 0.3 }),
  // Ajan olayları: yalnızca yakındaysa ve tür başına kısa aralıkla (100 ajan aynı anda ses üretmesin)
  ajanOlayi(tur, konum, oda) {
    if (!D.hazir || D.kamera.getWorldPosition(_v).distanceTo(konum) > 28) return;
    const ad = { basla: 'gorev-basla', bitti: 'gorev-bitti', hata: 'hata', ac: 'pc-ac', kapat: 'pc-kapat' }[tur]; if (!ad) return;
    cal(ad, { konum, kategori: 'ajan', seviye: tur === 'ac' || tur === 'kapat' ? 0.4 : 0.6, oncelik: 2, oda, ref: 3, aralik: 0.4, anahtar: `olay-${tur}` });
  },
  film(aktif) { if (D.film !== aktif) { D.film = aktif; seviyeleriUygula(); } },
  kare(dt) {
    if (!D.hazir) return; D.t += dt;
    const d = D.durumAl?.(); if (!d) return;
    D.oda = d.fp || d.yakinlik > 0.6 ? d.odaId ?? null : undefined; D.ic = d.ic;
    if (D.t - D.ortamT > 0.1) { D.ortamT = D.t; ortamGuncelle(d); ortamOlaylari(d); }
    ajanSesleri();
  },
  durum: () => ({ hazir: D.hazir, yuklenen: D.yuklenen, toplam: D.toplam, eksik: [...D.eksik], calan: D.konumsal.filter((k) => k.ses.isPlaying).length + D.duz.filter((k) => k.ses.isPlaying).length, havuz: D.konumsal.length + D.duz.length,
    donguler: [...D.dongu].map(([ad, x]) => [ad, +x.g.gain.value.toFixed(2)]), surekli: [...D.surekli.keys()], oda: D.oda, baglam: D.ac?.state, tusSn: D.tuslar.length, ana: D.dinleyici ? +D.dinleyici.gain.gain.value.toFixed(2) : 0 }),
};
globalThis.__ses = SES;
