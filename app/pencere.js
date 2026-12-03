// Paylaşılan pencere yöneticisi: genel yönetim paneli ve araştırma bilgisayarı aynı bileşeni kullanır.
// Özellikler: büyüt / küçült / eski boyuta dön / kapat, başlıktan sürükleme, kenar ve köşelerden boyutlandırma,
// öne getirme, çakışmayı azaltan yerleşim, ekran sınırına sığdırma, kalıcı yerleşim, mobilde tam ekran veya alt panel.
import { t, dilDinle } from './i18n.js';
import { tamEkranGir, tamEkranCik } from './tamekran.js';

const SVG = (yol, b = 16) => `<svg viewBox="0 0 24 24" width="${b}" height="${b}" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${yol}</svg>`;
const IKON = {
  kucult: '<path d="M6 17h12"/>',
  buyut: '<rect x="5" y="5" width="14" height="14" rx="1.5"/>',
  geri: '<rect x="4" y="8" width="12" height="12" rx="1.5"/><path d="M8 8V5.5A1.5 1.5 0 0 1 9.5 4H18.5A1.5 1.5 0 0 1 20 5.5v9a1.5 1.5 0 0 1-1.5 1.5H16"/>',
  kapat: '<path d="M6 6l12 12M18 6 6 18"/>',
  tamEkran: '<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>',
  tamEkranCik: '<path d="M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5"/>',
};
const KENARLAR = ['n', 's', 'e', 'w', 'ne', 'nw', 'se', 'sw'];
let zSayac = 100;
const yoneticiler = new Set();

export class PencereYoneticisi {
  constructor({ katman, gorevCubugu = null, depo = null, mobilKip = 'tam', bosluk = () => ({ ust: 0, alt: 0, sol: 0, sag: 0 }), minW = 340, minH = 220 }) {
    Object.assign(this, { katman, gorevCubugu, depo, mobilKip, bosluk, minW, minH });
    this.pencereler = new Map();
    this.yerlesim = this.yerlesimOku();
    yoneticiler.add(this);
    dilDinle(() => { for (const p of this.pencereler.values()) this.basligiYaz(p); });
    addEventListener('resize', () => { for (const p of this.pencereler.values()) this.sigdir(p); });
    document.addEventListener('fullscreenchange', () => { for (const p of this.pencereler.values()) this.tamEkranGoster(p); });
  }
  mobil() { return innerWidth < 760; }
  alan() {
    const b = this.bosluk(), r = this.katman.getBoundingClientRect();
    return { x: b.sol, y: b.ust, w: Math.max(200, r.width - b.sol - b.sag), h: Math.max(160, r.height - b.ust - b.alt) };
  }
  yerlesimOku() { if (!this.depo) return {}; try { return JSON.parse(localStorage.getItem(this.depo) || '{}'); } catch { return {}; } }
  yerlesimYaz() {
    if (!this.depo) return;
    const v = { ...this.yerlesim };
    for (const [id, p] of this.pencereler) if (!this.mobil()) v[id] = { x: p.x, y: p.y, w: p.w, h: p.h, buyuk: p.buyuk };
    this.yerlesim = v;
    try { localStorage.setItem(this.depo, JSON.stringify(v)); } catch {}
  }
  yerlesimSifirla() {
    this.yerlesim = {};
    try { if (this.depo) localStorage.removeItem(this.depo); } catch {}
    let i = 0;
    for (const p of this.pencereler.values()) { p.buyuk = false; const k = this.bosKonum(p.vw, p.vh, p, i++); Object.assign(p, k, { w: p.vw, h: p.vh }); this.uygula(p); }
  }

