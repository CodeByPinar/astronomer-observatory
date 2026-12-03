// Ortak istemci katmanı: API, veri rozetleri, olay yolu, araştırma deposu, teleskop durumu ve hedef çözümleme.
import * as G from './gokbilim.js';
import { DERIN_GOK, PARLAK_YEDEK, GOREV_SABLONLARI } from './katalog.js';
import { t, sayiB, tarihSaatB, yerelAlan, dilDinle } from './i18n.js';

export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
export const sayi = (v, b = 2) => sayiB(v, b);
export const tarihSaat = (z) => tarihSaatB(z);
// Sunucu hata kodları dile göre çevrilir; kod yoksa sunucunun mesajı gösterilir
const sunucuHatasi = (j, kod) => new Error(j.kod ? t(`sunucu.${j.kod}`, j.d ?? {}) : j.mesaj || t('hata.istekBasarisiz', { kod }));

export async function api(yol) {
  const r = await fetch(yol, { headers: { Accept: 'application/json' } });
  const j = await r.json().catch(() => ({ ok: false, mesaj: `HTTP ${r.status}` }));
  if (!j.ok) throw sunucuHatasi(j, r.status);
  return j;
}
export async function apiPost(yol, govde) {
  const r = await fetch(yol, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(govde) });
  const j = await r.json().catch(() => ({ ok: false, mesaj: `HTTP ${r.status}` }));
  if (!j.ok) throw sunucuHatasi(j, r.status);
  return j;
}

// Veri türü rozeti: gerçek veri, hesaplama, simülasyon, temsili görsel
const ROZET = { gercek: ['rozet.gercek', 'r-gercek'], hesap: ['rozet.hesap', 'r-hesap'], sim: ['rozet.sim', 'r-sim'], temsili: ['rozet.temsili', 'r-sim'], hata: ['rozet.hata', 'r-hata'] };
export function rozet(tur, kaynak = '', ek = '') {
  const [ad, sinif] = ROZET[tur] ?? ROZET.sim;
  return `<span class="veri-rozet ${sinif}" title="${esc(kaynak)}">${t(ad)}</span>${kaynak ? `<span class="veri-kaynak">${esc(kaynak)}${ek ? ` · ${esc(ek)}` : ''}</span>` : ''}`;
}
export const kaynakSatiri = (j, tur = 'gercek') => `<div class="kaynak-satir">${rozet(tur, j?.kaynak?.ad ?? '', j?.sorguZamani ? t('rozet.sorgu', { zaman: tarihSaat(j.sorguZamani) }) : '')}${j?.onbellek ? `<span class="veri-kaynak">${t('rozet.onbellek')}</span>` : ''}${j?.eski ? `<span class="veri-kaynak uyari">${t('rozet.eski')}</span>` : ''}</div>`;
export const hataKutusu = (h) => `<div class="hata-kutu">${rozet('hata')}<span>${esc(h.message ?? h)}</span></div>`;

// Olay yolu
const yol = new EventTarget();
export const yay = (ad, detay = {}) => yol.dispatchEvent(new CustomEvent(ad, { detail: detay }));
export const dinle = (ad, fn) => { const f = (e) => fn(e.detail); yol.addEventListener(ad, f); return () => yol.removeEventListener(ad, f); };

// Ofis bağlamı (index.html doldurur): bildirim, ajanlar, ajanSec, gözlem/masaüstü açıcılar
export const OFIS = { bildirim: (m) => console.info(m), ajanlar: () => [], ajanSec: () => {}, gozlemAc: () => {}, masaustuAc: () => {} };

// Gözlemevi konumu ve zaman
export const KONUM = { ad: '', enlem: 36.824, boylam: 30.336, yukseklik: 2500, varsayilan: true };
let ayarSozu = null;
export function ayarlariYukle() {
  ayarSozu ??= api('/api/gok/ayarlar').then((j) => { Object.assign(KONUM, j.konum); return j; }).catch(() => null);
  return ayarSozu;
}
export const konumAdi = () => (KONUM.varsayilan || !KONUM.ad ? t('konum.varsayilan') : KONUM.ad);
export const ZAMAN = { mod: 'simdi', ozel: null };
export const simdi = () => (ZAMAN.mod === 'ozel' && ZAMAN.ozel ? new Date(ZAMAN.ozel) : new Date());

