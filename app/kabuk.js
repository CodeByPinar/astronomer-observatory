// Genel yönetim paneli kabuğu: üst menü, sol gezinme, bölüm pencereleri, bildirim çekmecesi,
// kullanıcı ayarları, hızlı arama (Ctrl+K) ve klavye kısayolları.
import { t, dil, dilAyarla, DILLER, dilDinle, uygula, sayiB, kisaZamanB, saatB, tarihB, siralaB } from './i18n.js';
import { PencereYoneticisi, enUstPencere } from './pencere.js';
import { TERCIH, tercihYaz, tercihDinle } from './tercihler.js';
import { GECMIS, okunmamis, tumunuOkundu, gecmisiTemizle, bildirimBasligi, bildirimMetni, bildirimZamani, BILDIRIM_TURLERI, bildirimGonder } from './bildirim.js';
import { tamEkranDegistir, tamEkranGir, tamEkranCik, tamEkranda, TAM, tamEkranDestekleniyor } from './tamekran.js';
import { esc, api, OFIS, DEFTER, defterYukle, TELESKOP, teleskopParket, sistem, KONUM, hedefListesi, hedefBul, teleskopYonelt, dinle } from './ortak.js';
import { KITAPLAR, adsBaglantisi } from './katalog.js';
import * as G from './gokbilim.js';
import { yerelAlan } from './i18n.js';
import { ajanlarBolumu, ajanProfil } from './ajanlar.js';
import { sesAyar, sesAyarYaz, sesAyarSifirla, DEPARTMAN_SESLERI } from './ses.js';

const SVG = (yol, b = 18) => `<svg viewBox="0 0 24 24" width="${b}" height="${b}" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${yol}</svg>`;
export const IKONLAR = {
  genel: '<rect x="3" y="3" width="7" height="9" rx="1.5"/><rect x="14" y="3" width="7" height="5" rx="1.5"/><rect x="14" y="12" width="7" height="9" rx="1.5"/><rect x="3" y="16" width="7" height="5" rx="1.5"/>',
  ajanlar: '<circle cx="9" cy="8" r="3.2"/><path d="M3 20c0-3.3 2.7-5.5 6-5.5s6 2.2 6 5.5"/><circle cx="17" cy="9" r="2.4"/><path d="M15.5 14.6c3 .2 5.5 2 5.5 5.4"/>',
  arastirma: '<circle cx="11" cy="11" r="6.5"/><path d="M20.5 20.5 16 16"/>',
  gozlemevi: '<path d="M3 20h18M5 20v-6a7 7 0 0 1 14 0v6"/><path d="M12 7l3-4"/>',
  gorev: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1.5"/>',
  veri: '<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>',
  kutuphane: '<path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v15H6.5A2.5 2.5 0 0 0 4 20.5z"/><path d="M4 20.5A2.5 2.5 0 0 0 6.5 23H20v-5"/>',
  raporlar: '<path d="M7 3h7l5 5v13H7z"/><path d="M14 3v5h5M10 13h6M10 17h6"/>',
  sistem: '<rect x="3" y="4" width="18" height="12" rx="2"/><path d="M8 20h8M12 16v4M7 11l2.5-3 3 4 2-2L17 12"/>',
  ayarlar: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>',
  zil: '<path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10.3 21a1.9 1.9 0 0 0 3.4 0"/>',
  ara: '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>',
  tamEkran: '<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>',
  tamEkranCik: '<path d="M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5"/>',
  kullanici: '<circle cx="12" cy="8" r="4"/><path d="M4 21c0-4.4 3.6-7 8-7s8 2.6 8 7"/>',
  daralt: '<path d="M15 6l-6 6 6 6"/>',
  yuru: '<circle cx="13" cy="4" r="2"/><path d="M10 21l2-6 3 3v5M8 11l3-3 4 1 2 3M12 8l-1 5"/>',
  bilgisayar: '<rect x="3" y="4" width="18" height="12" rx="2"/><path d="M8 20h8M12 16v4"/>',
  teleskop: '<path d="M4 15 15 6l3 3.5L7 18.5z"/><path d="M10 17.5 8 21M12 15.8 15 21"/><circle cx="19" cy="4.5" r="1.2"/>',
};
const BOLUM_SIRASI = ['genel', 'ajanlar', 'arastirma', 'gozlemevi', 'gorev', 'veri', 'kutuphane', 'raporlar', 'sistem', 'ayarlar'];
const BOYUT = { genel: [880, 600], ajanlar: [1040, 700], arastirma: [700, 580], gozlemevi: [760, 600], gorev: [880, 620], veri: [640, 520], kutuphane: [760, 600], raporlar: [700, 600], sistem: [760, 560], ayarlar: [640, 640] };

const $ = (s, k = document) => k.querySelector(s);
const durumRenk = { calisiyor: '#1f9d5a', bosta: '#2f6fd6', hata: '#d23f3f', cevrimdisi: '#8a92a0', bilinmiyor: '#b7791f' };
const durumAdi = (mod, kayit) => (mod === 'cevrimdisi' && kayit ? t('durum.mesaiDisi') : t(`durum.${mod}`));
const ajanAlan = (a, alan) => (dil() === 'en' ? a?.en?.[alan] : null) ?? a?.[alan] ?? '';
const ajanUnvan = (a) => (a.id ? ajanAlan(a, 'unvan') : t('ajan.kadroDisi'));
const satir = (a, b) => `<div class="kv"><span>${a}</span><b>${b}</b></div>`;
const bos = (m) => `<p class="bos">${esc(m)}</p>`;
let yonetici = null;

// --- Üst menü ve sol gezinme ---
function kabukHTML() {
  return `
  <div class="ust-sol">
    <button type="button" class="ust-menu" id="u-menu" data-i18n-aria="kabuk.menu">${SVG('<path d="M4 7h16M4 12h16M4 17h16"/>')}</button>
    <div class="logo"><svg viewBox="0 0 64 64" aria-hidden="true"><rect width="64" height="64" rx="14" fill="#1f3a5f"/><path d="M14 44a18 18 0 0 1 36 0" fill="none" stroke="#fff" stroke-width="4"/><path d="M32 44 L44 24" stroke="#fff" stroke-width="4" stroke-linecap="round"/><circle cx="32" cy="44" r="4" fill="#fff"/></svg>
      <div><b>Astronomer Observatory</b><span data-i18n="kabuk.altBaslik"></span></div></div>
  </div>
  <div class="ust-durum" id="u-durum"><i class="nokta"></i><div><span data-i18n="kabuk.genelDurum"></span><b id="u-durum-metin">–</b></div></div>
  <div class="metrikler" data-i18n-aria="kabuk.gostergeler">
    <div class="metrik"><span data-i18n="kabuk.ajanSayisi"></span><b id="m-toplam">–</b></div>
    <div class="metrik yesil"><span data-i18n="durum.calisiyor"></span><b id="m-calisan">–</b></div>
    <div class="metrik"><span data-i18n="kabuk.aktifGorev"></span><b id="m-arastirma">–</b></div>
  </div>
  <div class="ust-sag">
    <div class="cip baglaniyor" id="c-baglanti" data-i18n-title="kabuk.baglantiIpucu"><i class="nokta"></i><span id="c-baglanti-metin"></span></div>
    <div class="cip" id="c-mesai"><span class="etk" data-i18n="kabuk.mesai"></span><b id="c-mesai-metin">–</b><button id="mesai-dugme" type="button" disabled></button></div>
    <button type="button" class="ikon-dugme" id="gece-dugme" aria-pressed="false" data-i18n-title="kabuk.gunGece"><span class="ikon-gunes">${SVG('<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>')}</span><span class="ikon-ay" style="display:none">${SVG('<path d="M20 14.5A8 8 0 0 1 9.5 4 8 8 0 1 0 20 14.5z"/>')}</span><span class="gizli-metin"></span></button>
    <button type="button" class="ikon-dugme ara-dugme" id="u-ara" data-i18n-title="kabuk.hizliAramaIpucu">${SVG(IKONLAR.ara)}<kbd>Ctrl K</kbd></button>
    <button type="button" class="ikon-dugme" id="u-zil" data-i18n-aria="kabuk.bildirimler" data-i18n-title="kabuk.bildirimler">${SVG(IKONLAR.zil)}<em id="u-zil-sayi" hidden>0</em></button>
    <div class="dil-sec" role="group" data-i18n-aria="ayarlar.dil">${Object.entries(DILLER).map(([k, d]) => `<button type="button" data-dil="${k}" title="${d.ad}">${d.kisa}</button>`).join('<span>|</span>')}</div>
    <button type="button" class="ikon-dugme" id="u-tam" aria-pressed="false" data-i18n-title="kabuk.tamEkran">${SVG(IKONLAR.tamEkran)}</button>
    <span class="tam-rozet" id="u-tam-rozet" hidden data-i18n="kabuk.tamEkranda"></span>
    <button type="button" class="ikon-dugme" id="u-ayar" data-i18n-title="kabuk.kullaniciAyarlari" data-i18n-aria="kabuk.kullaniciAyarlari">${SVG(IKONLAR.kullanici)}</button>
  </div>`;
}
function navHTML() {
  return `<div class="nav-liste">${BOLUM_SIRASI.map((id) => `<button type="button" data-bolum="${id}">${SVG(IKONLAR[id])}<span data-i18n="bolum.${id}"></span></button>`).join('')}</div>
    <button type="button" class="nav-daralt" id="nav-daralt" data-i18n-title="kabuk.menuDaralt">${SVG(IKONLAR.daralt)}<span data-i18n="kabuk.menuDaralt"></span></button>`;
}

