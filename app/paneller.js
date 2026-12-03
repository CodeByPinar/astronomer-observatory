// Nesne etkileşim panelleri: kitaplar, sunucu kabinleri, bilimsel cihazlar, sunum ekranı ve ajan mesajlaşması.
import * as G from './gokbilim.js';
import { KITAPLAR, RAF_KONULARI, CIHAZLAR, adsBaglantisi } from './katalog.js';
import { t, yerelAlan, tarihB, saatB, dilDinle } from './i18n.js';
import { esc, sayi, tarihSaat, api, apiPost, rozet, kaynakSatiri, hataKutusu, OFIS, KONUM, konumAdi, DEFTER, defterYukle, notEkle, ilerleme } from './ortak.js';

const satir = (a, b) => `<div class="kv"><span>${a}</span><b>${b}</b></div>`;
let zamanlayici = null;
export const panelTemizle = () => { clearInterval(zamanlayici); zamanlayici = null; };

// Yerleşim kayıt adları (Türkçe iç adlar) etkin dilde gösterilecek ada çevrilir
const MODEL = { Dünya: 'dunya', Mars: 'mars', Jüpiter: 'jupiter', Satürn: 'saturn' };
export function nesneAdi(h) {
  if (h.tur === 'kitap') return t('nesne.kitaplik', { oda: OFIS.odaAdi?.(h.oda) ?? '' });
  if (h.tur === 'sunucu') return t(h.ad?.startsWith('Alıcı') ? 'nesne.aliciKabini' : 'nesne.sunucuKabini', { n: (h.ad?.match(/\d+$/) ?? [''])[0] });
  if (h.tur === 'masa') return t(h.ad?.startsWith('Okuma') ? 'nesne.okumaMasasi' : 'nesne.tartismaMasasi');
  if (h.tur === 'cihaz') {
    if (h.tip === 'gezegenModeli') return h.ad?.endsWith('küresi') ? t('nesne.dunyaKuresi') : t('nesne.gezegenModeli', { ad: t(`gok.${MODEL[h.ad?.split(' ')[0]] ?? 'jupiter'}`) });
    return yerelAlan(CIHAZLAR[h.tip], 'ad') || h.ad;
  }
  if (h.tur === 'bilgisayar' && h.kiosk) return t('nesne.kiosk');
  return h.ad ?? '';
}

// --- Kitaplık ---
export function kitapPaneli(el, h) {
  panelTemizle();
  const ad = nesneAdi(h), konular = RAF_KONULARI[h.oda], liste = konular ? KITAPLAR.filter((k) => k.konu.some((x) => konular.includes(x))) : KITAPLAR;
  const listeCiz = () => {
    el.innerHTML = `<div class="bolum" style="padding-top:16px"><h2 class="p-baslik">${esc(ad)}</h2><small>${t('kitap.eserSayisi', { n: liste.length })}</small></div>
      <div class="bolum kitap-liste">${liste.map((k) => `<button type="button" class="kitap-sirt" data-k="${k.id}"><b>${esc(k.baslik)}</b><span>${esc(k.yazar)} · ${k.yil}</span></button>`).join('')}</div>`;
    el.querySelector('.kitap-liste').onclick = (e) => { const b = e.target.closest('[data-k]'); if (b) oku(KITAPLAR.find((k) => k.id === b.dataset.k)); };
  };
  const oku = (k) => {
    ilerleme('kitap', { hedef: k.id });
    const ozet = yerelAlan(k, 'ozet');
    el.innerHTML = `<div class="bolum" style="padding-top:16px"><button type="button" class="geri">← ${esc(ad)}</button><h2 class="p-baslik">${esc(k.baslik)}</h2><small>${esc(k.yazar)} · ${k.yil} · ${esc(k.kaynak)}</small></div>
      <div class="bolum kitap-sayfa"><h3>${t('kitap.ozet')}</h3><p>${esc(ozet)}</p>${k.bibcode ? `<p><a href="${adsBaglantisi(k.bibcode)}" target="_blank" rel="noopener">${t('kitap.ads')} ↗</a> <small>(${esc(k.bibcode)})</small></p>` : `<small>${t('kitap.klasik')}</small>`}</div>
      <div class="bolum"><h3>${t('kitap.kisiselNot')}</h3><textarea id="kt-not" maxlength="4000" placeholder="${t('kitap.notYerTutucu')}"></textarea><div class="dugmeler"><button type="button" class="birincil" id="kt-ekle">${t('kitap.notlaraEkle')}</button></div></div>`;
    el.querySelector('.geri').onclick = listeCiz;
    el.querySelector('#kt-ekle').onclick = async (e) => {
      e.target.disabled = true;
      const not = el.querySelector('#kt-not').value.trim();
      try { await notEkle(`${t('kitap.kaynak')}: ${k.baslik}`, `${k.yazar} (${k.yil}). ${k.baslik}. ${k.kaynak}.\n\n${ozet}${not ? `\n\n${t('kitap.not')}: ${not}` : ''}`, k.bibcode ? adsBaglantisi(k.bibcode) : k.kaynak, [t('kitap.literatur')]); e.target.textContent = t('kitap.eklendi'); }
      catch (hh) { OFIS.bildirim(hh.message, 'hata'); e.target.disabled = false; }
    };
  };
  listeCiz();
}