  // Açık pencerelerle en az örtüşen konum (kademeli aday ızgarası)
  bosKonum(w, h, haric = null, sira = 0) {
    const a = this.alan(); w = Math.min(w, a.w - 16); h = Math.min(h, a.h - 16);
    const digerleri = [...this.pencereler.values()].filter((p) => p !== haric && !p.kucuk && !p.buyuk);
    let en = null, enOrtusme = Infinity;
    const adimX = Math.max(40, (a.w - w) / 6), adimY = Math.max(36, (a.h - h) / 4);
    for (let y = a.y + 12; y <= a.y + a.h - h - 4; y += adimY) for (let x = a.x + 12; x <= a.x + a.w - w - 4; x += adimX) {
      let o = 0;
      for (const p of digerleri) o += Math.max(0, Math.min(x + w, p.x + p.w) - Math.max(x, p.x)) * Math.max(0, Math.min(y + h, p.y + p.h) - Math.max(y, p.y));
      o += (x - a.x) * 0.01 + (y - a.y) * 0.01;
      if (o < enOrtusme) { enOrtusme = o; en = { x, y }; }
    }
    return en ?? { x: a.x + 12 + (sira % 6) * 28, y: a.y + 12 + (sira % 6) * 26 };
  }
  sigdir(p) {
    const a = this.alan();
    p.w = Math.max(Math.min(this.minW, a.w), Math.min(p.w, a.w)); p.h = Math.max(Math.min(this.minH, a.h), Math.min(p.h, a.h));
    p.x = Math.max(a.x, Math.min(p.x, a.x + a.w - p.w)); p.y = Math.max(a.y, Math.min(p.y, a.y + a.h - p.h));
    this.uygula(p);
  }
  uygula(p) {
    const a = this.alan(), m = this.mobil(), s = p.el.style;
    p.el.classList.toggle('buyuk', p.buyuk || (m && this.mobilKip === 'tam'));
    p.el.classList.toggle('alt-panel', m && this.mobilKip === 'alt' && !p.buyuk);
    p.el.hidden = !!p.kucuk;
    if (m) { s.left = s.top = s.width = s.height = ''; }
    else if (p.buyuk) { s.left = `${a.x}px`; s.top = `${a.y}px`; s.width = `${a.w}px`; s.height = `${a.h}px`; }
    else { s.left = `${p.x}px`; s.top = `${p.y}px`; s.width = `${p.w}px`; s.height = `${p.h}px`; }
    const bd = p.el.querySelector('[data-is=buyut]');
    bd.innerHTML = SVG(p.buyuk ? IKON.geri : IKON.buyut, 14);
    bd.setAttribute('aria-label', t(p.buyuk ? 'pencere.geriAl' : 'pencere.buyut')); bd.title = bd.getAttribute('aria-label');
    p.dugme?.classList.toggle('kucuk', !!p.kucuk);
  }
  basligiYaz(p) {
    const b = typeof p.baslik === 'function' ? p.baslik() : t(p.baslik);
    p.el.querySelector('.pn-baslik h2').textContent = b; p.el.setAttribute('aria-label', b);
    if (p.dugme) p.dugme.querySelector('span.ad').textContent = b;
    for (const [is, a] of [['kucult', 'pencere.kucult'], ['kapat', 'pencere.kapat'], ['tam', 'pencere.tamEkran']]) { const d = p.el.querySelector(`[data-is=${is}]`); if (d) { d.setAttribute('aria-label', t(a)); d.title = t(a); } }
    this.uygula(p);
  }
  tamEkranGoster(p) {
    const tam = document.fullscreenElement === p.el, d = p.el.querySelector('[data-is=tam]');
    p.el.classList.toggle('tam-ekran', tam);
    if (d) { d.innerHTML = SVG(tam ? IKON.tamEkranCik : IKON.tamEkran, 14); d.setAttribute('aria-pressed', String(tam)); }
  }