export function kabukKur() {
  const ust = $('#ust'); ust.className = 'kart ust-menu-cubugu'; ust.innerHTML = kabukHTML();
  const nav = document.createElement('nav'); nav.id = 'solnav'; nav.className = 'kart'; nav.setAttribute('data-i18n-aria', 'kabuk.anaGezinme'); nav.innerHTML = navHTML();
  ust.after(nav);
  const katman = document.createElement('div'); katman.id = 'pencere-katmani'; document.body.appendChild(katman);
  const dock = document.createElement('div'); dock.id = 'pencere-dock'; dock.className = 'kart'; dock.hidden = true; document.body.appendChild(dock);
  const cek = document.createElement('aside'); cek.id = 'bildirim-cekmece'; cek.className = 'yan'; cek.setAttribute('aria-hidden', 'true');
  cek.innerHTML = `<div class="yan-bas"><h2 data-i18n="kabuk.bildirimler"></h2><button class="kapat" type="button" data-i18n-aria="pencere.kapat">×</button></div><div class="bc-arac"><button type="button" id="bc-oku" data-i18n="bildirim.tumunuOku"></button><button type="button" id="bc-temizle" data-i18n="bildirim.temizle"></button></div><div class="yan-icerik" id="bc-liste"></div>`;
  document.body.appendChild(cek);
  const arama = document.createElement('div'); arama.id = 'hizli-arama'; arama.hidden = true;
  arama.innerHTML = `<div class="ha-kutu" role="dialog" data-i18n-aria="kabuk.hizliArama"><div class="ha-girdi">${SVG(IKONLAR.ara)}<input type="search" id="ha-q" autocomplete="off" data-i18n-placeholder="arama.yerTutucu"><kbd>Esc</kbd></div><div class="ha-liste" id="ha-liste" role="listbox"></div><div class="ha-alt" data-i18n="arama.ipucu"></div></div>`;
  document.body.appendChild(arama);
  const tamCik = document.createElement('button'); tamCik.type = 'button'; tamCik.id = 'sahne-tam-cik'; tamCik.innerHTML = `${SVG(IKONLAR.tamEkranCik, 16)}<span data-i18n="kabuk.tamEkrandanCik"></span>`; document.body.appendChild(tamCik);
  tamCik.onclick = () => tamEkranCik();

  yonetici = new PencereYoneticisi({
    katman, gorevCubugu: dock, depo: 'ao.yerlesim.panel', mobilKip: 'alt',
    bosluk: () => ({ ust: ($('#ust')?.getBoundingClientRect().bottom ?? 70) + 8, sol: innerWidth < 760 ? 0 : ($('#solnav')?.getBoundingClientRect().right ?? 0) + 8, alt: (dock.hidden ? 12 : 58), sag: document.body.classList.contains('panel-acik') || document.body.classList.contains('bildirim-acik') ? Math.min(400, innerWidth * 0.35) : 8 }),
  });
  addEventListener('ao:pencere', () => { dock.hidden = !yonetici.liste().length; navIsaretle(); });

  // Olaylar
  nav.addEventListener('click', (e) => { const b = e.target.closest('[data-bolum]'); if (b) { bolumAc(b.dataset.bolum); if (innerWidth < 760) document.body.classList.remove('nav-acik'); } });
  $('#nav-daralt').onclick = () => tercihYaz('solMenuDar', !TERCIH.solMenuDar);
  $('#u-menu').onclick = () => document.body.classList.toggle('nav-acik');
  $('#u-ara').onclick = aramaAc;
  $('#u-zil').onclick = () => bildirimCekmecesi(!document.body.classList.contains('bildirim-acik'));
  cek.querySelector('.kapat').onclick = () => bildirimCekmecesi(false);
  $('#bc-oku').onclick = () => { tumunuOkundu(); bildirimListesi(); };
  $('#bc-temizle').onclick = () => { gecmisiTemizle(); bildirimListesi(); };
  for (const b of ust.querySelectorAll('[data-dil]')) b.onclick = () => dilAyarla(b.dataset.dil);
  $('#u-tam').onclick = () => tamEkranDegistir('panel');
  $('#u-ayar').onclick = () => bolumAc('ayarlar');
  $('#mesai-dugme').onclick = () => OFIS.mesaiDegistir?.();
  arama.addEventListener('click', (e) => { if (e.target === arama) aramaKapat(); });
  $('#ha-q').addEventListener('input', aramaListele);
  $('#ha-q').addEventListener('keydown', aramaKlavye);

  addEventListener('ao:bildirim', () => { zilGuncelle(); if (document.body.classList.contains('bildirim-acik')) bildirimListesi(); });
  addEventListener('ao:tamekran', tamEkranGoster);
  dilDinle(() => { dilDugmeleri(); kabukGuncelle(true); if (document.body.classList.contains('bildirim-acik')) bildirimListesi(); for (const id of yonetici.liste()) yonetici.pencereler.get(id).ornek?.guncelle?.(); });
  tercihDinle(({ anahtar }) => { if (anahtar === 'solMenuDar') navDurumu(); });
  kisayollariKur();
  uygula(document); dilDugmeleri(); navDurumu(); zilGuncelle(); tamEkranGoster();
  return yonetici;
}
function navDurumu() { document.body.classList.toggle('nav-dar', !!TERCIH.solMenuDar); for (const p of yonetici?.pencereler.values() ?? []) yonetici.sigdir(p); }
function dilDugmeleri() { for (const b of document.querySelectorAll('#ust [data-dil]')) { b.classList.toggle('aktif', b.dataset.dil === dil()); b.setAttribute('aria-pressed', String(b.dataset.dil === dil())); } }
function navIsaretle() { const acik = yonetici.liste(); for (const b of document.querySelectorAll('#solnav [data-bolum]')) { b.classList.toggle('acik', acik.includes(`bolum-${b.dataset.bolum}`)); b.classList.toggle('aktif', yonetici.sonOdak?.id === `bolum-${b.dataset.bolum}`); } }
function zilGuncelle() { const n = okunmamis(), e = $('#u-zil-sayi'); if (!e) return; e.hidden = !n; e.textContent = n > 99 ? '99+' : n; }
function tamEkranGoster() {
  const aktif = tamEkranda(), d = $('#u-tam');
  if (!d) return;
  d.innerHTML = SVG(aktif ? IKONLAR.tamEkranCik : IKONLAR.tamEkran); d.setAttribute('aria-pressed', String(aktif)); d.title = t(aktif ? 'kabuk.tamEkrandanCik' : 'kabuk.tamEkran');
  $('#u-tam-rozet').hidden = !aktif; d.hidden = !tamEkranDestekleniyor();
}