// --- Sunucu kabini: köprü sunucusunun gerçek çalışma durumu ---
export function sunucuPaneli(el, h) {
  panelTemizle();
  el.innerHTML = `<div class="bolum" style="padding-top:16px"><h2 class="p-baslik">${esc(nesneAdi(h))}</h2><small>${t('sunucu.aciklama')}</small></div><div id="sv-ic"></div>`;
  const ic = el.querySelector('#sv-ic');
  const bayt = (b) => `${sayi(b / 1048576, 1)} MB`;
  const sure = (s) => t('sunucu.sure', { sa: Math.floor(s / 3600), dk: Math.floor((s % 3600) / 60), sn: s % 60 });
  const yenile = async () => {
    try {
      const j = await api('/api/sistem');
      ic.innerHTML = `<div class="bolum">${rozet('gercek', `Node ${j.node} · ${j.platform}`)}<div class="kv-izgara tek">${satir(t('sunucu.calisma'), sure(j.calismaSuresi))}${satir(t('sunucu.bellek'), bayt(j.bellek.rss))}${satir(t('sunucu.yigin'), `${bayt(j.bellek.yigin)} / ${bayt(j.bellek.yiginToplam)}`)}${satir(t('sunucu.sse'), j.sseIstemci)}${satir(t('sunucu.onbellek'), j.onbellek)}</div></div>
        <div class="bolum"><h3>${t('sunucu.veriAkisi')}</h3>${j.cagrilar.length ? `<table class="tablo kucuk"><thead><tr><th>${t('sistem.zaman')}</th><th>${t('sistem.kaynak')}</th><th>${t('sistem.sonuc')}</th><th>ms</th></tr></thead><tbody>${j.cagrilar.map((c) => `<tr><td>${saatB(c.zaman, true)}</td><td>${esc(c.kaynak)}</td><td class="${c.durum.startsWith('hata') ? 'durum-kirmizi' : c.onbellek ? 'soluk' : 'durum-yesil'}">${esc(c.durum.startsWith('hata') ? t('sistem.hata') + c.durum.slice(4) : c.onbellek ? t('sistem.onbellekten') : t('sistem.tamam'))}</td><td>${c.ms}</td></tr>`).join('')}</tbody></table>` : `<p class="soluk">${t('sistem.cagriYok')}</p>`}</div>`;
    } catch (e) { ic.innerHTML = hataKutusu(e); }
  };
  yenile(); zamanlayici = setInterval(yenile, 2000);
}

