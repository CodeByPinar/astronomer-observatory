// Araştırma bilgisayarı: masaüstü, ortak pencere yöneticisi ve görev çubuğu.
import { OFIS, ayarlariYukle, yildizlariYukle, defterYukle } from './ortak.js';
import { UYGULAMALAR } from './uygulamalar.js';
import { t, dilDinle, uygula, saatB } from './i18n.js';
import { PencereYoneticisi } from './pencere.js';
import { tamEkranDegistir, tamEkranda } from './tamekran.js';

let kok, yonetici, istasyonAdi = null, acik = false;
const ikon = (yol, boyut = 22) => `<svg viewBox="0 0 24 24" width="${boyut}" height="${boyut}" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${yol}</svg>`;

export function masaustuKur(ust) {
  kok = document.createElement('div'); kok.id = 'masaustu'; kok.hidden = true;
  kok.setAttribute('role', 'dialog'); kok.setAttribute('data-i18n-aria', 'masaustu.baslik');
  kok.innerHTML = `
    <div class="ms-duvar"></div>
    <div class="ms-ikonlar">${UYGULAMALAR.map((u) => `<button type="button" class="ms-ikon" data-uyg="${u.id}"><span style="--renk:${u.renk}">${ikon(u.ikon, 26)}</span><em data-i18n="uygulama.${u.id}"></em></button>`).join('')}</div>
    <div class="ms-katman"></div>
    <div class="ms-cubuk">
      <button type="button" class="ms-baslat" data-i18n-title="masaustu.uygulamalar">${ikon('<circle cx="12" cy="12" r="8"/><path d="M12 4v16M4 12h16"/>', 18)}<span data-i18n="masaustu.gozlemevi"></span></button>
      <div class="ms-gorevler"></div>
      <div class="ms-tepsi"><span class="ms-istasyon"></span><b class="ms-saat"></b>
        <button type="button" class="ms-tam" data-i18n-title="kabuk.tamEkran" data-i18n-aria="kabuk.tamEkran">${ikon('<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>', 16)}</button>
        <button type="button" class="ms-kalk"><span data-i18n="masaustu.kalk"></span> <kbd>Esc</kbd></button></div>
    </div>
    <div class="ms-menu" hidden>${UYGULAMALAR.map((u) => `<button type="button" data-uyg="${u.id}"><span style="--renk:${u.renk}">${ikon(u.ikon, 18)}</span><b data-i18n="uygulama.${u.id}"></b><small data-i18n="uygulama.${u.id}Ac"></small></button>`).join('')}</div>`;
  ust.appendChild(kok);
  yonetici = new PencereYoneticisi({ katman: kok.querySelector('.ms-katman'), gorevCubugu: kok.querySelector('.ms-gorevler'), depo: 'ao.yerlesim.masaustu', mobilKip: 'tam', bosluk: () => ({ ust: 0, alt: 0, sol: innerWidth < 760 ? 0 : 118, sag: 0 }), minW: 360, minH: 260 });
  for (const b of kok.querySelectorAll('[data-uyg]')) b.addEventListener('click', () => { kok.querySelector('.ms-menu').hidden = true; uygulamaAc(b.dataset.uyg); });
  kok.querySelector('.ms-baslat').onclick = () => { const m = kok.querySelector('.ms-menu'); m.hidden = !m.hidden; };
  kok.querySelector('.ms-kalk').onclick = () => masaustuKapat();
  kok.querySelector('.ms-tam').onclick = () => tamEkranDegistir('uygulama', kok);
  kok.querySelector('.ms-duvar').onclick = () => { kok.querySelector('.ms-menu').hidden = true; };
  addEventListener('keydown', (e) => {
    if (!acik || e.code !== 'Escape' || document.fullscreenElement) return;
    if (e.target.closest('input, textarea, select') && e.target.value) { e.target.blur(); return; }
    const m = kok.querySelector('.ms-menu'); if (!m.hidden) { m.hidden = true; return; }
    // ESC önce en üstteki uygulama penceresini kapatır, pencere kalmadıysa bilgisayardan kalkar
    const p = yonetici.odaktaki(); if (p) yonetici.kapat(p.id); else masaustuKapat();
  });
  setInterval(() => { if (acik) kok.querySelector('.ms-saat').textContent = saatB(new Date()); }, 1000);
  dilDinle(() => { istasyonYaz(); for (const p of yonetici.pencereler.values()) yenidenCiz(p); });
  uygula(kok);
}
const istasyonYaz = () => { kok.querySelector('.ms-istasyon').textContent = istasyonAdi ?? t('masaustu.istasyon'); };
// Dil değişince uygulama içeriği yeni dilde yeniden kurulur (pencere konumu korunur)
function yenidenCiz(p) {
  const u = UYGULAMALAR.find((x) => x.id === p.id); if (!u) return;
  try { p.ornek?.kapat?.(); } catch {}
  const g = p.el.querySelector('.pn-govde'); g.innerHTML = '';
  p.ornek = u.olustur(g, p.sonArg ?? null, { kapat: () => yonetici.kapat(p.id), istasyon: istasyonAdi });
}

export function masaustuAc({ uygulama = null, arg = null, istasyon = null } = {}) {
  ayarlariYukle(); yildizlariYukle(); defterYukle();
  istasyonAdi = istasyon; istasyonYaz();
  kok.querySelector('.ms-saat').textContent = saatB(new Date());
  kok.hidden = false; acik = true; document.body.classList.add('bilgisayarda');
  if (uygulama) uygulamaAc(uygulama, arg);
}
export function masaustuKapat() {
  if (!acik) return;
  if (tamEkranda() && document.fullscreenElement === kok) document.exitFullscreen().catch(() => {});
  acik = false; kok.hidden = true; document.body.classList.remove('bilgisayarda');
  dispatchEvent(new CustomEvent('ofis:masaustuKapandi'));
}
export const masaustuAcik = () => acik;
export const acikUygulamalar = () => yonetici.liste();
export const masaustuYoneticisi = () => yonetici;
export const masaustuYerlesimSifirla = () => yonetici.yerlesimSifirla();

export function uygulamaAc(id, arg = null) {
  const u = UYGULAMALAR.find((x) => x.id === id); if (!u) return null;
  const p = yonetici.ac({ id, baslik: `uygulama.${id}`, ikon: u.ikon, renk: u.renk, boyut: u.boyut, arg,
    icerik: (govde, a, bag) => u.olustur(govde, a, { ...bag, istasyon: istasyonAdi }) });
  if (arg != null) p.sonArg = arg;
  return p;
}
export const pencereKapat = (id) => yonetici.kapat(id);
export { OFIS };