// --- Üst menü göstergeleri (index.html'den çağrılır) ---
let sonGuncelleme = 0, bekleyen = null;
export function kabukGuncelle(zorla = false) {
  if (!yonetici) return;
  const d = OFIS.durum?.() ?? {}, tum = d.ajanlar ?? [], yok = d.baglanti === 'kopuk' || !d.anlik;
  const say = (m) => tum.filter((a) => a.mod === m).length;
  $('#m-toplam').textContent = d.anlik ? tum.length : '–';
  $('#m-calisan').textContent = yok ? '–' : say('calisiyor');
  $('#m-arastirma').textContent = yok ? '–' : tum.filter((a) => a.mod === 'calisiyor' && a.kayit?.gorev).length;
  const mesai = !!d.anlik?.mesai?.aktif;
  $('#c-mesai-metin').textContent = d.anlik ? t(mesai ? 'kabuk.acik' : 'kabuk.kapali') : '–';
  const md = $('#mesai-dugme'); md.textContent = t(mesai ? 'kabuk.bitir' : 'kabuk.baslat'); md.disabled = d.baglanti !== 'bagli';
  $('#c-baglanti').className = `cip ${d.baglanti}`;
  $('#c-baglanti-metin').textContent = t(`baglanti.${d.baglanti ?? 'baglaniyor'}`);
  const genel = yok ? 'bilinmiyor' : say('hata') ? 'hata' : say('calisiyor') ? 'calisiyor' : mesai ? 'bosta' : 'cevrimdisi';
  $('#u-durum').style.setProperty('--renk', durumRenk[genel]);
  $('#u-durum-metin').textContent = yok ? t('baglanti.kopuk') : say('hata') ? t('kabuk.durumHata', { n: say('hata') }) : mesai ? t('kabuk.durumMesai', { n: say('calisiyor') }) : t('kabuk.durumKapali');
  // Açık bölüm pencerelerini en fazla saniyede iki kez yenile
  const simdi = performance.now();
  if (!zorla && simdi - sonGuncelleme < 500) { clearTimeout(bekleyen); bekleyen = setTimeout(() => kabukGuncelle(true), 520); return; }
  sonGuncelleme = simdi;
  for (const id of yonetici.liste()) { const p = yonetici.pencereler.get(id); if (id.startsWith('bolum-')) p.ornek?.guncelle?.(); }
}

// --- Bölüm pencereleri ---
export function bolumAc(id) {
  if (document.body.classList.contains('fp')) OFIS.fpBitir?.();
  return yonetici.ac({ id: `bolum-${id}`, baslik: `bolum.${id}`, ikon: IKONLAR[id], boyut: BOYUT[id] ?? [700, 560], icerik: (g) => BOLUMLER[id](g) });
}
export const panelYoneticisi = () => yonetici;
// Ajan profilini yönetim ekranında açar (3B sahnedeki sağ panelden ve aramadan çağrılır).
OFIS.ajanProfil = (id) => { bolumAc('ajanlar'); ajanProfil(id); };

function ajanSatiri(a) {
  return `<button type="button" class="satir"${a.id ? ` data-ajan="${esc(a.id)}"` : ' disabled'} style="--renk:${durumRenk[a.mod]}"><i class="nokta"></i><div class="metin"><div class="ad">${esc(a.ad)}</div><div class="alt">${esc(ajanUnvan(a))}${a.oda ? ` · ${esc(OFIS.odaAdi?.(a.oda) ?? '')}` : ''}</div>${a.mod === 'calisiyor' && a.kayit?.gorev ? `<div class="gorev">${esc(a.kayit.gorev)}</div>` : ''}</div><span class="rozet" style="--renk:${durumRenk[a.mod]}">${esc(durumAdi(a.mod, a.kayit))}</span></button>`;
}
const ajanTiklama = (g) => g.addEventListener('click', (e) => { const s = e.target.closest('[data-ajan]'); if (s) OFIS.ajanSec?.(s.dataset.ajan); });
function bitenIsler(ajanlar, n = 12) {
  return ajanlar.flatMap((a) => (a.kayit?.tamamlananlar ?? []).map((x) => ({ ...x, ad: a.ad }))).sort((x, y) => String(y.bitis).localeCompare(String(x.bitis))).slice(0, n);
}
const isListe = (l) => `<ul class="liste">${l.length ? l.map((x) => `<li><time>${kisaZamanB(x.bitis)}</time><span><b>${esc(x.ad)}</b> · ${esc(x.gorev || t('ortak.adsizGorev'))}</span></li>`).join('') : `<li class="bos">${t('ortak.tamamlananYok')}</li>`}</ul>`;
const kart = (baslik, icerik, sinif = '') => `<section class="pk ${sinif}"><h3>${baslik}</h3>${icerik}</section>`;
function bolumSablonu(g, ciz, { aralik = 0, ilk } = {}) {
  g.classList.add('bolum-govde');
  const yenile = () => { const k = g.scrollTop; ciz(g); g.scrollTop = k; };
  ilk?.(); yenile();
  const z = aralik ? setInterval(yenile, aralik) : null;
  return { guncelle: yenile, kapat: () => clearInterval(z) };
}

