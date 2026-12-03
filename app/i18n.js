// Merkezi yerelleştirme: anahtar tabanlı çeviri, eksik çeviride varsayılan dile dönüş,
// dile göre tarih/saat/sayı biçimleri. Yeni dil eklemek için DILLER'e girdi ve locales/<kod>.json yeterlidir.
export const DILLER = {
  tr: { ad: 'Türkçe', kisa: 'TR', yerel: 'tr-TR' },
  en: { ad: 'English', kisa: 'EN', yerel: 'en-GB' },
};
export const VARSAYILAN_DIL = 'tr';
const DEPO = 'ao.dil';
let aktif = VARSAYILAN_DIL, sozluk = {}, yedek = {};
const eksik = new Set();

async function yukle(kod) {
  const r = await fetch(`/astronomer-observatory/app/locales/${kod}.json`, { cache: 'no-cache' });
  if (!r.ok) throw new Error(`locales/${kod}.json: HTTP ${r.status}`);
  return r.json();
}
const bul = (s, anahtar) => anahtar.split('.').reduce((o, k) => (o && typeof o === 'object' ? o[k] : undefined), s);

export function kayitliDil() {
  try { const d = localStorage.getItem(DEPO); if (d && DILLER[d]) return d; } catch {}
  return VARSAYILAN_DIL;
}
export async function i18nBaslat(kod = kayitliDil()) {
  yedek = await yukle(VARSAYILAN_DIL);
  aktif = DILLER[kod] ? kod : VARSAYILAN_DIL;
  sozluk = aktif === VARSAYILAN_DIL ? yedek : await yukle(aktif).catch(() => yedek);
  document.documentElement.lang = aktif;
  uygula(document);
}
export const dil = () => aktif;
export const yerel = () => DILLER[aktif].yerel;

// t('a.b', { ad: 'x' }) → "… {ad} …" yer tutucuları doldurulur
export function t(anahtar, d) {
  let s = bul(sozluk, anahtar);
  if (s == null) { s = bul(yedek, anahtar); if (s == null) { eksik.add(anahtar); return anahtar; } if (aktif !== VARSAYILAN_DIL) eksik.add(anahtar); }
  if (typeof s !== 'string') return s;
  return d ? s.replace(/\{(\w+)\}/g, (_, k) => (d[k] ?? `{${k}}`)) : s;
}
// Dizi veya nesne döndüren anahtarlar için (ör. liste metinleri)
export const tv = (anahtar) => bul(sozluk, anahtar) ?? bul(yedek, anahtar) ?? null;

export async function dilAyarla(kod) {
  if (!DILLER[kod] || kod === aktif) return;
  sozluk = kod === VARSAYILAN_DIL ? yedek : await yukle(kod);
  aktif = kod;
  try { localStorage.setItem(DEPO, kod); } catch {}
  document.documentElement.lang = kod;
  uygula(document);
  dispatchEvent(new CustomEvent('ao:dil', { detail: kod }));
}
export const dilDinle = (fn) => { const f = (e) => fn(e.detail); addEventListener('ao:dil', f); return () => removeEventListener('ao:dil', f); };

// DOM: data-i18n (metin), data-i18n-title, data-i18n-placeholder, data-i18n-aria
export function uygula(kok = document) {
  for (const el of kok.querySelectorAll('[data-i18n]')) el.textContent = t(el.dataset.i18n);
  for (const el of kok.querySelectorAll('[data-i18n-title]')) el.title = t(el.dataset.i18nTitle);
  for (const el of kok.querySelectorAll('[data-i18n-placeholder]')) el.placeholder = t(el.dataset.i18nPlaceholder);
  for (const el of kok.querySelectorAll('[data-i18n-aria]')) el.setAttribute('aria-label', t(el.dataset.i18nAria));
}

// Biçimlendirme
export const sayiB = (n, b = 2, ek = {}) => (n == null || !Number.isFinite(Number(n)) ? '—' : new Intl.NumberFormat(yerel(), { maximumFractionDigits: b, ...ek }).format(Number(n)));
export const tarihSaatB = (d, ek) => (d ? new Date(d).toLocaleString(yerel(), ek ?? { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '—');
export const kisaZamanB = (d) => (d ? new Date(d).toLocaleString(yerel(), { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' }) : '—');
export const tarihB = (d, ek) => (d ? new Date(d).toLocaleDateString(yerel(), ek ?? { day: 'numeric', month: 'long', year: 'numeric' }) : '—');
export const saatB = (d, sn = false) => (d ? new Date(d).toLocaleTimeString(yerel(), sn ? { hour: '2-digit', minute: '2-digit', second: '2-digit' } : { hour: '2-digit', minute: '2-digit' }) : '—');
export const siralaB = (a, b) => String(a).localeCompare(String(b), yerel());
// Veri nesnelerinde dile özgü alan: o.ad_en yoksa o.ad
export const yerelAlan = (o, alan) => (o ? (aktif !== VARSAYILAN_DIL && o[`${alan}_${aktif}`]) || o[alan] : '');
export const eksikCeviriler = () => [...eksik];