// --- Bilimsel cihazlar ---
export function cihazPaneli(el, h) {
  panelTemizle();
  const c = CIHAZLAR[h.tip] ?? { ad: h.ad, aciklama: '' };
  let ozel = '';
  if (c.eylem === 'foucault') {
    const T = 23.9345 / Math.sin(KONUM.enlem * G.RAD);
    ozel = `<div class="bolum"><h3>${t('cihaz.buEnlemde')} ${rozet('hesap')}</h3><div class="kv-izgara tek">${satir(t('cihaz.enlem'), `${sayi(KONUM.enlem, 3)}° ${t('yon.K')}`)}${satir(t('cihaz.tamDonus'), t('u.gp.saat', { n: sayi(T, 1) }))}${satir(t('cihaz.donmeHizi'), `${sayi(360 / T, 2)}°/h`)}</div><small>${t('cihaz.foucaultFormul')}</small></div>`;
  } else if (c.eylem === 'hava') {
    ozel = `<div class="bolum" id="cz-hava"><div class="yukleniyor"><i></i>${t('cihaz.olcumler')}</div></div>`;
  } else if (c.eylem === 'spektrum' || c.eylem === 'transit') {
    ozel = `<div class="bolum"><div class="dugmeler"><button type="button" class="birincil" id="cz-ac">${t(c.eylem === 'spektrum' ? 'cihaz.spektrumAc' : 'cihaz.transitAc')}</button></div></div>`;
  } else if (c.eylem === 'gezegen') {
    ozel = `<div class="bolum"><div class="dugmeler"><button type="button" class="birincil" id="cz-ac">${t('cihaz.gezegenAc')}</button></div></div>`;
  } else if (c.eylem === 'rehber') {
    ozel = `<div class="bolum"><h3>${t('cihaz.rehber')}</h3><ul class="liste-duz">${['r1', 'r2', 'r3', 'r4', 'r5'].map((k) => `<li>${t(`cihaz.${k}`)}</li>`).join('')}</ul></div>`;
  }
  const ad = nesneAdi(h);
  el.innerHTML = `<div class="bolum" style="padding-top:16px"><h2 class="p-baslik">${esc(ad)}</h2><small>${esc(yerelAlan(c, 'ad'))}</small><p style="margin-top:10px">${esc(yerelAlan(c, 'aciklama'))}</p></div>${ozel}`;
  el.querySelector('#cz-ac')?.addEventListener('click', () => {
    if (c.eylem === 'gezegen') OFIS.masaustuAc({ uygulama: 'gezegen', arg: { hedef: h.ek ?? 'jupiter' } });
    else OFIS.masaustuAc({ uygulama: 'analiz', arg: { veri: c.eylem === 'spektrum' ? 'karacisim' : 'transit' } });
  });
  if (c.eylem === 'hava') (async () => {
    const kutu = el.querySelector('#cz-hava');
    try { const j = await api('/api/gok/hava'), a = j.anlik; kutu.innerHTML = `${kaynakSatiri(j)}<div class="kv-izgara tek">${satir(t('u.kt.sicaklik'), `${sayi(a.temperature_2m, 1)} °C`)}${satir(t('u.kt.nem'), `%${a.relative_humidity_2m}`)}${satir(t('cihaz.ciyNoktasi'), `${sayi(a.dew_point_2m, 1)} °C`)}${satir(t('u.kt.ruzgar'), `${sayi(a.wind_speed_10m, 0)} km/h (${t('u.kt.hamle', { v: sayi(a.wind_gusts_10m, 0) })})`)}${satir(t('u.kt.bulut'), `%${a.cloud_cover}`)}${satir(t('cihaz.basinc'), `${sayi(a.surface_pressure, 0)} hPa`)}${satir(t('cihaz.gorus'), `${sayi(a.visibility / 1000, 1)} km`)}</div><small>${esc(konumAdi())} · ${t('cihaz.modelVerisi')}</small>`; }
    catch (e) { kutu.innerHTML = hataKutusu(e); }
  })();
}