// Parlak yıldız kataloğu (SIMBAD, yoksa yedek liste)
export const YILDIZ = { liste: PARLAK_YEDEK, gercek: false, kaynak: null, yukleniyor: null };
export function yildizlariYukle() {
  YILDIZ.yukleniyor ??= api('/api/gok/parlak-yildizlar').then((j) => { YILDIZ.liste = j.yildizlar; YILDIZ.gercek = true; YILDIZ.kaynak = j; yay('yildizlar'); return j; }).catch((h) => { YILDIZ.hata = h.message; return null; });
  return YILDIZ.yukleniyor;
}

// Teleskop durumu (3B sahnedeki ana teleskop bu değerleri izler)
export const TELESKOP = { tip: 'ana', az: 180, alt: 45, hedefAz: 180, hedefAlt: 45, hiz: 4, takip: null, kontrolde: false, park: true, filtre: false };
export function teleskopYonelt(az, alt) { TELESKOP.hedefAz = G.norm360(az); TELESKOP.hedefAlt = Math.max(5, Math.min(89.5, alt)); TELESKOP.park = false; }
export function teleskopParket() { TELESKOP.takip = null; TELESKOP.hedefAz = 180; TELESKOP.hedefAlt = 45; TELESKOP.park = true; }
// Döngüde çağrılır: sınırlı açısal hızla hedefe yaklaşma
export function teleskopAdim(dt) {
  if (TELESKOP.takip) { const h = hedefBul(TELESKOP.takip); if (h && h.alt > 4) { TELESKOP.hedefAz = h.az; TELESKOP.hedefAlt = Math.min(89.5, h.alt); } }
  const daz = ((TELESKOP.hedefAz - TELESKOP.az + 540) % 360) - 180, dalt = TELESKOP.hedefAlt - TELESKOP.alt, adim = TELESKOP.hiz * dt;
  TELESKOP.az = G.norm360(TELESKOP.az + Math.sign(daz) * Math.min(Math.abs(daz), adim));
  TELESKOP.alt += Math.sign(dalt) * Math.min(Math.abs(dalt), adim);
  TELESKOP.hareket = Math.abs(daz) > 0.05 || Math.abs(dalt) > 0.05;
}

// Hedef çözümleme: güneş sistemi, derin gök (DSO) ve yıldızlar
let sistemOnbellek = { t: 0, z: 0, v: null };
export function sistem(zaman = simdi()) {
  const z = zaman.getTime();
  if (sistemOnbellek.v && Math.abs(z - sistemOnbellek.z) < 20000 && performance.now() - sistemOnbellek.t < 2000) return sistemOnbellek.v;
  sistemOnbellek = { t: performance.now(), z, v: G.gunesSistemi(zaman, KONUM) };
  return sistemOnbellek.v;
}
export function ufuk(raJ2000, decJ2000, zaman = simdi()) {
  const jd = G.julyenGunu(zaman), p = G.presesyon(raJ2000, decJ2000, jd), h = G.ufukKoordinati(p.ra, p.dec, G.yerelYildizZamani(jd, KONUM.boylam), KONUM.enlem);
  return { ...h, altGorunur: h.alt + G.kirilma(h.alt), raTarih: p.ra, decTarih: p.dec };
}
export function hedefBul(id, zaman = simdi()) {
  if (!id) return null;
  const s = sistem(zaman);
  if (s[id] && id !== '_meta') return { ...s[id], ad: t(`gok.${id}`), tur: id === 'gunes' ? 'gunes' : id === 'ay' ? 'ay' : 'gezegen', alt: s[id].altGorunur, grup: t('grup.gunesSistemi'), raJ2000: s[id].raJ2000 ?? s[id].ra, decJ2000: s[id].decJ2000 ?? s[id].dec };
  const d = DERIN_GOK.find((x) => x.id === id);
  if (d) { const u = ufuk(d.ra, d.dec, zaman); return { ...d, ad: yerelAlan(d, 'ad'), grup: t(`grup.${d.grup}`), raJ2000: d.ra, decJ2000: d.dec, ...u, alt: u.altGorunur }; }
  if (id.startsWith('*:')) {
    const y = YILDIZ.liste.find((x) => x.id === id.slice(2));
    if (y) { const u = ufuk(y.ra, y.dec, zaman); return { id, ad: y.ad ?? y.id, tur: 'yildiz', grup: t('grup.yildiz'), kadir: y.v, bv: y.bv, sp: y.sp, plx: y.plx, raJ2000: y.ra, decJ2000: y.dec, ...u, alt: u.altGorunur }; }
  }
  return null;
}
export function hedefListesi() {
  const gs = G.SISTEM_IDLERI.map((id) => ({ id, ad: id === 'gunes' ? t('gok.gunesFiltre') : t(`gok.${id}`), grup: t('grup.gunesSistemi') }));
  const dso = DERIN_GOK.map((d) => { const ad = yerelAlan(d, 'ad'); return { id: d.id, ad: `${ad}${d.id.startsWith('M') && !ad.startsWith('M') ? ` (${d.id})` : ''}`, grup: t(`grup.${d.grup}`) }; });
  const yil = YILDIZ.liste.filter((y) => y.ad).slice(0, 40).map((y) => ({ id: `*:${y.id}`, ad: y.ad, grup: t('grup.parlakYildiz') }));
  return [...gs, ...dso, ...yil];
}