  ac({ id, baslik, ikon = '', renk = '#1f3a5f', boyut = [760, 520], icerik, tamEkran = true, arg = null }) {
    if (this.pencereler.has(id)) { const p = this.pencereler.get(id); this.goster(p); if (arg != null) p.ornek?.guncelle?.(arg); return p; }
    const el = document.createElement('section'); el.className = 'pencere giris'; el.dataset.pencere = id; el.setAttribute('role', 'dialog');
    el.innerHTML = `<header class="pn-baslik"><span class="pn-ikon" style="--renk:${renk}">${ikon ? SVG(ikon, 15) : ''}</span><h2></h2>
      <div class="pn-dugmeler">${tamEkran ? `<button type="button" data-is="tam">${SVG(IKON.tamEkran, 14)}</button>` : ''}<button type="button" data-is="kucult">${SVG(IKON.kucult, 14)}</button><button type="button" data-is="buyut"></button><button type="button" data-is="kapat" class="pn-kapat">${SVG(IKON.kapat, 14)}</button></div></header>
      <div class="pn-govde"></div>${KENARLAR.map((k) => `<div class="pn-kenar k-${k}" data-kenar="${k}" aria-hidden="true"></div>`).join('')}`;
    this.katman.appendChild(el);
    const a = this.alan(), [vw, vh] = [Math.min(boyut[0], a.w - 16), Math.min(boyut[1], a.h - 16)];
    const kayit = this.yerlesim[id];
    const p = { id, el, baslik, ikon, renk, vw, vh, buyuk: false, kucuk: false, ...(kayit ? { x: kayit.x, y: kayit.y, w: kayit.w, h: kayit.h, buyuk: !!kayit.buyuk } : { ...this.bosKonum(vw, vh, null, this.pencereler.size), w: vw, h: vh }) };
    this.pencereler.set(id, p);
    if (this.gorevCubugu) {
      p.dugme = document.createElement('button'); p.dugme.type = 'button'; p.dugme.className = 'pn-gorev';
      p.dugme.innerHTML = `<i style="--renk:${renk}">${ikon ? SVG(ikon, 14) : ''}</i><span class="ad"></span>`;
      p.dugme.onclick = () => (p.kucuk || !p.el.classList.contains('odak') ? this.goster(p) : this.kucult(p));
      this.gorevCubugu.appendChild(p.dugme);
    }
    el.addEventListener('pointerdown', () => this.odakla(p), true);
    el.querySelector('[data-is=kucult]').onclick = (e) => { e.stopPropagation(); this.kucult(p); };
    el.querySelector('[data-is=buyut]').onclick = () => this.buyutDegistir(p);
    el.querySelector('[data-is=kapat]').onclick = () => this.kapat(id);
    el.querySelector('[data-is=tam]')?.addEventListener('click', () => this.tamEkranDegistir(p));
    el.querySelector('.pn-baslik').addEventListener('dblclick', (e) => { if (!e.target.closest('button')) this.buyutDegistir(p); });
    this.surukle(p); this.boyutlandir(p);
    this.basligiYaz(p); this.sigdir(p); this.odakla(p);
    setTimeout(() => el.classList.remove('giris'), 20);
    try { p.ornek = icerik(el.querySelector('.pn-govde'), arg, { kapat: () => this.kapat(id), pencere: p, yonetici: this }); }
    catch (h) { el.querySelector('.pn-govde').innerHTML = `<div class="hata-kutu">${t('hata.uygulamaBaslatilamadi')}: ${String(h.message).replace(/</g, '&lt;')}</div>`; console.error(h); }
    dispatchEvent(new CustomEvent('ao:pencere', { detail: { id, islem: 'ac' } }));
    return p;
  }
  surukle(p) {
    const baslik = p.el.querySelector('.pn-baslik');
    baslik.addEventListener('pointerdown', (e) => {
      if (e.button !== 0 || e.target.closest('button') || this.mobil()) return;
      e.preventDefault();
      const bas = { x: e.clientX, y: e.clientY, px: p.x, py: p.y };
      if (p.buyuk) {
        // Büyütülmüş pencereyi sürükleyince eski boyutuna dönerek imleçle birlikte gelir
        const oran = (e.clientX - this.alan().x) / this.alan().w;
        p.buyuk = false; p.x = e.clientX - p.w * oran; p.y = e.clientY - 18; bas.px = p.x; bas.py = p.y; this.uygula(p);
      }
      baslik.setPointerCapture(e.pointerId); p.el.classList.add('surukleniyor');
      const hareket = (ev) => { const a = this.alan(); p.x = Math.max(a.x - p.w + 120, Math.min(a.x + a.w - 120, bas.px + ev.clientX - bas.x)); p.y = Math.max(a.y, Math.min(a.y + a.h - 40, bas.py + ev.clientY - bas.y)); this.uygula(p); };
      const bitir = () => { baslik.removeEventListener('pointermove', hareket); baslik.removeEventListener('pointerup', bitir); baslik.removeEventListener('pointercancel', bitir); p.el.classList.remove('surukleniyor'); this.yerlesimYaz(); };
      baslik.addEventListener('pointermove', hareket); baslik.addEventListener('pointerup', bitir); baslik.addEventListener('pointercancel', bitir);
    });
  }
  boyutlandir(p) {
    for (const k of p.el.querySelectorAll('.pn-kenar')) k.addEventListener('pointerdown', (e) => {
      if (e.button !== 0 || p.buyuk || this.mobil()) return;
      e.preventDefault(); e.stopPropagation(); k.setPointerCapture(e.pointerId);
      const yon = k.dataset.kenar, bas = { x: e.clientX, y: e.clientY, px: p.x, py: p.y, w: p.w, h: p.h }, a = this.alan();
      const hareket = (ev) => {
        const dx = ev.clientX - bas.x, dy = ev.clientY - bas.y;
        if (yon.includes('e')) p.w = Math.max(this.minW, Math.min(a.x + a.w - bas.px, bas.w + dx));
        if (yon.includes('s')) p.h = Math.max(this.minH, Math.min(a.y + a.h - bas.py, bas.h + dy));
        if (yon.includes('w')) { const w = Math.max(this.minW, Math.min(bas.w - dx, bas.px + bas.w - a.x)); p.x = bas.px + bas.w - w; p.w = w; }
        if (yon.includes('n')) { const h = Math.max(this.minH, Math.min(bas.h - dy, bas.py + bas.h - a.y)); p.y = bas.py + bas.h - h; p.h = h; }
        this.uygula(p); p.ornek?.boyut?.();
      };
      const bitir = () => { k.removeEventListener('pointermove', hareket); k.removeEventListener('pointerup', bitir); this.yerlesimYaz(); dispatchEvent(new Event('ms:boyut')); };
      k.addEventListener('pointermove', hareket); k.addEventListener('pointerup', bitir);
    });
  }
  odakla(p) {
    p.el.style.zIndex = ++zSayac;
    for (const q of this.pencereler.values()) { q.el.classList.toggle('odak', q === p); q.dugme?.classList.toggle('odak', q === p); }
    this.sonOdak = p;
  }
  goster(p) { p.kucuk = false; this.uygula(p); this.odakla(p); }
  kucult(p) { p.kucuk = true; p.el.classList.remove('odak'); this.uygula(p); p.dugme?.classList.remove('odak'); this.yerlesimYaz(); }
  buyutDegistir(p = this.odaktaki()) { if (!p) return; p.buyuk = !p.buyuk; this.uygula(p); this.yerlesimYaz(); setTimeout(() => { p.ornek?.boyut?.(); dispatchEvent(new Event('ms:boyut')); }, 30); }
  async tamEkranDegistir(p) {
    if (document.fullscreenElement === p.el) await tamEkranCik(); else await tamEkranGir('uygulama', p.el);
  }
  kapat(id) {
    const p = this.pencereler.get(id); if (!p) return;
    if (document.fullscreenElement === p.el) document.exitFullscreen().catch(() => {});
    this.yerlesimYaz();
    try { p.ornek?.kapat?.(); } catch {}
    p.el.remove(); p.dugme?.remove(); this.pencereler.delete(id);
    if (this.sonOdak === p) this.sonOdak = null;
    dispatchEvent(new CustomEvent('ao:pencere', { detail: { id, islem: 'kapat' } }));
  }
  tumunuKapat() { for (const id of [...this.pencereler.keys()]) this.kapat(id); }
  odaktaki() { const l = [...this.pencereler.values()].filter((p) => !p.kucuk && !p.el.closest('[hidden]')); return l.sort((a, b) => Number(b.el.style.zIndex) - Number(a.el.style.zIndex))[0] ?? null; }
  acik(id) { return this.pencereler.has(id); }
  liste() { return [...this.pencereler.keys()]; }
  durum(id) { const p = this.pencereler.get(id); return p ? { x: p.x, y: p.y, w: p.w, h: p.h, buyuk: p.buyuk, kucuk: p.kucuk, odak: p.el.classList.contains('odak'), z: Number(p.el.style.zIndex) } : null; }
}
// Tüm yöneticiler arasında en üstteki görünür pencere
export function enUstPencere() {
  let en = null;
  for (const y of yoneticiler) { if (y.katman.closest('[hidden]')) continue; const p = y.odaktaki(); if (p && (!en || Number(p.el.style.zIndex) > Number(en.p.el.style.zIndex))) en = { y, p }; }
  return en;
}