const BOLUMLER = {
  genel: (g) => bolumSablonu(g, (g) => {
    const d = OFIS.durum?.() ?? {}, tum = d.ajanlar ?? [], s = sistem(), k = G.karanlik(s.gunes.altGorunur);
    const say = (m) => tum.filter((a) => a.mod === m).length;
    const aktifGorev = DEFTER.gorevler.filter((x) => x.durum === 'aktif').length;
    g.innerHTML = `<div class="ozet-kartlar">
      ${[['calisiyor', say('calisiyor')], ['bosta', say('bosta')], ['hata', say('hata')], ['cevrimdisi', say('cevrimdisi') + say('bilinmiyor')]].map(([m, n]) => `<div class="ozet" style="--renk:${durumRenk[m]}"><span><i class="nokta"></i>${t(`durum.${m}`)}</span><b>${d.anlik ? n : '–'}</b></div>`).join('')}
      <div class="ozet"><span>${t('genel.arastirmaGorevi')}</span><b>${aktifGorev}</b><small>${t('genel.defterden')}</small></div>
      <div class="ozet"><span>${t('genel.gozlemKaydi')}</span><b>${DEFTER.gozlemler.length}</b></div></div>
      <div class="pk-izgara">
      ${kart(t('genel.devamEden'), tum.filter((a) => a.mod === 'calisiyor').map(ajanSatiri).join('') || bos(t('genel.devamEdenYok')))}
      ${kart(t('genel.gokyuzu'), `${satir(t('genel.gokDurumu'), t(`karanlik.${k.seviye}`))}${satir(t('genel.gunes'), `${sayiB(s.gunes.altGorunur, 1)}°`)}${satir(t('genel.ay'), `${sayiB(s.ay.aydinlik * 100, 0)}% · ${s.ay.altGorunur > 0 ? `${sayiB(s.ay.altGorunur, 0)}°` : t('genel.ufukAltinda')}`)}${satir(t('genel.teleskop'), `${sayiB(TELESKOP.az, 1)}° / ${sayiB(TELESKOP.alt, 1)}°`)}<small>${esc(KONUM.ad)}</small>`)}
      ${kart(t('genel.sonBildirimler'), `<ul class="liste">${GECMIS.slice(-5).reverse().map((b) => `<li><time>${bildirimZamani(b)}</time><span>${esc(bildirimBasligi(b))}</span></li>`).join('') || `<li class="bos">${t('bildirim.yok')}</li>`}</ul>`)}
      ${kart(t('genel.hizliErisim'), `<div class="hizli">${[['fp', IKONLAR.yuru, 'genel.fpGezinti'], ['gozlem', IKONLAR.teleskop, 'genel.gozlemModu'], ['bilgisayar', IKONLAR.bilgisayar, 'genel.bilgisayar'], ['sahne', IKONLAR.tamEkran, 'genel.sahneTamEkran']].map(([e, i, a]) => `<button type="button" data-eylem="${e}">${SVG(i)}<span>${t(a)}</span></button>`).join('')}</div>`)}
      </div>`;
  }, { aralik: 15000, ilk: () => { g.addEventListener('click', hizliEylem); ajanTiklama(g); defterYukle().then(() => { if (g.isConnected) BOLUMLER_GUNCELLE(g); }); } }),
  ajanlar: (g) => ajanlarBolumu(g),
  arastirma: (g) => bolumSablonu(g, (g) => {
    const tum = OFIS.durum?.().ajanlar ?? [], aktif = DEFTER.gorevler.filter((x) => x.durum === 'aktif');
    g.innerHTML = `${kart(t('arastirma.ajanCalismalari'), tum.filter((a) => a.mod === 'calisiyor').map(ajanSatiri).join('') || bos(t('arastirma.devamYok')))}
      ${kart(t('arastirma.gorevler'), aktif.map((x) => { const n = x.adimlar.filter((a) => a.tamam).length; return `<div class="gorev-satir"><b>${esc(x.baslik)}</b><div class="ilerleme"><i style="width:${(n / x.adimlar.length) * 100}%"></i></div><span>${t('arastirma.adim', { n, toplam: x.adimlar.length })}</span></div>`; }).join('') || bos(t('arastirma.gorevYok')))}
      ${kart(t('arastirma.tamamlanan'), isListe(bitenIsler(tum)))}
      <div class="dugmeler"><button type="button" class="birincil" data-uyg="notlar">${t('arastirma.defteriAc')}</button><button type="button" data-uyg="arastirma">${t('uygulama.arastirma')}</button></div>`;
  }, { ilk: () => { ajanTiklama(g); g.addEventListener('click', uygulamaDugmesi); defterYukle().then(() => g.isConnected && BOLUMLER_GUNCELLE(g)); } }),
  gozlemevi: (g) => bolumSablonu(g, (g) => {
    const tum = OFIS.durum?.().ajanlar ?? [], s = sistem(), k = G.karanlik(s.gunes.altGorunur), h = TELESKOP.takip ? hedefBul(TELESKOP.takip) : null;
    const gorunur = ['ay', 'merkur', 'venus', 'mars', 'jupiter', 'saturn', 'uranus', 'neptun'].map((id) => s[id]).filter((b) => b.altGorunur > 0);
    g.innerHTML = `<div class="pk-izgara">${kart(t('gozlemevi.teleskop'), `${satir(t('gozlemevi.azimut'), `${sayiB(TELESKOP.az, 2)}° ${t(`yon.${G.yonAdi(TELESKOP.az)}`)}`)}${satir(t('gozlemevi.yukseklik'), `${sayiB(TELESKOP.alt, 2)}°`)}${satir(t('gozlemevi.durum'), t(TELESKOP.hareket ? 'gozlemevi.donuyor' : TELESKOP.takip ? 'gozlemevi.takipte' : TELESKOP.park ? 'gozlemevi.park' : 'gozlemevi.sabit'))}${satir(t('gozlemevi.hedef'), h ? esc(h.ad) : '—')}
      <div class="dugmeler"><button type="button" class="birincil" data-eylem="gozlem">${t('genel.gozlemModu')}</button><button type="button" data-eylem="park">${t('gozlemevi.parket')}</button><button type="button" data-uyg="kontrol">${t('uygulama.kontrol')}</button></div>`)}
      ${kart(t('genel.gokyuzu'), `${satir(t('genel.gokDurumu'), t(`karanlik.${k.seviye}`))}${satir(t('genel.gunes'), `${sayiB(s.gunes.altGorunur, 1)}°`)}${satir(t('genel.ay'), `${sayiB(s.ay.aydinlik * 100, 0)}%`)}<h4>${t('gozlemevi.gorunurGezegenler')}</h4><div class="cipler-kucuk">${gorunur.map((b) => `<span>${esc(b.ad)} ${sayiB(b.altGorunur, 0)}°</span>`).join('') || `<span>${t('gozlemevi.yok')}</span>`}</div>`)}</div>
      ${kart(t('gozlemevi.sonGozlemler'), `<div class="gozlem-mini">${[...DEFTER.gozlemler].reverse().slice(0, 6).map((o) => `<figure>${o.gorsel ? `<img src="${o.gorsel}" alt="">` : ''}<figcaption><b>${esc(o.hedef)}</b>${kisaZamanB(o.gozlemZamani ?? o.zaman)}</figcaption></figure>`).join('') || bos(t('gozlemevi.kayitYok'))}</div>`)}
      ${kart(t('gozlemevi.ekip'), tum.filter((a) => OFIS.odaKanat?.(a.oda) === 'gozlem').map(ajanSatiri).join('') || bos(t('ortak.veriBekleniyor')))}`;
  }, { aralik: 2000, ilk: () => { ajanTiklama(g); g.addEventListener('click', hizliEylem); g.addEventListener('click', uygulamaDugmesi); defterYukle(); } }),
  gorev: (g) => bolumSablonu(g, (g) => {
    const d = OFIS.durum?.() ?? {}, tum = (d.ajanlar ?? []).filter((a) => a.id), mesai = !!d.anlik?.mesai?.aktif, bagli = d.baglanti === 'bagli';
    const taslak = Object.fromEntries([...g.querySelectorAll('[data-gorev-girdi]')].map((i) => [i.dataset.gorevGirdi, i.value]));
    g.innerHTML = `<div class="pk-izgara">${kart(t('gorev.mesai'), `<p>${t(mesai ? 'gorev.mesaiAcik' : 'gorev.mesaiKapali')}</p><div class="dugmeler"><button type="button" class="birincil" data-eylem="mesai" ${bagli ? '' : 'disabled'}>${t(mesai ? 'gorev.mesaiBitir' : 'gorev.mesaiBaslat')}</button></div><small>${t('gorev.mesaiNot')}</small>`)}
      ${kart(t('gorev.gelenKutusu'), `<div id="gk-mesaj">${GELEN.html ?? `<p class="bos">${t('ortak.yukleniyor')}</p>`}</div>`)}</div>
      ${kart(t('gorev.ajanlar'), `<table class="tablo"><thead><tr><th>${t('gorev.ajan')}</th><th>${t('gorev.durum')}</th><th>${t('gorev.gorevMetni')}</th><th></th></tr></thead><tbody>${tum.map((a) => `<tr><td><b>${esc(a.ad)}</b><small>${esc(ajanUnvan(a))}</small></td><td><span class="rozet" style="--renk:${durumRenk[a.mod]}">${esc(durumAdi(a.mod, a.kayit))}</span></td><td>${a.mod === 'calisiyor' ? esc(a.kayit?.gorev || t('ortak.gorevGirilmemis')) : `<input data-gorev-girdi="${a.id}" maxlength="500" placeholder="${t('gorev.gorevYerTutucu')}" value="${esc(taslak[a.id] ?? '')}">`}</td><td>${a.mod === 'calisiyor' ? `<button type="button" data-durdur="${a.id}" ${bagli ? '' : 'disabled'}>${t('gorev.durdur')}</button>` : `<button type="button" class="birincil" data-baslat="${a.id}" ${bagli && mesai ? '' : 'disabled'}>${t('gorev.baslat')}</button>`}</td></tr>`).join('')}</tbody></table>${!mesai ? `<small>${t('gorev.onceMesai')}</small>` : ''}`)}`;
  }, { aralik: 0, ilk: () => {
    g.addEventListener('click', async (e) => {
      const b = e.target.closest('button'); if (!b) return;
      if (b.dataset.eylem === 'mesai') OFIS.mesaiDegistir?.();
      else if (b.dataset.baslat) OFIS.ajanIslem?.(b.dataset.baslat, 'baslat', g.querySelector(`[data-gorev-girdi="${b.dataset.baslat}"]`)?.value.trim() ?? '');
      else if (b.dataset.durdur) OFIS.ajanIslem?.(b.dataset.durdur, 'durdur');
    });
    gelenKutusu(g); GELEN.zam = setInterval(() => g.isConnected ? gelenKutusu(g) : clearInterval(GELEN.zam), 10000);
  } }),
  veri: (g) => bolumSablonu(g, (g) => {
    const tum = OFIS.durum?.().ajanlar ?? [], ekip = tum.filter((a) => ['veri', 'superbilgisayar'].includes(a.oda));
    g.innerHTML = `${kart(t('veri.ekip'), ekip.map(ajanSatiri).join('') || bos(t('ortak.veriBekleniyor')))}${kart(t('veri.tamamlanan'), isListe(bitenIsler(ekip)))}
      ${kart(t('veri.araclar'), `<p>${t('veri.aciklama')}</p><div class="dugmeler"><button type="button" class="birincil" data-uyg="analiz">${t('uygulama.analiz')}</button><button type="button" data-uyg="katalog">${t('uygulama.katalog')}</button><button type="button" data-uyg="uzay">${t('uygulama.uzay')}</button></div>`)}`;
  }, { ilk: () => { ajanTiklama(g); g.addEventListener('click', uygulamaDugmesi); } }),
  kutuphane: (g) => bolumSablonu(g, (g) => {
    const secili = g.dataset.kitap, k = KITAPLAR.find((x) => x.id === secili);
    g.innerHTML = `<div class="kutuphane">${k ? `<button type="button" class="geri" data-kitap="">← ${t('kutuphane.liste')}</button><h2 class="p-baslik">${esc(k.baslik)}</h2><small>${esc(k.yazar)} · ${k.yil} · ${esc(k.kaynak)}</small><p>${esc(yerelAlan(k, 'ozet'))}</p>${k.bibcode ? `<a href="${adsBaglantisi(k.bibcode)}" target="_blank" rel="noopener">NASA ADS ↗</a>` : ''}`
      : `${kart(t('kutuphane.eserler'), KITAPLAR.map((x) => `<button type="button" class="kitap-sirt" data-kitap="${x.id}"><b>${esc(x.baslik)}</b><span>${esc(x.yazar)} · ${x.yil}</span></button>`).join(''))}
      ${kart(t('kutuphane.kaynaklar'), KAYNAK_LISTESI.map(([ad, a, url]) => `<div class="kaynak"><b>${esc(ad)}</b><small>${t(`kutuphane.kaynak.${a}`)}</small>${url ? `<a href="${url}" target="_blank" rel="noopener noreferrer">${esc(url.replace('https://', ''))}</a>` : ''}</div>`).join('') + `<p class="pk-not">${t('kutuphane.astrocats')}</p>`)}`}</div>`;
  }, { ilk: () => g.addEventListener('click', (e) => { const b = e.target.closest('[data-kitap]'); if (b) { g.dataset.kitap = b.dataset.kitap; BOLUMLER_GUNCELLE(g); g.scrollTop = 0; } }) }),
  raporlar: (g) => bolumSablonu(g, (g) => {
    const tum = OFIS.durum?.().ajanlar ?? [], bitti = DEFTER.gorevler.filter((x) => x.durum === 'tamamlandi').reverse();
    g.innerHTML = `${kart(t('raporlar.arastirma', { n: bitti.length }), bitti.map((x) => `<div class="gorev-satir"><b>${esc(x.baslik)}</b><small>${kisaZamanB(x.bitis)}</small>${x.ozet ? `<p>${esc(x.ozet)}</p>` : ''}</div>`).join('') || bos(t('raporlar.arastirmaYok')))}
      ${kart(t('raporlar.ajanIsleri'), isListe(bitenIsler(tum, 40)))}
      <div class="dugmeler"><button type="button" class="birincil" data-eylem="sunum">${t('raporlar.sunum')}</button><button type="button" data-uyg="notlar">${t('arastirma.defteriAc')}</button></div>`;
  }, { ilk: () => { g.addEventListener('click', hizliEylem); g.addEventListener('click', uygulamaDugmesi); defterYukle().then(() => g.isConnected && BOLUMLER_GUNCELLE(g)); } }),
  sistem: (g) => bolumSablonu(g, (g) => {
    const d = OFIS.durum?.() ?? {}, s = SISTEM.veri, r = OFIS.isleyici?.() ?? {};
    g.innerHTML = `<div class="ozet-kartlar"><div class="ozet"><span>${t('sistem.sse')}</span><b>${t(`baglanti.${d.baglanti}`)}</b></div><div class="ozet"><span>${t('sistem.calisma')}</span><b>${s ? sureB(s.calismaSuresi) : '–'}</b></div><div class="ozet"><span>${t('sistem.bellek')}</span><b>${s ? `${sayiB(s.bellek.rss / 1048576, 0)} MB` : '–'}</b></div><div class="ozet"><span>${t('sistem.fps')}</span><b>${r.fps ? sayiB(r.fps, 0) : '–'}</b><small>${r.ao ? t('sistem.aoAcik') : ''}</small></div></div>
      ${kart(t('sistem.kopru'), s ? `${satir(t('sistem.node'), esc(s.node))}${satir(t('sistem.sseIstemci'), s.sseIstemci)}${satir(t('sistem.onbellek'), s.onbellek)}${satir(t('sistem.durumDosyasi'), d.anlik?.dosyaZamani ? kisaZamanB(d.anlik.dosyaZamani) : '—')}` : bos(t('ortak.yukleniyor')))}
      ${kart(t('sistem.cagrilar'), s?.cagrilar?.length ? `<table class="tablo kucuk"><thead><tr><th>${t('sistem.zaman')}</th><th>${t('sistem.kaynak')}</th><th>${t('sistem.sonuc')}</th><th>ms</th></tr></thead><tbody>${s.cagrilar.slice(0, 15).map((c) => `<tr><td>${saatB(c.zaman, true)}</td><td>${esc(c.kaynak)}</td><td class="${c.durum.startsWith('hata') ? 'durum-kirmizi' : 'durum-yesil'}">${esc(c.durum.startsWith('hata') ? t('sistem.hata') + c.durum.slice(4) : c.onbellek ? t('sistem.onbellekten') : t('sistem.tamam'))}</td><td>${c.ms}</td></tr>`).join('')}</tbody></table>` : bos(t('sistem.cagriYok')))}
      ${kart(t('sistem.kaynakSagligi'), `<div id="ss-kaynak">${SISTEM.kaynak ?? `<button type="button" class="birincil" data-eylem="kaynak-sina">${t('sistem.sina')}</button>`}</div>`)}
      ${kart(t('sistem.isleyici'), `${satir(t('sistem.grafik'), esc(r.gpu ?? '—'))}${satir(t('sistem.cizim'), r.cizim ?? '—')}${satir(t('sistem.kalite'), t(`ayarlar.kalite.${TERCIH.kalite}`))}`)}`;
  }, { aralik: 2000, ilk: () => {
    const yukle = async () => { try { SISTEM.veri = await api('/api/sistem'); } catch {} };
    yukle(); SISTEM.zam = setInterval(() => (g.isConnected ? yukle() : clearInterval(SISTEM.zam)), 2000);
    g.addEventListener('click', async (e) => {
      if (!e.target.closest('[data-eylem="kaynak-sina"]')) return;
      SISTEM.kaynak = `<p class="bos">${t('sistem.sinaniyor')}</p>`; BOLUMLER_GUNCELLE(g);
      try { const j = await api('/api/gok/kaynak-durumu'); SISTEM.kaynak = `<table class="tablo kucuk"><tbody>${j.kaynaklar.map((k) => `<tr><td>${esc(k.ad)}</td><td class="${k.durum === 'erişilebilir' ? 'durum-yesil' : 'durum-kirmizi'}">${k.durum === 'erişilebilir' ? t('sistem.erisilebilir') : esc(t('sistem.erisilemiyor') + k.durum.replace(/^[^(]*/, ' '))}</td><td>${k.ms} ms</td></tr>`).join('')}</tbody></table><button type="button" data-eylem="kaynak-sina">${t('sistem.tekrarSina')}</button>`; }
      catch (h) { SISTEM.kaynak = `<p class="durum-kirmizi">${esc(h.message)}</p>`; }
      BOLUMLER_GUNCELLE(g);
    });
  } }),
  ayarlar: (g) => bolumSablonu(g, ayarlarCiz, { ilk: () => ayarOlaylari(g) }),
};
// Bölüm penceresini yeniden çiz (pencere nesnesi üzerinden)
function BOLUMLER_GUNCELLE(g) { const id = g.closest('[data-pencere]')?.dataset.pencere; yonetici.pencereler.get(id)?.ornek?.guncelle?.(); }
const SISTEM = { veri: null, kaynak: null };
const GELEN = { html: null };
const sureB = (s) => { const sa = Math.floor(s / 3600), dk = Math.floor((s % 3600) / 60); return t('sistem.sure', { sa, dk }); };
const KAYNAK_LISTESI = [['NASA Open APIs', 'nasa', 'https://api.nasa.gov'], ['ESA Gaia Archive', 'esa', 'https://gea.esac.esa.int/archive/'], ['SIMBAD', 'simbad', 'https://simbad.cds.unistra.fr'], ['MAST', 'mast', 'https://archive.stsci.edu'], ['NASA Exoplanet Archive', 'exo', 'https://exoplanetarchive.ipac.caltech.edu'], ['NOAA SWPC', 'swpc', 'https://www.swpc.noaa.gov'], ['JPL Horizons', 'horizons', 'https://ssd.jpl.nasa.gov/horizons/'], ['Open-Meteo', 'hava', 'https://open-meteo.com']];
async function gelenKutusu(g) {
  try {
    const j = await api('/api/mesaj'), b = j.mesajlar.filter((m) => m.durum === 'bekliyor').slice(-8).reverse(), y = j.mesajlar.filter((m) => m.durum === 'yanitlandi').slice(-3).reverse();
    GELEN.html = `${satir(t('gorev.bekleyen'), b.length)}<ul class="liste">${[...b, ...y].map((m) => `<li><time>${kisaZamanB(m.zaman)}</time><span><b>${esc(m.ajan)}</b> · ${m.tur === 'gorev-istegi' ? `<em>${t('gorev.gorevIstegi')}</em> ` : ''}${esc(m.metin.slice(0, 120))}${m.yanit ? `<small>↳ ${esc(m.yanit.slice(0, 120))}</small>` : ''}</span></li>`).join('') || `<li class="bos">${t('gorev.mesajYok')}</li>`}</ul><small>${t('gorev.mcpNot')}</small>`;
  } catch (h) { GELEN.html = `<p class="durum-kirmizi">${esc(h.message)}</p>`; }
  const el = g.querySelector('#gk-mesaj'); if (el) el.innerHTML = GELEN.html;
}
function hizliEylem(e) {
  const b = e.target.closest('[data-eylem]'); if (!b) return;
  const a = b.dataset.eylem;
  if (a === 'fp') OFIS.fpBaslat?.();
  else if (a === 'gozlem') OFIS.gozlemAc?.({ tip: 'ana' });
  else if (a === 'bilgisayar') OFIS.masaustuAc?.({});
  else if (a === 'sahne') tamEkranGir('sahne');
  else if (a === 'park') teleskopParket();
  else if (a === 'sunum') OFIS.sunumAc?.();
}
function uygulamaDugmesi(e) { const b = e.target.closest('[data-uyg]'); if (b) OFIS.masaustuAc?.({ uygulama: b.dataset.uyg }); }

// --- Ayarlar ---
function secim(ad, deger, secenekler) { return `<div class="segment" role="radiogroup" data-tercih="${ad}">${secenekler.map(([v, e]) => `<button type="button" role="radio" data-deger="${v}" aria-checked="${String(v) === String(deger)}">${e}</button>`).join('')}</div>`; }
function ayarlarCiz(g) {
  const s = OFIS.sahneAyar?.oku() ?? {};
  const onay = (ad, deger, etiket, ac = '') => `<label class="ayar-satir"><span><b>${etiket}</b>${ac ? `<small>${ac}</small>` : ''}</span><input type="checkbox" class="anahtar" data-tercih="${ad}" ${deger ? 'checked' : ''}></label>`;
  const kaydir = (ad, deger, etiket, min, max, adim, bicim) => `<label class="ayar-satir"><span><b>${etiket}</b><small data-goster="${ad}">${bicim(deger)}</small></span><input type="range" data-tercih="${ad}" min="${min}" max="${max}" step="${adim}" value="${deger}"></label>`;
  g.innerHTML = `
    <section class="pk"><h3>${t('ayarlar.genel')}</h3>
      <div class="ayar-satir"><span><b>${t('ayarlar.dil')}</b></span>${secim('dil', dil(), Object.entries(DILLER).map(([k, d]) => [k, d.ad]))}</div>
      <div class="ayar-satir"><span><b>${t('ayarlar.tema')}</b></span>${secim('tema', TERCIH.tema, [['acik', t('ayarlar.temaAcik')], ['koyu', t('ayarlar.temaKoyu')], ['sistem', t('ayarlar.temaSistem')]])}</div>
      ${kaydir('olcek', TERCIH.olcek, t('ayarlar.olcek'), 0.85, 1.25, 0.05, (v) => `%${Math.round(v * 100)}`)}
      <div class="ayar-satir"><span><b>${t('ayarlar.varsayilanMod')}</b></span>${secim('varsayilanMod', TERCIH.varsayilanMod, [['mimari', t('ayarlar.modMimari')], ['fp', t('ayarlar.modFp')]])}</div></section>
    <section class="pk"><h3>${t('ayarlar.bildirimler')}</h3>
      ${onay('bildirim.acilir', TERCIH.bildirim.acilir, t('ayarlar.acilir'), t('ayarlar.acilirAc'))}
      ${['ajanBasladi', 'ajanBitti', 'ajanHata', 'rapor', 'gozlem', 'baglanti'].map((k) => onay(`bildirim.${k}`, TERCIH.bildirim[k], t(`ayarlar.bildirim.${k}`))).join('')}
      ${onay('ses', TERCIH.ses, t('ayarlar.ses'), t('ayarlar.sesAc'))}</section>
    ${sesAyarHTML()}
    <section class="pk"><h3>${t('ayarlar.kontroller')}</h3>
      ${kaydir('kameraHassasiyet', TERCIH.kameraHassasiyet, t('ayarlar.kamera'), 0.3, 2, 0.1, (v) => `${sayiB(v, 1)}×`)}
      ${kaydir('fareHassasiyet', TERCIH.fareHassasiyet, t('ayarlar.fare'), 0.3, 2, 0.1, (v) => `${sayiB(v, 1)}×`)}</section>
    <section class="pk"><h3>${t('ayarlar.grafik')}</h3>
      <div class="ayar-satir"><span><b>${t('ayarlar.kaliteBaslik')}</b><small>${t('ayarlar.kaliteAc')}</small></span>${secim('kalite', TERCIH.kalite, [['dusuk', t('ayarlar.kalite.dusuk')], ['orta', t('ayarlar.kalite.orta')], ['yuksek', t('ayarlar.kalite.yuksek')]])}</div>
      ${[['gece', 'ayarlar.gece'], ['ao', 'ayarlar.ao'], ['golge', 'ayarlar.golge'], ['ajanEtiket', 'ayarlar.ajanEtiket'], ['odaEtiket', 'ayarlar.odaEtiket']].map(([k, a]) => onay(`sahne.${k}`, s[k], t(a), t(`${a}Ac`))).join('')}</section>
    <section class="pk"><h3>${t('ayarlar.pencereler')}</h3><p>${t('ayarlar.yerlesimAc')}</p><div class="dugmeler"><button type="button" data-eylem="yerlesim-sifirla">${t('ayarlar.yerlesimSifirla')}</button><button type="button" data-eylem="kamera-sifirla">${t('ayarlar.kameraSifirla')}</button></div></section>
    <section class="pk"><h3>${t('ayarlar.kisayollar')}</h3><table class="tablo kucuk kisayol"><tbody>${[['F11', 'kisayol.tamEkran'], ['Esc', 'kisayol.esc'], ['Ctrl + K', 'kisayol.ara'], ['Ctrl + Shift + A', 'kisayol.ajanlar'], ['Ctrl + Shift + D', 'kisayol.genel'], ['Ctrl + Shift + O', 'kisayol.gozlemevi'], ['Alt + Enter', 'kisayol.buyut'], ['W A S D · Shift · Space · E', 'kisayol.fp']].map(([k, a]) => `<tr><td><kbd>${k}</kbd></td><td>${t(a)}</td></tr>`).join('')}</tbody></table></section>`;
}
// Ses ayarları: seviyeler, konumsal ses, sessize alma, departman sesleri ve varsayılana dönüş (app/ses.js)
function sesAyarHTML() {
  const a = sesAyar(), d = globalThis.__ses?.durum?.() ?? {};
  const kaydir = (ad) => `<label class="ayar-satir"><span><b>${t(`ses.${ad}`)}</b><small data-ses-goster="${ad}">%${Math.round(a[ad] * 100)}</small></span><input type="range" data-ses="${ad}" min="0" max="100" step="1" value="${Math.round(a[ad] * 100)}"></label>`;
  const onay = (ad, deger, etiket, ac = '') => `<label class="ayar-satir"><span><b>${etiket}</b>${ac ? `<small>${ac}</small>` : ''}</span><input type="checkbox" class="anahtar" data-ses="${ad}" ${deger ? 'checked' : ''}></label>`;
  const durum = !d.hazir ? t('ses.bekliyor') : t('ses.yuklendi', { n: d.yuklenen, m: d.toplam }) + (d.eksik?.length ? ` · ${t('ses.eksik', { n: d.eksik.length })}` : '');
  return `<section class="pk" id="ses-ayar"><h3>${t('ses.baslik')}</h3><small class="pk-not" style="display:block;margin-bottom:6px">${esc(durum)}</small>
      ${onay('sessiz', a.sessiz, t('ses.sessiz'))}
      ${['ana', 'ortam', 'cevre', 'ajan', 'etkilesim', 'muzik', 'sinematik', 'gece'].map(kaydir).join('')}
      ${onay('uzamsal', a.uzamsal, t('ses.uzamsal'), t('ses.uzamsalAc'))}
      <h4>${t('ses.departmanlar')}</h4>${DEPARTMAN_SESLERI.map((k) => onay(`departman.${k}`, a.departman[k] !== false, t(`ses.dep.${k}`))).join('')}
      <div class="dugmeler" style="margin-top:10px"><button type="button" data-eylem="ses-sifirla">${t('ses.sifirla')}</button></div><small class="pk-not" style="display:block;margin-top:8px">${t('ses.not')}</small></section>`;
}
function ayarOlaylari(g) {
  g.addEventListener('click', (e) => {
    const s = e.target.closest('.segment [data-deger]');
    if (s) {
      const ad = s.parentElement.dataset.tercih, v = s.dataset.deger;
      if (ad === 'dil') dilAyarla(v); else tercihYaz(ad, v);
      for (const b of s.parentElement.children) b.setAttribute('aria-checked', String(b === s));
      return;
    }
    const b = e.target.closest('[data-eylem]'); if (!b) return;
    if (b.dataset.eylem === 'yerlesim-sifirla') { yonetici.yerlesimSifirla(); OFIS.masaustuYerlesimSifirla?.(); bildirimGonder({ baslik: { a: 'ayarlar.yerlesimSifirlandi' }, kalici: false }); }
    if (b.dataset.eylem === 'kamera-sifirla') OFIS.genelBakis?.();
    if (b.dataset.eylem === 'ses-sifirla') { sesAyarSifirla(); ayarlarCiz(g); }
  });
  g.addEventListener('input', (e) => {
    const ss = e.target.closest('input[type=range][data-ses]');
    if (ss) { sesAyarYaz(ss.dataset.ses, Number(ss.value) / 100); const gs = g.querySelector(`[data-ses-goster="${ss.dataset.ses}"]`); if (gs) gs.textContent = `%${ss.value}`; return; }
    const i = e.target.closest('input[type=range][data-tercih]'); if (!i) return;
    const v = Number(i.value); tercihYaz(i.dataset.tercih, v);
    const gs = g.querySelector(`[data-goster="${i.dataset.tercih}"]`); if (gs) gs.textContent = i.dataset.tercih === 'olcek' ? `%${Math.round(v * 100)}` : `${sayiB(v, 1)}×`;
  });
  g.addEventListener('change', (e) => {
    const sc = e.target.closest('input[type=checkbox][data-ses]'); if (sc) { sesAyarYaz(sc.dataset.ses, sc.checked); return; }
    const i = e.target.closest('input[type=checkbox][data-tercih]'); if (!i) return;
    const ad = i.dataset.tercih;
    if (ad.startsWith('sahne.')) OFIS.sahneAyar?.yaz(ad.slice(6), i.checked); else tercihYaz(ad, i.checked);
  });
}

// --- Bildirim çekmecesi ---
function bildirimCekmecesi(ac) {
  const c = $('#bildirim-cekmece');
  document.body.classList.toggle('bildirim-acik', ac); c.classList.toggle('acik', ac); c.setAttribute('aria-hidden', String(!ac));
  if (ac) { OFIS.paneliKapat?.(); bildirimListesi(); setTimeout(() => { tumunuOkundu(); }, 1200); }
  for (const p of yonetici.pencereler.values()) yonetici.sigdir(p);
}
function bildirimListesi() {
  const l = [...GECMIS].reverse();
  $('#bc-liste').innerHTML = l.length ? l.map((b) => `<div class="bc-oge ${b.okundu ? '' : 'yeni'} sv-${b.seviye}"><i>${SVG(BILDIRIM_TURLERI[b.tur]?.ikon ?? BILDIRIM_TURLERI.genel.ikon, 15)}</i><div><b>${esc(bildirimBasligi(b))}</b>${b.metin ? `<span>${esc(bildirimMetni(b))}</span>` : ''}<time>${bildirimZamani(b)} · ${t(`bildirim.tur.${b.tur}`)}</time></div></div>`).join('') : `<p class="bos">${t('bildirim.yok')}</p>`;
}

// --- Hızlı arama (Ctrl+K) ---
let araSecili = 0, araSonuc = [];
function aramaOgeleri() {
  const d = OFIS.durum?.() ?? {};
  return [
    ...BOLUM_SIRASI.map((id) => ({ tur: t('arama.bolum'), ad: t(`bolum.${id}`), ikon: IKONLAR[id], calistir: () => bolumAc(id) })),
    ...(d.ajanlar ?? []).filter((a) => a.id).map((a) => ({ tur: t('arama.ajan'), ad: `${a.ad} — ${ajanUnvan(a)}`, ikon: IKONLAR.ajanlar, calistir: () => OFIS.ajanSec?.(a.id) })),
    ...(OFIS.odalar?.() ?? []).map((o) => ({ tur: t('arama.oda'), ad: o.ad, ikon: IKONLAR.gozlemevi, calistir: () => OFIS.odaSec?.(o.id) })),
    ...['arastirma', 'katalog', 'gezegen', 'nasa', 'uzay', 'notlar', 'analiz', 'kontrol'].map((id) => ({ tur: t('arama.uygulama'), ad: t(`uygulama.${id}`), ikon: IKONLAR.bilgisayar, calistir: () => OFIS.masaustuAc?.({ uygulama: id }) })),
    ...hedefListesi().map((h) => ({ tur: t('arama.gokCismi'), ad: h.ad, ikon: IKONLAR.teleskop, calistir: () => OFIS.gozlemAc?.({ tip: 'ana', hedef: h.id }) })),
    { tur: t('arama.eylem'), ad: t('arama.fp'), ikon: IKONLAR.yuru, calistir: () => OFIS.fpBaslat?.() },
    { tur: t('arama.eylem'), ad: t('kabuk.tamEkran'), ikon: IKONLAR.tamEkran, calistir: () => tamEkranDegistir('panel') },
    { tur: t('arama.eylem'), ad: t('genel.sahneTamEkran'), ikon: IKONLAR.tamEkran, calistir: () => tamEkranGir('sahne') },
    ...Object.entries(DILLER).map(([k, dd]) => ({ tur: t('arama.eylem'), ad: `${t('ayarlar.dil')}: ${dd.ad}`, ikon: IKONLAR.ayarlar, calistir: () => dilAyarla(k) })),
  ];
}
function aramaAc() {
  const a = $('#hizli-arama'); a.hidden = false; document.body.classList.add('aramada');
  const q = $('#ha-q'); q.value = ''; aramaListele(); setTimeout(() => q.focus(), 10);
}
export function aramaKapat() { $('#hizli-arama').hidden = true; document.body.classList.remove('aramada'); }
const aramaAcik = () => !$('#hizli-arama').hidden;
function aramaListele() {
  const q = $('#ha-q').value.trim().toLocaleLowerCase(dil()), tum = aramaOgeleri();
  araSonuc = (q ? tum.filter((o) => `${o.ad} ${o.tur}`.toLocaleLowerCase(dil()).includes(q)) : tum.slice(0, 10 + (OFIS.durum?.().ajanlar?.length ?? 0) * 0)).slice(0, 40);
  araSecili = 0;
  $('#ha-liste').innerHTML = araSonuc.map((o, i) => `<button type="button" role="option" data-i="${i}" aria-selected="${i === 0}">${SVG(o.ikon, 16)}<span>${esc(o.ad)}</span><em>${esc(o.tur)}</em></button>`).join('') || `<p class="bos">${t('arama.sonucYok')}</p>`;
  $('#ha-liste').onclick = (e) => { const b = e.target.closest('[data-i]'); if (b) aramaCalistir(Number(b.dataset.i)); };
}
function aramaKlavye(e) {
  if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
    e.preventDefault(); araSecili = (araSecili + (e.key === 'ArrowDown' ? 1 : -1) + araSonuc.length) % Math.max(1, araSonuc.length);
    for (const b of $('#ha-liste').children) b.setAttribute?.('aria-selected', String(Number(b.dataset.i) === araSecili));
    $('#ha-liste').children[araSecili]?.scrollIntoView({ block: 'nearest' });
  } else if (e.key === 'Enter') { e.preventDefault(); aramaCalistir(araSecili); }
  else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); aramaKapat(); }
}
function aramaCalistir(i) { const o = araSonuc[i]; if (!o) return; aramaKapat(); o.calistir(); }