// --- Sunum ekranı (konferans salonu): araştırma raporları ---
let sunumKok = null, slaytlar = [], sira = 0;
export function sunumKur(ust) {
  sunumKok = document.createElement('div'); sunumKok.id = 'sunum'; sunumKok.hidden = true;
  sunumKok.innerHTML = `<div class="sn-slayt"></div><div class="sn-cubuk"><button type="button" data-y="-1" data-i18n-aria="sunum.onceki">◀</button><span class="sn-sira"></span><button type="button" data-y="1" data-i18n-aria="sunum.sonraki">▶</button><button type="button" class="sn-tam" data-i18n-title="kabuk.tamEkran">⛶</button><button type="button" class="sn-kapat"><span data-i18n="sunum.kapat"></span> <kbd>Esc</kbd></button></div>`;
  ust.appendChild(sunumKok);
  sunumKok.querySelector('.sn-kapat').onclick = sunumKapat;
  sunumKok.querySelector('.sn-tam').onclick = () => (document.fullscreenElement ? document.exitFullscreen().catch(() => {}) : sunumKok.requestFullscreen().catch(() => {}));
  sunumKok.querySelector('.sn-cubuk').onclick = (e) => { const b = e.target.closest('[data-y]'); if (b) git(sira + Number(b.dataset.y)); };
  addEventListener('keydown', (e) => {
    if (sunumKok.hidden) return;
    if (e.code === 'Escape' && !document.fullscreenElement) sunumKapat(); else if (['ArrowRight', 'PageDown', 'Space'].includes(e.code)) { git(sira + 1); e.preventDefault(); } else if (['ArrowLeft', 'PageUp'].includes(e.code)) git(sira - 1);
  });
  dilDinle(() => { if (!sunumKok.hidden) { const s = sira; slaytlariKur().then(() => git(s)); } });
}
function git(i) {
  sira = Math.max(0, Math.min(slaytlar.length - 1, i));
  sunumKok.querySelector('.sn-slayt').innerHTML = slaytlar[sira];
  sunumKok.querySelector('.sn-sira').textContent = `${sira + 1} / ${slaytlar.length}`;
}
async function slaytlariKur() {
  await defterYukle();
  const ajanlar = OFIS.ajanlar(), bitti = DEFTER.gorevler.filter((g) => g.durum === 'tamamlandi').reverse(), aktif = DEFTER.gorevler.filter((g) => g.durum === 'aktif'), goz = [...DEFTER.gozlemler].reverse();
  const ajanIsleri = ajanlar.flatMap((a) => (a.kayit?.tamamlananlar ?? []).map((x) => ({ ...x, ajan: a.ad }))).sort((a, b) => String(b.bitis).localeCompare(String(a.bitis))).slice(0, 10);
  slaytlar = [
    `<div class="sn-kapak"><small>Astronomer Observatory</small><h1>${t('sunum.baslik')}</h1><p>${tarihB(new Date())}</p><div class="sn-sayilar"><div><b>${bitti.length}</b><span>${t('sunum.tamamlanan')}</span></div><div><b>${aktif.length}</b><span>${t('sunum.suren')}</span></div><div><b>${goz.length}</b><span>${t('sunum.gozlemKaydi')}</span></div><div><b>${DEFTER.notlar.length}</b><span>${t('sunum.not')}</span></div></div></div>`,
    ...bitti.slice(0, 6).map((g) => `<div class="sn-icerik"><small>${t('sunum.tamamlananArastirma')} · ${tarihSaat(g.bitis)}</small><h2>${esc(g.baslik)}</h2>${g.ozet ? `<p class="sn-ozet">${esc(g.ozet)}</p>` : ''}<ul>${g.adimlar.map((a) => `<li>${a.tamam ? '✓' : '○'} ${esc(a.ad)}</li>`).join('')}</ul></div>`),
    goz.length ? `<div class="sn-icerik"><small>${t('sunum.gozlemGunlugu')}</small><h2>${t('sunum.sonGozlemler')}</h2><div class="sn-galeri">${goz.slice(0, 6).map((o) => `<figure>${o.gorsel ? `<img src="${o.gorsel}" alt="">` : ''}<figcaption><b>${esc(o.hedef)}</b>${tarihSaat(o.gozlemZamani ?? o.zaman)} · ${o.buyutme ?? '—'}×</figcaption></figure>`).join('')}</div></div>` : null,
    aktif.length ? `<div class="sn-icerik"><small>${t('sunum.devamEden')}</small><h2>${t('sunum.aktifGorevler')}</h2>${aktif.map((g) => { const n = g.adimlar.filter((a) => a.tamam).length; return `<div class="sn-gorev"><b>${esc(g.baslik)}</b><div class="ilerleme"><i style="width:${(n / g.adimlar.length) * 100}%"></i></div><span>${t('arastirma.adim', { n, toplam: g.adimlar.length })}</span></div>`; }).join('')}</div>` : null,
    `<div class="sn-icerik"><small>${t('sunum.ekip')}</small><h2>${t('sunum.ajanIsleri')}</h2>${ajanIsleri.length ? `<ul class="sn-liste">${ajanIsleri.map((x) => `<li><b>${esc(x.ajan)}</b> — ${esc(x.gorev || t('ortak.adsizGorev'))} <small>${tarihSaat(x.bitis)}</small></li>`).join('')}</ul>` : `<p>${t('sunum.ajanIsiYok')}</p>`}</div>`,
  ].filter(Boolean);
}
export async function sunumAc() {
  await slaytlariKur();
  sunumKok.hidden = false; document.body.classList.add('sunumda'); git(0);
}
export function sunumKapat() { if (!sunumKok || sunumKok.hidden) return; if (document.fullscreenElement === sunumKok) document.exitFullscreen().catch(() => {}); sunumKok.hidden = true; document.body.classList.remove('sunumda'); dispatchEvent(new CustomEvent('ofis:sunumKapandi')); }
export const sunumAcik = () => !!sunumKok && !sunumKok.hidden;

