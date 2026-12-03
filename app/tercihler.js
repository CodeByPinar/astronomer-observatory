// Kalıcı kullanıcı tercihleri (localStorage). Değişiklikler 'ao:tercih' olayıyla duyurulur.
const DEPO = 'ao.tercihler';
export const VARSAYILAN = {
  tema: 'acik', // acik | koyu | sistem
  olcek: 1, // arayüz ölçeği 0.85–1.25
  bildirim: { acilir: true, ajanBasladi: true, ajanBitti: true, ajanHata: true, rapor: true, gozlem: true, baglanti: true },
  ses: false,
  kameraHassasiyet: 1, // mimari mod yörünge kamerası
  fareHassasiyet: 1, // birinci şahıs bakış
  kalite: 'yuksek', // dusuk | orta | yuksek
  varsayilanMod: 'mimari', // mimari | fp
  solMenuDar: false,
};
function oku() {
  try {
    const d = JSON.parse(localStorage.getItem(DEPO) || '{}');
    return { ...structuredClone(VARSAYILAN), ...d, bildirim: { ...VARSAYILAN.bildirim, ...(d.bildirim ?? {}) } };
  } catch { return structuredClone(VARSAYILAN); }
}
export const TERCIH = oku();
export function tercihYaz(anahtar, deger) {
  if (anahtar.includes('.')) { const [a, b] = anahtar.split('.'); TERCIH[a] = { ...TERCIH[a], [b]: deger }; } else TERCIH[anahtar] = deger;
  try { localStorage.setItem(DEPO, JSON.stringify(TERCIH)); } catch {}
  temaUygula();
  dispatchEvent(new CustomEvent('ao:tercih', { detail: { anahtar, deger } }));
}
export const tercihDinle = (fn) => { const f = (e) => fn(e.detail); addEventListener('ao:tercih', f); return () => removeEventListener('ao:tercih', f); };

// Tema ve arayüz ölçeği
const koyuSorgu = matchMedia('(prefers-color-scheme: dark)');
export const etkinTema = () => (TERCIH.tema === 'sistem' ? (koyuSorgu.matches ? 'koyu' : 'acik') : TERCIH.tema);
export function temaUygula() {
  const kok = document.documentElement;
  kok.dataset.tema = etkinTema();
  kok.style.setProperty('--ui-olcek', String(Math.max(0.8, Math.min(1.3, Number(TERCIH.olcek) || 1))));
}
koyuSorgu.addEventListener?.('change', () => { if (TERCIH.tema === 'sistem') { temaUygula(); dispatchEvent(new CustomEvent('ao:tercih', { detail: { anahtar: 'tema' } })); } });
temaUygula();