// --- Klavye kısayolları ---
function kisayollariKur() {
  addEventListener('keydown', (e) => {
    const yazi = e.target.closest?.('input, textarea, select, [contenteditable]');
    const ctrl = e.ctrlKey || e.metaKey;
    if (e.key === 'F11') { e.preventDefault(); const fp = document.body.classList.contains('fp'), ms = document.body.classList.contains('bilgisayarda'); tamEkranDegistir(fp ? 'fp' : ms ? 'uygulama' : 'panel', ms ? document.querySelector('#masaustu') : undefined); return; }
    if (ctrl && !e.shiftKey && e.key.toLowerCase() === 'k') { e.preventDefault(); aramaAcik() ? aramaKapat() : aramaAc(); return; }
    if (ctrl && e.shiftKey && ['KeyA', 'KeyD', 'KeyO'].includes(e.code)) {
      e.preventDefault();
      if (e.code === 'KeyO' && document.body.classList.contains('fp')) { OFIS.gozlemAc?.({ tip: 'ana' }); return; }
      bolumAc({ KeyA: 'ajanlar', KeyD: 'genel', KeyO: 'gozlemevi' }[e.code]); return;
    }
    if (e.altKey && e.key === 'Enter') { const u = enUstPencere(); if (u) { e.preventDefault(); u.y.buyutDegistir(u.p); } return; }
    if (e.key === 'Escape' && !yazi) {
      if (aramaAcik()) { aramaKapat(); e.stopImmediatePropagation(); return; }
      // Genel paneldeki en üst pencereyi kapat (üst katmanlar kendi ESC davranışını yönetir)
      if (document.body.classList.contains('fp') || document.body.classList.contains('bilgisayarda') || document.body.classList.contains('gozlemde') || document.body.classList.contains('sunumda')) return;
      if (document.body.classList.contains('bildirim-acik')) { bildirimCekmecesi(false); e.stopImmediatePropagation(); return; }
      if (document.body.classList.contains('panel-acik')) return;
      const p = yonetici.odaktaki(); if (p) { yonetici.kapat(p.id); e.stopImmediatePropagation(); }
    }
  }, true);
}