// Araştırma deposu (sunucu: data/arastirma.json)
export const DEFTER = { notlar: [], gorevler: [], gozlemler: [], yuklendi: false };
export async function defterYukle() {
  try { const j = await api('/api/arastirma'); Object.assign(DEFTER, { notlar: j.notlar, gorevler: j.gorevler, gozlemler: j.gozlemler, yuklendi: true }); yay('defter'); } catch (h) { DEFTER.hata = h.message; }
  return DEFTER;
}
export async function defterIslem(govde) {
  const j = await apiPost('/api/arastirma', govde);
  await defterYukle();
  if (govde.islem === 'not-ekle') ilerleme('not', {});
  return j.sonuc;
}
export const notEkle = (baslik, metin, kaynak = null, etiketler = []) => defterIslem({ islem: 'not-ekle', baslik, metin, kaynak, etiketler }).then((n) => { OFIS.bildirim(t('defter.notKaydedildi', { baslik })); return n; });
// Görev şablonları etkin dilde
export const sablonlar = () => GOREV_SABLONLARI.map((s) => ({ ...s, baslik: yerelAlan(s, 'baslik'), aciklama: yerelAlan(s, 'aciklama'), adimlar: s.adimlar.map((a, i) => ({ ...a, ad: (s[`adimlar_${dilAdi()}`] ?? [])[i] ?? a.ad })) }));
const dilAdi = () => document.documentElement.lang || 'tr';
// Dil değişince önbellekteki adlar tazelenir
dilDinle(() => { sistemOnbellek = { t: 0, z: 0, v: null }; });

// Görev ilerlemesi: kullanıcı eylemleri aktif görev adımlarını otomatik işaretler
export async function ilerleme(tur, { hedef = null } = {}) {
  yay('eylem', { tur, hedef });
  if (!DEFTER.yuklendi) await defterYukle();
  const yapilacak = [];
  for (const g of DEFTER.gorevler) {
    if (g.durum !== 'aktif') continue;
    g.adimlar.forEach((a, i) => {
      if (a.tamam || a.tur !== tur) return;
      if (a.hedef && hedef && String(a.hedef).toLowerCase() !== String(hedef).toLowerCase()) return;
      if (a.hedef && !hedef) return;
      yapilacak.push({ g, i, a });
    });
  }
  for (const { g, i, a } of yapilacak) {
    await apiPost('/api/arastirma', { islem: 'gorev-adim', id: g.id, adim: i, tamam: true }).catch(() => {});
    OFIS.bildirim(t('defter.adimTamam', { ad: a.ad }));
  }
  if (yapilacak.length) await defterYukle();
}