// --- Ajanla konuşma (MCP gelen kutusu) ---
export async function ajanKonusma(el, ajan) {
  el.innerHTML = `<h3>${t('konusma.baslik')}</h3><div class="sohbet" id="ak-liste"><div class="yukleniyor"><i></i>${t('konusma.yukleniyor')}</div></div>
    <textarea id="ak-metin" maxlength="2000" placeholder="${t('konusma.yerTutucu', { ad: esc(ajan.ad) })}"></textarea>
    <div class="dugmeler"><button type="button" class="birincil" id="ak-gonder">${t('konusma.gonder')}</button><button type="button" id="ak-gorev">${t('konusma.gorevIste')}</button></div>
    <small>${t('konusma.not')}</small>`;
  const liste = el.querySelector('#ak-liste');
  const ciz = (mesajlar) => {
    if (!liste.isConnected) return;
    const l = mesajlar.filter((m) => m.ajan === ajan.id).slice(-12);
    liste.innerHTML = l.length ? l.map((m) => `<div class="mesaj ben"><span>${m.tur === 'gorev-istegi' ? `<em>${t('konusma.gorevIstegi')}</em> ` : ''}${esc(m.metin)}</span><time>${tarihSaat(m.zaman)}</time></div>${m.yanit ? `<div class="mesaj o"><b>${esc(ajan.ad)}</b><span>${esc(m.yanit)}</span><time>${tarihSaat(m.yanitZamani)}</time></div>` : `<div class="mesaj bekliyor">${t('konusma.bekleniyor')}</div>`}`).join('') : `<p class="soluk">${t('konusma.yok')}</p>`;
    liste.scrollTop = liste.scrollHeight;
  };
  const yukle = async () => { try { ciz((await api(`/api/mesaj?ajan=${encodeURIComponent(ajan.id)}`)).mesajlar); } catch (e) { liste.innerHTML = hataKutusu(e); } };
  const gonder = async (tur) => {
    const ta = el.querySelector('#ak-metin'), m = ta.value.trim(); if (!m) { ta.focus(); return; }
    try { await apiPost('/api/mesaj', { ajan: ajan.id, metin: m, tur }); ta.value = ''; OFIS.bildirim(t(tur === 'gorev-istegi' ? 'konusma.gorevIletildi' : 'konusma.iletildi')); yukle(); }
    catch (e) { OFIS.bildirim(e.message, 'hata'); }
  };
  el.querySelector('#ak-gonder').onclick = () => gonder('mesaj');
  el.querySelector('#ak-gorev').onclick = () => gonder('gorev-istegi');
  yukle();
  return { ciz };
}
