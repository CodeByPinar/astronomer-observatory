// Bildirim merkezi: açılır bildirimler, kalıcı geçmiş, okunmamış sayacı ve isteğe bağlı ses.
// Metinler çeviri anahtarıyla saklanır; dil değişince geçmiş yeni dilde gösterilir.
import { t, kisaZamanB } from './i18n.js';
import { TERCIH } from './tercihler.js';

const DEPO = 'ao.bildirimler', SINIR = 100;
export const BILDIRIM_TURLERI = {
  ajanBasladi: { seviye: 'bilgi', ikon: '<path d="M8 5v14l11-7z"/>' },
  ajanBitti: { seviye: 'basari', ikon: '<path d="M5 12.5 10 17 19 7"/>' },
  ajanHata: { seviye: 'hata', ikon: '<path d="M12 8v5M12 16.5v.5"/><path d="M10.3 3.9 2.6 17.2A2 2 0 0 0 4.3 20h15.4a2 2 0 0 0 1.7-2.8L13.7 3.9a2 2 0 0 0-3.4 0z"/>' },
  rapor: { seviye: 'basari', ikon: '<path d="M7 3h7l5 5v13H7z"/><path d="M14 3v5h5M10 13h6M10 17h6"/>' },
  gozlem: { seviye: 'basari', ikon: '<path d="M4 15 15 6l3 3.5L7 18.5z"/><path d="M10 17.5 8 21M12 15.8 15 21"/>' },
  baglantiKesildi: { seviye: 'uyari', ikon: '<path d="M3 3l18 18M8.5 16.5a5 5 0 0 1 7 0M5 13a10 10 0 0 1 5-2.8M19 13a10 10 0 0 0-2-1.6M12 20h.01"/>' },
  baglantiKuruldu: { seviye: 'basari', ikon: '<path d="M5 13a10 10 0 0 1 14 0M8.5 16.5a5 5 0 0 1 7 0M12 20h.01"/>' },
  genel: { seviye: 'bilgi', ikon: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 8h.01"/>' },
};
const tercihAnahtari = { ajanBasladi: 'ajanBasladi', ajanBitti: 'ajanBitti', ajanHata: 'ajanHata', rapor: 'rapor', gozlem: 'gozlem', baglantiKesildi: 'baglanti', baglantiKuruldu: 'baglanti' };

function oku() { try { return JSON.parse(localStorage.getItem(DEPO) || '[]'); } catch { return []; } }
export const GECMIS = oku();
const yaz = () => { try { localStorage.setItem(DEPO, JSON.stringify(GECMIS.slice(-SINIR))); } catch {} };

// Bildirim metni: { a: 'anahtar', d: {değişkenler} } veya düz metin
const metin = (m) => (m == null ? '' : typeof m === 'string' ? m : t(m.a, m.d));
export const bildirimBasligi = (b) => metin(b.baslik);
export const bildirimMetni = (b) => metin(b.metin);

let ses = null;
function sesCal(seviye) {
  // Ses sistemi başladıysa bildirim sesi onun üzerinden (Etkileşim seviyesi ve sessize alma ile) çalınır
  if (globalThis.__ses?.hazir) { globalThis.__ses.arayuz(seviye === 'hata' ? 'hata' : 'bildirim', 0.5); return; }
  if (!TERCIH.ses) return;
  try {
    ses ??= new AudioContext();
    const o = ses.createOscillator(), g = ses.createGain(), f = { hata: 220, uyari: 330, basari: 660, bilgi: 520 }[seviye] ?? 520;
    o.type = 'sine'; o.frequency.value = f; g.gain.value = 0.0001;
    o.connect(g).connect(ses.destination); const s = ses.currentTime;
    g.gain.exponentialRampToValueAtTime(0.08, s + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, s + 0.35);
    o.start(s); o.stop(s + 0.4);
  } catch {}
}

let kap = null;
export function bildirimKur(kapsayici) { kap = kapsayici; }
// tur: BILDIRIM_TURLERI anahtarı; acil: tercihten bağımsız gösterim (işlem sonucu gibi)
export function bildirimGonder({ tur = 'genel', baslik, metin: m = null, kalici = true, sure = 4200, seviye = null }) {
  const bt = BILDIRIM_TURLERI[tur] ?? BILDIRIM_TURLERI.genel, sv = seviye ?? bt.seviye;
  const kayit = { id: `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`, tur, seviye: sv, baslik, metin: m, zaman: new Date().toISOString(), okundu: false };
  if (kalici) { GECMIS.push(kayit); if (GECMIS.length > SINIR) GECMIS.splice(0, GECMIS.length - SINIR); yaz(); }
  const izin = tur === 'genel' || TERCIH.bildirim[tercihAnahtari[tur]] !== false;
  if (izin && TERCIH.bildirim.acilir && kap) {
    const el = document.createElement('div');
    el.className = `bildirim ${sv === 'hata' ? 'hata' : sv}`; el.setAttribute('role', sv === 'hata' ? 'alert' : 'status');
    el.innerHTML = `<i aria-hidden="true"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${bt.ikon}</svg></i><div><b></b>${m ? '<span></span>' : ''}</div>`;
    el.querySelector('b').textContent = metin(baslik); if (m) el.querySelector('span').textContent = metin(m);
    kap.append(el);
    while (kap.children.length > 4) kap.firstElementChild.remove();
    setTimeout(() => { el.classList.add('cikis'); setTimeout(() => el.remove(), 320); }, sure);
  }
  if (izin) sesCal(sv);
  dispatchEvent(new CustomEvent('ao:bildirim', { detail: kayit }));
  return kayit;
}
export const okunmamis = () => GECMIS.filter((b) => !b.okundu).length;
export function tumunuOkundu() { for (const b of GECMIS) b.okundu = true; yaz(); dispatchEvent(new CustomEvent('ao:bildirim', { detail: null })); }
export function gecmisiTemizle() { GECMIS.length = 0; yaz(); dispatchEvent(new CustomEvent('ao:bildirim', { detail: null })); }
export const bildirimZamani = (b) => kisaZamanB(b.zaman);
