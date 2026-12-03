// Araştırma bilgisayarı uygulamaları. Her uygulama: { id, ikon, renk, boyut, olustur(govde, arg, pencere) }
// Uygulama adları ve tüm metinler çeviri anahtarlarıyla yönetilir (locales/*.json → "u.*").
import * as G from './gokbilim.js';
import { DERIN_GOK, KITAPLAR, adsBaglantisi } from './katalog.js';
import { ciz, RENK } from './grafik.js';
import { t, dil, yerelAlan, saatB, siralaB } from './i18n.js';
import {
  esc, sayi, tarihSaat, api, rozet, kaynakSatiri, hataKutusu, dinle, OFIS, KONUM, konumAdi, simdi, YILDIZ, yildizlariYukle, TELESKOP, teleskopYonelt, teleskopParket,
  hedefBul, hedefListesi, sistem, ufuk, DEFTER, defterYukle, defterIslem, notEkle, sablonlar, ilerleme,
} from './ortak.js';

const D = G.RAD;
const yukleniyor = (m = t('ortak.yukleniyor')) => `<div class="yukleniyor"><i></i>${esc(m)}</div>`;
const satir = (a, b) => `<div class="kv"><span>${a}</span><b>${b}</b></div>`;
const sekmeler = (govde, liste, sec) => {
  const bar = document.createElement('nav'); bar.className = 'app-sekmeler';
  bar.innerHTML = liste.map(([id, ad]) => `<button type="button" data-s="${id}">${esc(ad)}</button>`).join('');
  govde.prepend(bar);
  const sec2 = (id) => { for (const b of bar.children) b.classList.toggle('aktif', b.dataset.s === id); sec(id); };
  bar.onclick = (e) => { const b = e.target.closest('button'); if (b) sec2(b.dataset.s); };
  return sec2;
};
const normal = (s) => String(s ?? '').toLowerCase().replace(/[\s_*-]+/g, '');
const katalogEsle = (q, adlar = []) => DERIN_GOK.find((d) => [q, ...adlar].some((x) => normal(x) === normal(d.simbad) || normal(x) === normal(d.id)));
const yon = (az) => t(`yon.${G.yonAdi(az)}`);
const ufukMetni = (h) => (h.alt > 0 ? t('u.ortak.ufukUstu', { alt: sayi(h.alt, 1), yon: yon(h.az), az: sayi(h.az, 0) }) : t('u.ortak.ufukAlti', { alt: sayi(h.alt, 1) }));
const saat = (z) => (z ? saatB(z) : '—');
function gorunurluk(raJ, decJ) {
  const z = simdi(), d = G.dogusBatis(z, KONUM, (x) => ufuk(raJ, decJ, x));
  return t('u.ortak.gorunurluk', { dogus: saat(d.dogus), gecis: saat(d.gecis), yuk: sayi(d.enYuksek, 0), batis: saat(d.batis) });
}
function notaKaydetDugmesi(el, baslikFn, metinFn, kaynakFn) {
  el.addEventListener('click', async () => { el.disabled = true; try { await notEkle(baslikFn(), metinFn(), kaynakFn?.() ?? null); el.textContent = t('u.ortak.kaydedildi'); } catch (e) { OFIS.bildirim(e.message); el.disabled = false; } });
}
const onayIste = (b, metin) => { if (b.dataset.onay) return true; b.dataset.onay = '1'; const eski = b.textContent; b.textContent = t('u.ortak.emin'); setTimeout(() => { delete b.dataset.onay; b.textContent = metin ?? eski; }, 3000); return false; };

// 1. Astronomi Araştırma — SIMBAD sorgusu, MAST arşivi, Gaia
const arastirma = {
  id: 'arastirma', renk: '#2f6fdb', boyut: [920, 640],
  ikon: '<circle cx="11" cy="11" r="6.5"/><path d="M20.5 20.5 16 16M8 11h6M11 8v6"/>',
  olustur(govde, arg) {
    govde.innerHTML = `<div class="app-arac"><input id="ar-q" type="search" placeholder="${t('u.ar.yerTutucu')}" autocomplete="off"><button type="button" id="ar-ara" class="birincil">${t('u.ar.ara')}</button></div>
      <div class="cipler">${['M31', 'M42', 'Betelgeuse', 'Vega', 'Sgr A*', 'M87', 'Cyg X-1', 'Polaris', 'M13', 'TRAPPIST-1'].map((c) => `<button type="button" data-c="${esc(c)}">${esc(c)}</button>`).join('')}</div>
      <div class="iki-sutun"><div class="sol-liste" id="ar-kat"></div><div class="icerik" id="ar-sonuc"><div class="bos-ekran"><h3>${t('u.ar.bosBaslik')}</h3><p>${t('u.ar.bosMetin')}</p></div></div></div>`;
    const $ = (s) => govde.querySelector(s), sonuc = $('#ar-sonuc');
    const gruplar = {}; for (const d of DERIN_GOK) (gruplar[d.grup] ??= []).push(d);
    $('#ar-kat').innerHTML = Object.entries(gruplar).map(([g, l]) => `<h4>${t(`grup.${g}`)}</h4>${l.map((d) => `<button type="button" data-c="${esc(d.simbad)}"><b>${esc(yerelAlan(d, 'ad'))}</b><small>${esc(d.id)} · ${esc(yerelAlan(d, 'uzaklik').split('(')[0])}</small></button>`).join('')}`).join('');
    govde.addEventListener('click', (e) => { const b = e.target.closest('[data-c]'); if (b) { $('#ar-q').value = b.dataset.c; ara(); } });
    $('#ar-ara').onclick = ara; $('#ar-q').onkeydown = (e) => { if (e.key === 'Enter') ara(); };
    async function ara() {
      const q = $('#ar-q').value.trim(); if (!q) return;
      sonuc.innerHTML = yukleniyor(t('u.ar.sorgulaniyor', { q }));
      try {
        const j = await api(`/api/gok/simbad?ad=${encodeURIComponent(q)}`);
        if (!j.bulundu) { sonuc.innerHTML = `<div class="bos-ekran"><h3>${t('u.ar.bulunamadi')}</h3><p>${t('u.ar.bulunamadiMetin', { q: esc(q) })}</p></div>`; return; }
        const n = j.nesne, kat = katalogEsle(q, n.adlar), u = ufuk(n.ra, n.dec), uz = n.plx_value > 0 ? t('u.ortak.uzaklikPc', { pc: sayi(1000 / n.plx_value, 1), iy: sayi((1000 / n.plx_value) * 3.2616, 0) }) : null;
        const temizId = n.main_id.replace(/\s+/g, ' ');
        sonuc.innerHTML = `${kaynakSatiri(j)}<h2 class="baslik">${esc(n.adlar[0] ?? n.main_id)}</h2><p class="alt-baslik">${esc(temizId)} · ${esc(n.tur_aciklama ?? n.otype)}</p>
          <div class="kv-izgara">${satir(t('u.ortak.raIcrs'), G.saatAcisi(n.ra))}${satir(t('u.ortak.dekIcrs'), G.derece(n.dec))}${n.vmag != null ? satir(t('u.ortak.vKadir'), sayi(n.vmag, 2)) : ''}${n.bmag != null && n.vmag != null ? satir('B−V', sayi(n.bmag - n.vmag, 2)) : ''}
          ${n.sp_type ? satir(t('u.ortak.tayf'), esc(n.sp_type)) : ''}${n.morph_type ? satir(t('u.ar.morfoloji'), esc(n.morph_type)) : ''}${uz ? satir(t('u.ortak.uzaklikParalaks'), uz) : ''}${n.rvz_radvel != null ? satir(t('u.ortak.radyalHiz'), `${sayi(n.rvz_radvel, 1)} km/s`) : ''}
          ${n.galdim_majaxis ? satir(t('u.ortak.gorunurBoyut'), `${sayi(n.galdim_majaxis, 1)}′ × ${sayi(n.galdim_minaxis, 1)}′`) : ''}${satir(t('u.ar.yayinSayisi'), sayi(n.nbref, 0))}</div>
          <h3>${t('u.ar.gorunurluk')} ${rozet('hesap', konumAdi())}</h3><p>${ufukMetni({ alt: u.altGorunur, az: u.az })}<br><small>${gorunurluk(n.ra, n.dec)}</small></p>
          ${kat ? `<h3>${t('u.ar.ofisKatalogu')}</h3><p>${esc(yerelAlan(kat, 'aciklama'))}</p><small>${t('u.ortak.uzaklik')}: ${esc(yerelAlan(kat, 'uzaklik'))} — ${esc(kat.kaynak)}${kat.bibcode ? ` · <a href="${adsBaglantisi(kat.bibcode)}" target="_blank" rel="noopener">ADS</a>` : ''}</small>` : ''}
          <h3>${t('u.ar.digerAdlar')}</h3><div class="cipler-kucuk">${n.adlar.map((a) => `<span>${esc(a)}</span>`).join('')}</div>
          <div class="dugmeler"><button type="button" class="birincil" id="ar-tel">${t('u.ar.teleskop')}</button><button type="button" id="ar-mast">${t('u.ar.mast')}</button><button type="button" id="ar-gaia">${t('u.ar.gaia')}</button><button type="button" id="ar-not">${t('u.ortak.notaKaydet')}</button>
          <a class="dugme" target="_blank" rel="noopener" href="https://ui.adsabs.harvard.edu/search/q=${encodeURIComponent(`object:"${temizId}"`)}">${t('u.ar.ads')} ↗</a></div><div id="ar-ek"></div>`;
        ilerleme('arama', { hedef: kat?.id ?? null });
        $('#ar-tel').onclick = () => { if (kat) OFIS.gozlemAc({ hedef: kat.id }); else if (u.altGorunur > 5) { TELESKOP.takip = null; teleskopYonelt(u.az, u.altGorunur); OFIS.bildirim(t('u.ar.teleskopDonuyor', { ad: temizId })); } else OFIS.bildirim(t('u.ortak.ufukAltindaBildirim')); };
        notaKaydetDugmesi($('#ar-not'), () => `SIMBAD: ${n.adlar[0] ?? n.main_id}`, () => [`${t('u.ar.nesne')}: ${temizId} (${n.tur_aciklama ?? n.otype})`, `RA ${G.saatAcisi(n.ra)}, Dec ${G.derece(n.dec)} (ICRS J2000)`, n.vmag != null ? `V = ${n.vmag}` : null, n.sp_type ? `${t('u.ortak.tayf')}: ${n.sp_type}` : null, uz ? `${t('u.ortak.uzaklik')}: ${uz}` : null, `${t('u.ar.yayinSayisi')}: ${n.nbref}`, `${t('u.ar.gorunurluk')}: ${gorunurluk(n.ra, n.dec)}`].filter(Boolean).join('\n'), () => `SIMBAD (${j.ayna}), ${new Date().toISOString().slice(0, 10)}`);
        $('#ar-mast').onclick = async () => {
          const ek = $('#ar-ek'); ek.innerHTML = yukleniyor(t('u.ar.mastSorgu'));
          try { const m = await api(`/api/gok/mast?ra=${n.ra}&dec=${n.dec}&r=0.02`); ek.innerHTML = `<h3>${t('u.ar.mastBaslik')}</h3>${kaynakSatiri(m)}<p>${t('u.ar.mastToplam', { n: sayi(m.toplam, 0) })} ${t('u.ar.mastNot')}</p><div class="cipler-kucuk">${Object.entries(m.koleksiyon).sort((a, b) => b[1] - a[1]).map(([k, v]) => `<span>${esc(k)}: ${v}</span>`).join('')}</div>${m.ornek.length ? `<table class="tablo"><thead><tr><th>${t('u.ar.gorev')}</th><th>${t('u.ar.alet')}</th><th>${t('u.ar.hedef')}</th><th>${t('u.ar.filtre')}</th><th>${t('u.ar.pozlama')}</th></tr></thead><tbody>${m.ornek.map((o) => `<tr><td>${esc(o.koleksiyon)}</td><td>${esc(o.alet)}</td><td>${esc(o.hedef)}</td><td>${esc(o.filtre)}</td><td>${sayi(o.pozlama, 0)}</td></tr>`).join('')}</tbody></table>` : ''}`; }
          catch (e) { ek.innerHTML = hataKutusu(e); }
        };
        $('#ar-gaia').onclick = async () => {
          const ek = $('#ar-ek'); ek.innerHTML = yukleniyor(t('u.ar.gaiaSorgu'));
          try { const m = await api(`/api/gok/gaia?ra=${n.ra}&dec=${n.dec}&r=0.01&limit=8`); ek.innerHTML = `<h3>${t('u.ar.gaiaBaslik')}</h3>${kaynakSatiri(m)}<small>${t('u.ortak.gaiaNot')}</small>${m.kaynaklar.length ? `<table class="tablo"><thead><tr><th>source_id</th><th>G</th><th>BP−RP</th><th>${t('u.ortak.paralaksMas')}</th><th>${t('u.ortak.uzaklik')}</th><th>T<sub>eff</sub> (K)</th></tr></thead><tbody>${m.kaynaklar.map((k) => `<tr><td>${k.source_id}</td><td>${sayi(k.phot_g_mean_mag, 2)}</td><td>${sayi(k.bp_rp, 2)}</td><td>${sayi(k.parallax, 3)} ± ${sayi(k.parallax_error, 3)}</td><td>${k.parallax > 0 ? `${sayi(1000 / k.parallax, 0)} pc` : '—'}</td><td>${sayi(k.teff_gspphot, 0)}</td></tr>`).join('')}</tbody></table>` : `<p>${t('u.ar.gaiaYok')}</p>`}`; }
          catch (e) { ek.innerHTML = hataKutusu(e); }
        };
      } catch (e) { sonuc.innerHTML = hataKutusu(e); }
    }
    const guncelle = (a) => { if (a?.q) { $('#ar-q').value = a.q; ara(); } };
    guncelle(arg);
    return { guncelle };
  },
};

// 2. Yıldız Kataloğu — SIMBAD parlak yıldızlar, gökyüzü haritası
const katalog = {
  id: 'katalog', renk: '#c9a227', boyut: [960, 640],
  ikon: '<path d="M12 3l2.6 5.6 6 .7-4.5 4.1 1.2 6L12 16.4 6.7 19.4l1.2-6L3.4 9.3l6-.7z"/>',
  olustur(govde) {
    govde.innerHTML = `<div class="app-arac"><input id="yk-f" type="search" placeholder="${t('u.yk.filtre')}"><label class="onay"><input type="checkbox" id="yk-gor"> ${t('u.yk.yalnizUstte')}</label><span id="yk-kaynak"></span></div>
      <div class="iki-sutun genis"><div class="tablo-kap" id="yk-tablo"></div><div class="icerik dar" id="yk-detay"><div class="bos-ekran"><p>${t('u.yk.secin')}</p></div></div></div>
      <div class="harita-kap" id="yk-harita" hidden><canvas id="yk-tuval"></canvas><div class="harita-not"></div></div>`;
    const $ = (s) => govde.querySelector(s);
    let sirala = 'v', ters = false, secili = null;
    const sec = sekmeler(govde, [['liste', t('u.yk.katalog')], ['harita', t('u.yk.harita')]], (id) => { $('#yk-harita').hidden = id !== 'harita'; govde.querySelector('.iki-sutun').hidden = id === 'harita'; govde.querySelector('.app-arac').hidden = id === 'harita'; if (id === 'harita') harita(); });
    const listele = () => {
      const f = $('#yk-f').value.trim().toLocaleLowerCase(dil()), gor = $('#yk-gor').checked, z = simdi();
      $('#yk-kaynak').innerHTML = YILDIZ.gercek ? kaynakSatiri(YILDIZ.kaynak) : YILDIZ.hata ? `${rozet('hata')} ${t('u.yk.yedek')}` : t('u.yk.yukleniyor');
      let l = YILDIZ.liste.map((y) => ({ ...y, u: ufuk(y.ra, y.dec, z) }));
      if (f) l = l.filter((y) => `${y.ad ?? ''} ${y.id} ${y.sp ?? ''}`.toLocaleLowerCase(dil()).includes(f));
      if (gor) l = l.filter((y) => y.u.altGorunur > 0);
      const anahtar = { ad: (y) => y.ad ?? `~${y.id}`, v: (y) => y.v, bv: (y) => y.bv ?? 99, plx: (y) => (y.plx > 0 ? 1000 / y.plx : 1e9), alt: (y) => -y.u.altGorunur }[sirala];
      l.sort((a, b) => { const x = anahtar(a), y = anahtar(b); return (typeof x === 'string' ? siralaB(x, y) : x < y ? -1 : x > y ? 1 : 0) * (ters ? -1 : 1); });
      $('#yk-tablo').innerHTML = `<table class="tablo secilebilir"><thead><tr>${[['ad', t('u.yk.ad')], ['', 'SIMBAD'], ['v', 'V'], ['bv', 'B−V'], ['', t('u.ortak.tayf')], ['plx', t('u.yk.uzaklikIy')], ['alt', t('u.ortak.yukseklik')]].map(([k, a]) => `<th${k ? ` data-k="${k}" class="sirali${sirala === k ? ' aktif' : ''}"` : ''}>${a}</th>`).join('')}</tr></thead><tbody>${l.slice(0, 400).map((y) => `<tr data-id="${esc(y.id)}"${secili === y.id ? ' class="secili"' : ''}><td>${esc(y.ad ?? '')}</td><td>${esc(y.id)}</td><td>${sayi(y.v, 2)}</td><td>${sayi(y.bv, 2)}</td><td>${esc(y.sp ?? '')}</td><td>${y.plx > 0 ? sayi((1000 / y.plx) * 3.2616, 0) : '—'}</td><td>${y.u.altGorunur > 0 ? `${sayi(y.u.altGorunur, 0)}°` : `<span class="soluk">${t('u.yk.ufukAlti')}</span>`}</td></tr>`).join('')}</tbody></table><small class="tablo-alt">${t(l.length > 400 ? 'u.yk.sayiIlk' : 'u.yk.sayi', { n: l.length })}</small>`;
    };
    $('#yk-tablo').addEventListener('click', (e) => {
      const th = e.target.closest('th[data-k]'); if (th) { if (sirala === th.dataset.k) ters = !ters; else { sirala = th.dataset.k; ters = false; } listele(); return; }
      const tr = e.target.closest('tr[data-id]'); if (tr) { secili = tr.dataset.id; listele(); detay(YILDIZ.liste.find((y) => y.id === secili)); }
    });
    $('#yk-f').oninput = listele; $('#yk-gor').onchange = listele;
    async function detay(y) {
      const u = ufuk(y.ra, y.dec), el = $('#yk-detay');
      el.innerHTML = `<h2 class="baslik">${esc(y.ad ?? y.id)}</h2><p class="alt-baslik">${esc(y.id)}${y.sp ? ` · ${esc(y.sp)}` : ''}</p>
        <div class="kv-izgara tek">${satir('RA', G.saatAcisi(y.ra))}${satir('Dec', G.derece(y.dec))}${satir('V', sayi(y.v, 2))}${satir('B−V', sayi(y.bv, 2))}${y.plx > 0 ? satir(t('u.ortak.paralaks'), `${sayi(y.plx, 2)} mas`) + satir(t('u.ortak.uzaklik'), t('u.ortak.uzaklikPc', { pc: sayi(1000 / y.plx, 1), iy: sayi((1000 / y.plx) * 3.2616, 1) })) + satir(t('u.yk.mutlakKadir'), sayi(y.v + 5 + 5 * Math.log10(y.plx / 1000), 2)) : ''}${satir(t('u.yk.suAn'), ufukMetni({ alt: u.altGorunur, az: u.az }))}</div>
        <small>${gorunurluk(y.ra, y.dec)}</small>
        <div class="dugmeler"><button type="button" class="birincil" id="yk-tel">${t('u.ortak.teleskoplaGozle')}</button><button type="button" id="yk-gaia">Gaia DR3</button><button type="button" id="yk-not">${t('u.ortak.notaKaydet')}</button></div><div id="yk-ek"></div>`;
      el.querySelector('#yk-tel').onclick = () => OFIS.gozlemAc({ hedef: `*:${y.id}` });
      notaKaydetDugmesi(el.querySelector('#yk-not'), () => `${t('u.yk.yildiz')}: ${y.ad ?? y.id}`, () => `${y.id}\nRA ${G.saatAcisi(y.ra)}, Dec ${G.derece(y.dec)}\nV = ${y.v}, B−V = ${y.bv ?? '—'}, ${t('u.ortak.tayf')} ${y.sp ?? '—'}\n${t('u.ortak.paralaks')} ${y.plx ?? '—'} mas`, () => t('u.yk.kaynakNot'));
      el.querySelector('#yk-gaia').onclick = async () => {
        const ek = el.querySelector('#yk-ek'); ek.innerHTML = yukleniyor(t('u.ar.gaiaSorgu'));
        try { const m = await api(`/api/gok/gaia?ra=${y.ra}&dec=${y.dec}&r=0.004&limit=3`); const k = m.kaynaklar[0];
          ek.innerHTML = `${kaynakSatiri(m)}${k ? `<div class="kv-izgara tek">${satir('Gaia DR3', k.source_id)}${satir('G', sayi(k.phot_g_mean_mag, 3))}${satir('BP−RP', sayi(k.bp_rp, 3))}${satir(t('u.ortak.paralaks'), `${sayi(k.parallax, 3)} ± ${sayi(k.parallax_error, 3)} mas`)}${satir(t('u.yk.ozHareket'), `${sayi(k.pmra, 1)}, ${sayi(k.pmdec, 1)} mas/yr`)}${k.radial_velocity != null ? satir(t('u.ortak.radyalHiz'), `${sayi(k.radial_velocity, 1)} km/s`) : ''}</div>` : `<p>${t('u.yk.gaiaEslesmeYok')}</p>`}<small>${t('u.ortak.gaiaNot')}</small>`; }
        catch (e) { ek.innerHTML = hataKutusu(e); }
      };
    }
    function harita() {
      const tv = $('#yk-tuval'), w = tv.clientWidth, h = tv.clientHeight, dpr = Math.min(2, devicePixelRatio || 1);
      if (w < 80 || h < 80) return; // sekme gizliyken boyut sıfırdır
      tv.width = w * dpr; tv.height = h * dpr; const g = tv.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0);
      const z = simdi(), cx = w / 2, cy = h / 2, R = Math.min(w, h) / 2 - 24, s = sistem(z), k = G.karanlik(s.gunes.altGorunur);
      g.fillStyle = k.seviye >= 3 ? '#050914' : k.seviye >= 1 ? '#12203d' : '#2c4f80'; g.fillRect(0, 0, w, h);
      g.fillStyle = k.seviye >= 3 ? '#0b1226' : '#1b2d52'; g.beginPath(); g.arc(cx, cy, R, 0, Math.PI * 2); g.fill();
      g.strokeStyle = 'rgba(150,170,210,.25)'; for (const a of [30, 60]) { g.beginPath(); g.arc(cx, cy, R * (1 - a / 90), 0, Math.PI * 2); g.stroke(); }
      // Azimut: kuzey yukarı, doğu solda (gökyüzüne bakarken)
      const P = (alt, az) => { const r = R * (1 - alt / 90); return [cx - r * Math.sin(az * D), cy - r * Math.cos(az * D)]; };
      g.fillStyle = '#9fb3d9'; g.font = '12px system-ui'; g.textAlign = 'center';
      for (const a of [0, 90, 180, 270]) { const [x, y] = P(-6, a); g.fillText(yon(a), x, y + 4); }
      for (const y of YILDIZ.liste) {
        const u = ufuk(y.ra, y.dec, z); if (u.altGorunur < 0) continue;
        const [x, yy] = P(u.altGorunur, u.az), r = Math.max(0.6, 3.2 - y.v * 0.7), [cr, cg, cb] = G.yildizRengi(y.bv);
        g.fillStyle = `rgb(${cr},${cg},${cb})`; g.beginPath(); g.arc(x, yy, r, 0, Math.PI * 2); g.fill();
        if (y.ad && y.v < 1.6) { g.fillStyle = 'rgba(190,205,235,.75)'; g.font = '10.5px system-ui'; g.fillText(y.ad, x, yy - r - 4); }
      }
      for (const id of G.SISTEM_IDLERI) {
        const b = s[id]; if (b.altGorunur < 0) continue; const [x, y] = P(b.altGorunur, b.az);
        g.fillStyle = id === 'gunes' ? '#ffcf4a' : id === 'ay' ? '#f2f0e6' : '#ffb36b'; g.beginPath(); g.arc(x, y, id === 'ay' || id === 'gunes' ? 7 : 4, 0, Math.PI * 2); g.fill();
        g.fillStyle = '#ffd8a8'; g.font = '11px system-ui'; g.fillText(t(`gok.${id}`), x, y + 16);
      }
      $('#yk-harita .harita-not').innerHTML = `${esc(z.toLocaleString(document.documentElement.lang === 'en' ? 'en-GB' : 'tr-TR'))} · ${esc(konumAdi())} · ${t(`karanlik.${k.seviye}`)}<br>${rozet('hesap', 'gokbilim.js')} ${YILDIZ.gercek ? rozet('gercek', 'SIMBAD V<4.5') : rozet('sim', t('u.yk.yedekListe'))}`;
    }
    const kapat1 = dinle('yildizlar', listele), boyut = () => { if (!$('#yk-harita').hidden) harita(); };
    addEventListener('ms:boyut', boyut);
    yildizlariYukle(); listele(); sec('liste');
    const zam = setInterval(() => { if (!$('#yk-harita').hidden) harita(); }, 30000);
    return { boyut, kapat: () => { kapat1(); clearInterval(zam); removeEventListener('ms:boyut', boyut); } };
  },
};

// 3. Gezegen Gezgini — hesaplanmış efemeris, JPL Horizons doğrulaması, ötegezegenler
const gezegen = {
  id: 'gezegen', renk: '#e0742b', boyut: [980, 660],
  ikon: '<circle cx="12" cy="12" r="5"/><ellipse cx="12" cy="12" rx="10" ry="3.2" transform="rotate(-20 12 12)"/>',
  olustur(govde, arg) {
    govde.innerHTML = `<div class="iki-sutun" id="gz-gs"><div class="sol-liste" id="gp-liste"></div><div class="icerik" id="gp-detay"></div></div>
      <div id="gz-exo" hidden><div class="app-arac"><input id="ex-q" type="search" placeholder="${t('u.gp.exoYerTutucu')}"><button type="button" id="ex-ara" class="birincil">${t('u.gp.arsivdeAra')}</button><button type="button" id="ex-yeni">${t('u.gp.sonKesifler')}</button></div><div id="ex-sonuc" class="icerik"></div></div>`;
    const $ = (s) => govde.querySelector(s);
    let secili = arg?.hedef ?? 'jupiter';
    const sec = sekmeler(govde, [['gs', t('u.gp.gunesSistemi')], ['exo', t('u.gp.otegezegenler')]], (id) => { $('#gz-gs').hidden = id !== 'gs'; $('#gz-exo').hidden = id !== 'exo'; if (id === 'exo' && !$('#ex-sonuc').innerHTML) exo('yeni'); });
    const liste = () => {
      const s = sistem();
      $('#gp-liste').innerHTML = `<h4>${t('u.gp.suAn', { saat: saat(simdi()) })}</h4>${G.SISTEM_IDLERI.map((id) => { const b = s[id]; return `<button type="button" data-id="${id}"${id === secili ? ' class="aktif"' : ''}><b>${t(`gok.${id}`)}</b><small>${b.altGorunur > 0 ? `${sayi(b.altGorunur, 0)}° · ${yon(b.az)}` : t('u.yk.ufukAlti')} · ${t('u.gp.kadirKisa', { m: sayi(b.kadir, 1) })}</small></button>`; }).join('')}`;
    };
    $('#gp-liste').onclick = (e) => { const b = e.target.closest('[data-id]'); if (b) { secili = b.dataset.id; liste(); detay(); } };
    function detay() {
      const z = simdi(), s = sistem(z), b = s[secili], f = G.GEZEGEN_FIZIK[secili], ad = t(`gok.${secili}`);
      const db = G.dogusBatis(z, KONUM, (x) => { const y = G.gunesSistemi(x, KONUM)[secili]; return { alt: y.altGorunur }; }, secili === 'gunes' || secili === 'ay' ? -0.833 : -0.5667);
      ilerleme('gezegen', { hedef: secili });
      $('#gp-detay').innerHTML = `<div class="kaynak-satir">${rozet('hesap', t('u.gp.yontem'))}</div><h2 class="baslik">${esc(ad)}</h2>
        <div class="kv-izgara">${satir(t('u.gp.yukAz'), `${sayi(b.altGorunur, 1)}° / ${sayi(b.az, 1)}° ${yon(b.az)}`)}${satir(t('u.gp.raDekTarih'), `${G.saatAcisi(b.ra, 0)} / ${G.derece(b.dec)}`)}
        ${satir(t('u.ortak.uzaklik'), b.uzaklikKm ? `${sayi(b.uzaklikKm, 0)} km` : `${sayi(b.uzaklikAU, 4)} ${t('u.ortak.ab')}`)}${satir(t('u.ortak.acisalCap'), G.acisalBoyut(b.cap))}${satir(t('u.ortak.parlaklik'), t('u.gp.kadirYaklasik', { m: sayi(b.kadir, 2) }))}
        ${b.aydinlik != null && secili !== 'gunes' ? satir(t('u.ortak.aydinlanma'), `%${sayi(b.aydinlik * 100, 1)}`) : ''}${b.elongasyon != null ? satir(t('u.gp.elongasyon'), `${sayi(b.elongasyon, 1)}°`) : ''}${b.halkaEgimi != null ? satir(t('u.gp.halkaEgimi'), `${sayi(b.halkaEgimi, 2)}°`) : ''}
        ${satir(t('u.gp.dogusBatis'), `${saat(db.dogus)} / ${saat(db.batis)}`)}${satir(t('u.gp.enYuksek'), `${saat(db.gecis)} · ${sayi(db.enYuksek, 0)}°`)}</div>
        ${f ? `<h3>${t('u.gp.fiziksel')} ${rozet('gercek', 'NASA Planetary Fact Sheet')}</h3><div class="kv-izgara">${satir(t('u.gp.ekvatorCapi'), `${sayi(f.cap, 0)} km`)}${satir(t('u.gp.kutle'), `${sayi(f.kutle, 3)} × 10²⁴ kg`)}${satir(t('u.gp.yogunluk'), `${sayi(f.yogunluk, 0)} kg/m³`)}${f.yorunge ? satir(t('u.ortak.yorungeDonemi'), t('u.gp.gun', { n: sayi(f.yorunge, 1) })) : ''}${satir(t('u.gp.donmeDonemi'), `${t('u.gp.saat', { n: sayi(Math.abs(f.donme), 1) })}${f.donme < 0 ? ` (${t('u.gp.tersYon')})` : ''}`)}${satir(t('u.gp.sicaklik'), `${f.sicaklik} °C`)}</div>` : ''}
        ${secili === 'jupiter' ? `<h3>${t('u.gp.galile')} ${rozet('hesap', 'Meeus 44')}</h3><canvas class="uydu-tuval" id="gp-uydu"></canvas><small>${t('u.gp.galileNot')}</small>` : ''}
        ${secili === 'gunes' ? `<div class="uyari-kutu">${t('u.ortak.gunesUyari')}</div>` : ''}
        <div class="dugmeler"><button type="button" class="birincil" id="gp-gozle">${t('u.ortak.teleskoplaGozle')}</button><button type="button" id="gp-jpl">${t('u.gp.jplDogrula')}</button><button type="button" id="gp-not">${t('u.ortak.notaKaydet')}</button></div><div id="gp-ek"></div>`;
      $('#gp-gozle').onclick = () => OFIS.gozlemAc({ hedef: secili, tip: secili === 'gunes' ? 'gunes' : 'ana' });
      notaKaydetDugmesi($('#gp-not'), () => `${ad} — ${z.toLocaleDateString(document.documentElement.lang === 'en' ? 'en-GB' : 'tr-TR')}`, () => `${ad} (${z.toISOString()})\n${t('u.ortak.yukseklik')} ${sayi(b.altGorunur, 2)}°, ${t('u.ortak.azimut')} ${sayi(b.az, 2)}°\n${t('u.ortak.uzaklik')} ${b.uzaklikKm ? `${sayi(b.uzaklikKm, 0)} km` : `${sayi(b.uzaklikAU, 4)} ${t('u.ortak.ab')}`}, ${t('u.ortak.acisalCap')} ${G.acisalBoyut(b.cap)}\n${secili === 'jupiter' ? `${t('u.gp.galileNotSatir')}: ${G.galileUydulari(G.julyenGunu(z)).map((u) => `${u.ad} ${u.X.toFixed(1)}`).join(', ')}\n` : ''}`, () => t('u.gp.yontem'));
      $('#gp-jpl').onclick = async () => {
        const ek = $('#gp-ek'); ek.innerHTML = yukleniyor(t('u.gp.jplSorgu'));
        try {
          const j = await api(`/api/gok/horizons?hedef=${secili}&zaman=${encodeURIComponent(z.toISOString())}`), x = G.gunesSistemi(new Date(j.zaman), KONUM)[secili];
          const fark = Math.hypot(((x.az - j.az + 540) % 360 - 180) * Math.cos(j.alt * D), x.altGorunur - j.alt) * 60;
          ek.innerHTML = `<h3>${t('u.gp.dogrulama')}</h3>${rozet('gercek', 'NASA JPL Horizons')}<table class="tablo"><thead><tr><th></th><th>${t('u.gp.ofisHesabi')}</th><th>JPL Horizons</th></tr></thead><tbody>
            <tr><td>${t('u.ortak.yukseklik')}</td><td>${sayi(x.altGorunur, 3)}°</td><td>${sayi(j.alt, 3)}°</td></tr><tr><td>${t('u.ortak.azimut')}</td><td>${sayi(x.az, 3)}°</td><td>${sayi(j.az, 3)}°</td></tr>
            <tr><td>${t('u.ortak.kadir')}</td><td>${sayi(x.kadir, 2)}</td><td>${sayi(j.kadir, 2)}</td></tr><tr><td>${t('u.ortak.acisalCap')}</td><td>${sayi(x.cap, 2)}″</td><td>${sayi(j.acisalCap, 2)}″</td></tr></tbody></table>
            <p>${t('u.gp.konumFarki')}: <b>${sayi(fark, 2)}′</b> (${t(fark < 30 ? 'u.gp.yeterli' : 'u.gp.buyuk')}).</p><small>${t('u.gp.cerceve')} ${tarihSaat(j.zaman)} UTC.</small>`;
        } catch (e) { ek.innerHTML = hataKutusu(e); }
      };
      if (secili === 'jupiter') uydular($('#gp-uydu'), z);
    }
    function uydular(tv, z) {
      const w = tv.clientWidth || 560, h = 110, dpr = Math.min(2, devicePixelRatio || 1); tv.width = w * dpr; tv.height = h * dpr; const g = tv.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0);
      g.fillStyle = '#05070d'; g.fillRect(0, 0, w, h); const cx = w / 2, cy = h / 2, r = 7, k = (w / 2 - 20) / 28;
      g.fillStyle = '#e8d6b0'; g.beginPath(); g.arc(cx, cy, r, 0, Math.PI * 2); g.fill();
      for (const u of G.galileUydulari(G.julyenGunu(z))) { const x = cx + u.X * k, y = cy - u.Y * k; if (!u.onde && Math.abs(u.X) < 1) continue; g.fillStyle = '#fff'; g.beginPath(); g.arc(x, y, 2.2, 0, Math.PI * 2); g.fill(); g.fillStyle = '#9fb3d9'; g.font = '11px system-ui'; g.textAlign = 'center'; g.fillText(u.ad, x, y + 16); }
    }
    async function exo(mod) {
      const el = $('#ex-sonuc'), q = $('#ex-q').value.trim();
      if (mod === 'ara' && !q) return;
      el.innerHTML = yukleniyor(t('u.gp.exoSorgu'));
      try {
        const j = await api(`/api/gok/otegezegen?mod=${mod}&q=${encodeURIComponent(q)}`);
        ilerleme('otegezegen', {});
        const yil = new Date().getUTCFullYear();
        el.innerHTML = `${kaynakSatiri(j)}<p>${mod === 'yeni' ? t('u.gp.exoYeniNot', { y1: yil - 1, y2: yil }) : t('u.gp.exoSonuc', { q: esc(q), n: j.gezegenler.length })} · ${t('u.gp.tablo')}: ${esc(j.tablo)}</p>
          <table class="tablo secilebilir"><thead><tr><th>${t('u.gp.gezegen')}</th><th>${t('u.yk.yildiz')}</th><th>${t('u.gp.yontemSut')}</th><th>${t('u.gp.yil')}</th><th>${t('u.gp.donemGun')}</th><th>${t('u.gp.yaricapRe')}</th><th>${t('u.gp.kutleMe')}</th><th>T<sub>eq</sub> (K)</th><th>${t('u.gp.uzaklikPc')}</th></tr></thead>
          <tbody>${j.gezegenler.map((p, i) => `<tr data-i="${i}"><td>${esc(p.pl_name)}</td><td>${esc(p.hostname)}</td><td>${esc(p.discoverymethod)}</td><td>${p.disc_year}</td><td>${sayi(p.pl_orbper, 3)}</td><td>${sayi(p.pl_rade, 2)}</td><td>${sayi(p.pl_bmasse, 2)}</td><td>${sayi(p.pl_eqt, 0)}</td><td>${sayi(p.sy_dist, 1)}</td></tr>`).join('')}</tbody></table><div id="ex-detay"></div>`;
        el.querySelector('tbody').onclick = (e) => {
          const tr = e.target.closest('tr'); if (!tr) return; const p = j.gezegenler[tr.dataset.i];
          el.querySelector('#ex-detay').innerHTML = `<div class="kart"><h3>${esc(p.pl_name)}</h3><p>${t('u.gp.exoAciklama', { yildiz: esc(p.hostname), yontem: esc(p.discoverymethod), yil: p.disc_year, tesis: esc(p.disc_facility) })}</p><div class="dugmeler"><button type="button" class="birincil" id="ex-not">${t('u.ortak.notaKaydet')}</button><a class="dugme" target="_blank" rel="noopener" href="https://exoplanetarchive.ipac.caltech.edu/overview/${encodeURIComponent(p.hostname)}">${t('u.gp.arsivSayfasi')} ↗</a></div></div>`;
          notaKaydetDugmesi(el.querySelector('#ex-not'), () => `${t('u.gp.otegezegen')}: ${p.pl_name}`, () => `${p.pl_name} — ${p.hostname}\n${t('u.gp.yontemSut')}: ${p.discoverymethod} (${p.disc_year}, ${p.disc_facility})\nP = ${p.pl_orbper ?? '—'} d, R = ${p.pl_rade ?? '—'} R⊕, M = ${p.pl_bmasse ?? '—'} M⊕\nTeq = ${p.pl_eqt ?? '—'} K, d = ${p.sy_dist ?? '—'} pc`, () => 'NASA Exoplanet Archive, pscomppars');
        };
      } catch (e) { el.innerHTML = hataKutusu(e); }
    }
    $('#ex-ara').onclick = () => exo('ara'); $('#ex-yeni').onclick = () => exo('yeni'); $('#ex-q').onkeydown = (e) => { if (e.key === 'Enter') exo('ara'); };
    liste(); detay(); sec(arg?.sekme ?? 'gs');
    const zam = setInterval(liste, 60000);
    return { guncelle: (a) => { if (a?.hedef) { secili = a.hedef; liste(); detay(); sec('gs'); } if (a?.sekme) sec(a.sekme); }, kapat: () => clearInterval(zam) };
  },
};

// 4. NASA Gezgini — APOD ve NASA Görsel Kütüphanesi
const nasa = {
  id: 'nasa', renk: '#d1453b', boyut: [980, 660],
  ikon: '<circle cx="12" cy="12" r="9"/><path d="M4 15c5-1 11-5 16-10M8 9.5l1 1M14 14l1 1"/>',
  olustur(govde, arg) {
    govde.innerHTML = `<div id="ns-apod" class="icerik"></div><div id="ns-ara" hidden><div class="app-arac"><input id="ns-q" type="search" placeholder="${t('u.ns.yerTutucu')}"><button type="button" class="birincil" id="ns-git">${t('u.ns.ara')}</button></div><div id="ns-sonuc" class="icerik"></div></div>`;
    const $ = (s) => govde.querySelector(s);
    const sec = sekmeler(govde, [['apod', t('u.ns.apod')], ['ara', t('u.ns.kutuphane')]], (id) => { $('#ns-apod').hidden = id !== 'apod'; $('#ns-ara').hidden = id !== 'ara'; });
    const bugun = new Date().toISOString().slice(0, 10);
    async function apod(tarih = '') {
      const el = $('#ns-apod'); el.innerHTML = yukleniyor(t('u.ns.apodAliniyor'));
      try {
        const j = await api(`/api/gok/apod${tarih ? `?tarih=${tarih}` : ''}`), a = j.apod;
        el.innerHTML = `<div class="app-arac"><input type="date" id="ns-t" value="${esc(a.tarih)}" max="${bugun}" min="1995-06-16"><span>${kaynakSatiri(j)}</span>${j.anahtar === 'DEMO_KEY' ? `<small class="soluk">${t('u.ns.demoAnahtar')}</small>` : ''}</div>
          <h2 class="baslik">${esc(a.baslik)}</h2><p class="alt-baslik">${esc(a.tarih)}${a.telif ? ` · © ${esc(a.telif)}` : ''}</p>
          ${a.tur === 'image' ? `<img class="apod-gorsel" src="${esc(a.url)}" alt="${esc(a.baslik)}">` : a.kucuk ? `<a href="${esc(a.url)}" target="_blank" rel="noopener"><img class="apod-gorsel" src="${esc(a.kucuk)}" alt="${esc(a.baslik)}"></a>` : `<p><a href="${esc(a.url)}" target="_blank" rel="noopener">${t('u.ns.videoAc')} ↗</a></p>`}
          <p>${esc(a.aciklama)}</p><small class="soluk">${t('u.ns.ozgunDil')}</small><div class="dugmeler"><button type="button" id="ns-not">${t('u.ortak.notaKaydet')}</button></div>`;
        $('#ns-t').onchange = (e) => apod(e.target.value);
        notaKaydetDugmesi($('#ns-not'), () => `APOD ${a.tarih}: ${a.baslik}`, () => a.aciklama, () => `NASA APOD ${a.url}`);
      } catch (e) {
        el.innerHTML = `${hataKutusu(e)}<p>${t('u.ns.apodYok')}</p><div class="app-arac"><input type="date" id="ns-t" max="${bugun}" min="1995-06-16"><button type="button" id="ns-tekrar">${t('u.ns.tekrar')}</button></div>`;
        $('#ns-tekrar').onclick = () => apod($('#ns-t').value); $('#ns-t').onchange = (ev) => apod(ev.target.value);
      }
    }
    async function ara(q) {
      if (!q) return; $('#ns-q').value = q;
      const el = $('#ns-sonuc'); el.innerHTML = yukleniyor(t('u.ns.araniyor'));
      try {
        const j = await api(`/api/gok/nasa-gorsel?q=${encodeURIComponent(q)}`);
        ilerleme('nasa', { hedef: q.toLowerCase() });
        el.innerHTML = `${kaynakSatiri(j)}<p>${t('u.ns.sonucSayisi', { toplam: sayi(j.toplam, 0), n: j.ogeler.length })}</p><div class="gorsel-izgara">${j.ogeler.map((o, i) => `<button type="button" data-i="${i}"><img loading="lazy" src="${esc(o.kucuk)}" alt=""><span>${esc(o.baslik)}</span><small>${esc(o.merkez ?? '')} · ${esc((o.tarih ?? '').slice(0, 10))}</small></button>`).join('')}</div><div id="ns-detay"></div>`;
        el.querySelector('.gorsel-izgara').onclick = (e) => {
          const b = e.target.closest('[data-i]'); if (!b) return; const o = j.ogeler[b.dataset.i];
          const d = el.querySelector('#ns-detay');
          d.innerHTML = `<div class="kart yatay"><img src="${esc(o.kucuk)}" alt=""><div><h3>${esc(o.baslik)}</h3><p class="alt-baslik">${esc(o.merkez ?? '')} · ${esc((o.tarih ?? '').slice(0, 10))}${o.sahip ? ` · ${esc(o.sahip)}` : ''}</p><p>${esc(o.aciklama)}</p><div class="cipler-kucuk">${o.anahtar.map((k) => `<span>${esc(k)}</span>`).join('')}</div><div class="dugmeler"><a class="dugme" target="_blank" rel="noopener" href="https://images.nasa.gov/details/${encodeURIComponent(o.id)}">images.nasa.gov ↗</a><button type="button" id="ns-dnot">${t('u.ortak.notaKaydet')}</button></div></div></div>`;
          notaKaydetDugmesi(d.querySelector('#ns-dnot'), () => `${t('u.ns.gorsel')}: ${o.baslik}`, () => o.aciklama, () => `NASA Image Library ${o.id}`);
          d.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
        };
      } catch (e) { el.innerHTML = hataKutusu(e); }
    }
    $('#ns-git').onclick = () => ara($('#ns-q').value.trim()); $('#ns-q').onkeydown = (e) => { if (e.key === 'Enter') ara($('#ns-q').value.trim()); };
    if (arg?.q) { sec('ara'); ara(arg.q); } else { sec('apod'); }
    apod();
    return { guncelle: (a) => { if (a?.q) { sec('ara'); ara(a.q); } } };
  },
};

// 5. Uzay Havası — NOAA SWPC
const uzay = {
  id: 'uzay', renk: '#b44bc9', boyut: [1000, 680],
  ikon: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
  olustur(govde) {
    govde.innerHTML = `<div class="icerik" id="uh">${yukleniyor(t('u.uh.aliniyor'))}</div>`;
    const el = govde.querySelector('#uh');
    const sinif = (f) => (f == null ? '—' : f < 1e-7 ? `A${(f / 1e-8).toFixed(1)}` : f < 1e-6 ? `B${(f / 1e-7).toFixed(1)}` : f < 1e-5 ? `C${(f / 1e-6).toFixed(1)}` : f < 1e-4 ? `M${(f / 1e-5).toFixed(1)}` : `X${(f / 1e-4).toFixed(1)}`);
    const gOlcek = (kp) => (kp >= 9 ? 'G5' : kp >= 8 ? 'G4' : kp >= 7 ? 'G3' : kp >= 6 ? 'G2' : kp >= 5 ? 'G1' : 'G0');
    let son = null;
    const grafikler = () => {
      if (!son) return; const j = son;
      const zt = (z) => Date.parse(z.endsWith('Z') ? z : z + 'Z');
      const kpRenk = (v) => (v >= 5 ? '#d1453b' : v >= 4 ? '#e0a12b' : '#2a9d6a');
      ciz(el.querySelector('#uh-kp'), [{ ad: 'Kp', noktalar: (j.kp ?? []).map((k) => [zt(k.t), k.kp]) }], { tur: 'cubuk', xZaman: true, yMin: 0, yMax: 9, cubukRenk: kpRenk });
      ciz(el.querySelector('#uh-hiz'), [{ ad: 'v', noktalar: (j.ruzgar ?? []).map((k) => [zt(k.t), k.proton_speed]) }], { xZaman: true });
      ciz(el.querySelector('#uh-bz'), [{ ad: 'Bz', noktalar: (j.manyetik ?? []).map((k) => [zt(k.t), k.bz_gsm]), renk: RENK[3] }], { xZaman: true });
      ciz(el.querySelector('#uh-x'), [{ ad: 'X', noktalar: (j.xisin ?? []).map((k) => [zt(k.t), k.akı]), renk: RENK[4] }], { xZaman: true, logY: true });
    };
    async function yukle() {
      try {
        const j = await api('/api/gok/uzay-havasi'); son = j;
        const kp = j.kp?.at(-1), r = j.ruzgar?.filter((x) => x.proton_speed != null).at(-1), mg = j.manyetik?.filter((x) => x.bz_gsm != null).at(-1), x = j.xisin?.at(-1);
        el.innerHTML = `${kaynakSatiri(j)}<div class="ozet-kartlar">
          <div class="ozet"><span>${t('u.uh.kp')}</span><b>${sayi(kp?.kp, 2)}</b><small>${t(`u.uh.g.${gOlcek(kp?.kp ?? 0)}`)} · ${tarihSaat(kp?.t + 'Z')}</small></div>
          <div class="ozet"><span>${t('u.uh.ruzgarHizi')}</span><b>${sayi(r?.proton_speed, 0)} km/s</b><small>${t('u.uh.yogunluk', { n: sayi(r?.proton_density, 1) })}</small></div>
          <div class="ozet"><span>${t('u.uh.bz')}</span><b>${sayi(mg?.bz_gsm, 1)} nT</b><small>Bt ${sayi(mg?.bt, 1)} nT (GSM)</small></div>
          <div class="ozet"><span>${t('u.uh.xisin')}</span><b>${sinif(x?.akı)}</b><small>${x ? Number(x.akı).toExponential(2) : '—'} W/m²</small></div></div>
          <h3>${t('u.uh.kpBaslik')}</h3><canvas class="grafik" id="uh-kp"></canvas>
          <div class="iki-grafik"><div><h3>${t('u.uh.hizBaslik')}</h3><canvas class="grafik kucuk" id="uh-hiz"></canvas></div><div><h3>Bz (nT)</h3><canvas class="grafik kucuk" id="uh-bz"></canvas></div></div>
          <h3>${t('u.uh.xBaslik')}</h3><canvas class="grafik kucuk" id="uh-x"></canvas>
          ${j.olasilik ? `<h3>${t('u.uh.olasilik')}</h3><div class="cipler-kucuk"><span>C %${j.olasilik.c_class_1_day}</span><span>M %${j.olasilik.m_class_1_day}</span><span>X %${j.olasilik.x_class_1_day}</span><span>10 MeV p⁺ %${j.olasilik['10mev_protons_1_day']}</span></div>` : ''}
          <div class="bilgi-kutu">${t('u.uh.kutup', { enlem: sayi(KONUM.enlem, 1) })}</div>
          ${j.uyarilar?.length ? `<h3>${t('u.uh.uyarilar')}</h3>${j.uyarilar.map((u) => `<details class="uyari-satir"><summary>${esc(u.zaman)} UTC — ${esc(u.metin.split('\n').find((s) => /ALERT|WARNING|WATCH|SUMMARY/.test(s)) ?? u.metin.slice(0, 80))}</summary><pre>${esc(u.metin)}</pre></details>`).join('')}<small class="soluk">${t('u.ns.ozgunDil')}</small>` : ''}`;
        grafikler();
      } catch (e) { el.innerHTML = hataKutusu(e); }
    }
    yukle(); const zam = setInterval(yukle, 300000);
    return { boyut: grafikler, kapat: () => clearInterval(zam) };
  },
};

// 6. Araştırma Notları — notlar, görevler, arşiv
const notlar = {
  id: 'notlar', renk: '#2a9d6a', boyut: [1000, 660],
  ikon: '<path d="M6 3h9l4 4v14H6z"/><path d="M14 3v5h5M9 12h7M9 16h7"/>',
  olustur(govde, arg) {
    govde.innerHTML = `<div id="nt-not" class="iki-sutun"><div class="sol-liste" id="nt-liste"></div><div class="icerik" id="nt-duzen"></div></div><div id="nt-gorev" class="icerik" hidden></div><div id="nt-arsiv" class="icerik" hidden></div>`;
    const $ = (s) => govde.querySelector(s);
    let secili = null, aktif = 'not';
    const sec = sekmeler(govde, [['not', t('u.nt.notlar')], ['gorev', t('u.nt.gorevler')], ['arsiv', t('u.nt.arsiv')]], (id) => { aktif = id; for (const k of ['not', 'gorev', 'arsiv']) $(`#nt-${k}`).hidden = k !== id; ciz2(); });
    function notlarCiz() {
      const l = [...DEFTER.notlar].reverse();
      $('#nt-liste').innerHTML = `<button type="button" class="yeni" id="nt-yeni">+ ${t('u.nt.yeniNot')}</button>${l.map((n) => `<button type="button" data-id="${n.id}"${n.id === secili ? ' class="aktif"' : ''}><b>${esc(n.baslik)}</b><small>${tarihSaat(n.guncelleme)}</small></button>`).join('') || `<p class="soluk">${t('u.nt.notYok')}</p>`}`;
      const n = DEFTER.notlar.find((x) => x.id === secili);
      $('#nt-duzen').innerHTML = n ? `<input class="baslik-girdi" id="nt-b" value="${esc(n.baslik)}" maxlength="160"><textarea class="not-alani" id="nt-m" maxlength="20000">${esc(n.metin)}</textarea>${n.kaynak ? `<small>${t('u.nt.kaynak')}: ${esc(n.kaynak)}</small>` : ''}<div class="dugmeler"><button type="button" class="birincil" id="nt-kaydet">${t('u.nt.kaydet')}</button><button type="button" id="nt-indir">${t('u.nt.indir')}</button><button type="button" class="tehlike" id="nt-sil">${t('u.nt.sil')}</button></div>`
        : `<div class="bos-ekran"><h3>${t('u.nt.defter')}</h3><p>${t('u.nt.defterMetin')}</p></div>`;
      if (!n) return;
      $('#nt-kaydet').onclick = async () => { await defterIslem({ islem: 'not-guncelle', id: n.id, baslik: $('#nt-b').value, metin: $('#nt-m').value }); OFIS.bildirim(t('u.nt.guncellendi')); };
      $('#nt-sil').onclick = async (e) => { if (!onayIste(e.currentTarget, t('u.nt.sil'))) return; await defterIslem({ islem: 'not-sil', id: n.id }); secili = null; };
      $('#nt-indir').onclick = () => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([`# ${$('#nt-b').value}\n\n${$('#nt-m').value}\n${n.kaynak ? `\n${t('u.nt.kaynak')}: ${n.kaynak}\n` : ''}`], { type: 'text/markdown' })); a.download = `${$('#nt-b').value.replace(/[^\p{L}\p{N}]+/gu, '_').slice(0, 60) || 'not'}.md`; a.click(); };
    }
    $('#nt-liste').onclick = async (e) => {
      if (e.target.closest('#nt-yeni')) { const n = await defterIslem({ islem: 'not-ekle', baslik: t('u.nt.yeniNotBaslik'), metin: '' }); secili = n.id; notlarCiz(); return; }
      const b = e.target.closest('[data-id]'); if (b) { secili = b.dataset.id; notlarCiz(); }
    };
    function gorevlerCiz() {
      const aktifler = DEFTER.gorevler.filter((g) => g.durum === 'aktif'), sb = sablonlar();
      $('#nt-gorev').innerHTML = `<h3>${t('u.nt.sablondan')}</h3><div class="sablonlar">${sb.map((s) => `<button type="button" data-sablon="${s.id}"><b>${esc(s.baslik)}</b><small>${esc(s.aciklama)}</small></button>`).join('')}</div>
        <details class="ozel-gorev"><summary>${t('u.nt.kendiGorevin')}</summary><input id="gv-b" maxlength="200" placeholder="${t('u.nt.gorevBasligi')}"><textarea id="gv-a" maxlength="1000" placeholder="${t('u.nt.adimlarYerTutucu')}"></textarea><button type="button" class="birincil" id="gv-ekle">${t('u.nt.gorevOlustur')}</button></details>
        <h3>${t('u.nt.aktifGorevler', { n: aktifler.length })}</h3>${aktifler.map((g) => { const tm = g.adimlar.filter((a) => a.tamam).length; return `<div class="gorev-kart" data-id="${g.id}"><div class="gk-bas"><b>${esc(g.baslik)}</b><span>${tm}/${g.adimlar.length}</span></div><div class="ilerleme"><i style="width:${(tm / g.adimlar.length) * 100}%"></i></div>
          <ul>${g.adimlar.map((a, i) => `<li><label><input type="checkbox" data-adim="${i}"${a.tamam ? ' checked' : ''}> ${esc(a.ad)}</label>${a.tur !== 'elle' && a.tur !== 'not' ? `<small>${t('u.nt.otomatik')}</small>` : ''}</li>`).join('')}</ul>
          <textarea class="gk-ozet" maxlength="4000" placeholder="${t('u.nt.ozetYerTutucu')}"></textarea><div class="dugmeler"><button type="button" class="birincil" data-tamamla ${tm < g.adimlar.length ? `title="${t('u.nt.eksikAdim')}"` : ''}>${t('u.nt.tamamla')}</button><button type="button" data-sil class="tehlike">${t('u.nt.sil')}</button></div></div>`; }).join('') || `<p class="soluk">${t('u.nt.aktifYok')}</p>`}`;
    }
    $('#nt-gorev').addEventListener('click', async (e) => {
      const s = e.target.closest('[data-sablon]');
      if (s) { const tp = sablonlar().find((x) => x.id === s.dataset.sablon); await defterIslem({ islem: 'gorev-ekle', baslik: tp.baslik, aciklama: tp.aciklama, sablon: tp.id, adimlar: tp.adimlar }); OFIS.bildirim(t('u.nt.gorevOlusturuldu', { ad: tp.baslik })); return; }
      if (e.target.closest('#gv-ekle')) { const b = $('#gv-b').value.trim(); if (!b) return; const adimlar = $('#gv-a').value.split('\n').map((x) => x.trim()).filter(Boolean).map((ad) => ({ ad, tur: 'elle' })); await defterIslem({ islem: 'gorev-ekle', baslik: b, adimlar }); return; }
      const k = e.target.closest('.gorev-kart'); if (!k) return;
      if (e.target.closest('[data-tamamla]')) { await defterIslem({ islem: 'gorev-tamamla', id: k.dataset.id, ozet: k.querySelector('.gk-ozet').value }); OFIS.bildirim(t('u.nt.arsivlendi'), 'rapor'); }
      else if (e.target.closest('[data-sil]')) { if (onayIste(e.target.closest('[data-sil]'), t('u.nt.sil'))) await defterIslem({ islem: 'gorev-sil', id: k.dataset.id }); }
    });
    $('#nt-gorev').addEventListener('change', async (e) => { const c = e.target.closest('[data-adim]'), k = e.target.closest('.gorev-kart'); if (c && k) await defterIslem({ islem: 'gorev-adim', id: k.dataset.id, adim: Number(c.dataset.adim), tamam: c.checked }); });
    function arsivCiz() {
      const bitti = DEFTER.gorevler.filter((g) => g.durum === 'tamamlandi').reverse(), goz = [...DEFTER.gozlemler].reverse();
      $('#nt-arsiv').innerHTML = `<h3>${t('u.nt.tamamlananlar', { n: bitti.length })}</h3>${bitti.map((g) => `<div class="arsiv-kart"><b>${esc(g.baslik)}</b><small>${tarihSaat(g.olusturma)} → ${tarihSaat(g.bitis)}</small>${g.ozet ? `<p>${esc(g.ozet)}</p>` : ''}<ul>${g.adimlar.map((a) => `<li>${a.tamam ? '✓' : '○'} ${esc(a.ad)}</li>`).join('')}</ul></div>`).join('') || `<p class="soluk">${t('u.nt.tamamlananYok')}</p>`}
        <h3>${t('u.nt.gozlemKayitlari', { n: goz.length })}</h3><div class="gozlem-izgara">${goz.map((o) => `<div class="gozlem-kart">${o.gorsel ? `<img src="${o.gorsel}" alt="${esc(o.hedef)}">` : ''}<div><b>${esc(o.hedef)}</b><small>${tarihSaat(o.gozlemZamani ?? o.zaman)} · ${esc(o.teleskop ?? '')}</small><small>${o.buyutme ?? '—'}× · ${t('u.nt.alan')} ${o.gorusAlani ? G.acisalBoyut(o.gorusAlani * 3600) : '—'} · ${t('u.nt.yuk')} ${sayi(o.alt, 1)}° · ${t('u.nt.sure', { n: o.sure ?? 0 })}</small><small>${esc(o.kosullar ?? '')}</small>${o.not ? `<p>${esc(o.not)}</p>` : ''}<button type="button" class="tehlike kucuk" data-gsil="${o.id}">${t('u.nt.sil')}</button></div></div>`).join('') || `<p class="soluk">${t('u.nt.kayitYok')}</p>`}</div>`;
    }
    $('#nt-arsiv').addEventListener('click', async (e) => { const b = e.target.closest('[data-gsil]'); if (b && onayIste(b, t('u.nt.sil'))) await defterIslem({ islem: 'gozlem-sil', id: b.dataset.gsil }); });
    function ciz2() { if (aktif === 'not') notlarCiz(); else if (aktif === 'gorev') gorevlerCiz(); else arsivCiz(); }
    const kapat1 = dinle('defter', ciz2);
    defterYukle(); sec(arg?.sekme ?? 'not');
    return { guncelle: (a) => { if (a?.sekme) sec(a.sekme); }, kapat: kapat1 };
  },
};

// 7. Veri Analizi — gerçek veri kümeleri ve simülasyonlar
const analiz = {
  id: 'analiz', renk: '#7b5cd6', boyut: [1020, 680],
  ikon: '<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>',
  olustur(govde, arg) {
    govde.innerHTML = `<div class="app-arac"><label>${t('u.va.veriKumesi')} <select id="va-k">
      <optgroup label="${t('u.va.gercekVeri')}"><option value="otegezegen">${t('u.va.k.otegezegen')}</option><option value="kesif">${t('u.va.k.kesif')}</option><option value="hr">${t('u.va.k.hr')}</option><option value="kp">${t('u.va.k.kp')}</option></optgroup>
      <optgroup label="${t('u.va.simHesap')}"><option value="transit">${t('u.va.k.transit')}</option><option value="karacisim">${t('u.va.k.karacisim')}</option></optgroup></select></label>
      <button type="button" id="va-not">${t('u.va.ozetiKaydet')}</button></div>
      <div class="analiz-gov"><div class="grafik-kap"><canvas class="grafik buyuk" id="va-g"></canvas></div><aside class="analiz-yan" id="va-yan"></aside></div>`;
    const $ = (s) => govde.querySelector(s), yan = $('#va-yan'); let ozet = '', baslik = '';
    const istat = (l) => { const s = [...l].filter(Number.isFinite).sort((a, b) => a - b), n = s.length; if (!n) return null; const ort = s.reduce((a, b) => a + b, 0) / n; return { n, min: s[0], max: s[n - 1], medyan: n % 2 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2, ort, ss: Math.sqrt(s.reduce((a, b) => a + (b - ort) ** 2, 0) / n) }; };
    const istatHTML = (ad, s, b = '') => (s ? `<div class="kv-izgara tek">${satir(`${ad} — n`, s.n)}${satir(t('u.va.medyan'), `${sayi(s.medyan, 3)} ${b}`)}${satir(t('u.va.ortalama'), `${sayi(s.ort, 3)} ${b}`)}${satir(t('u.va.stdSapma'), sayi(s.ss, 3))}${satir(t('u.va.aralik'), `${sayi(s.min, 3)} – ${sayi(s.max, 3)}`)}</div>` : '');
    let exoVeri = null;
    const exoAl = async () => (exoVeri ??= await api('/api/gok/otegezegen?mod=tum'));
    async function goster() {
      const k = $('#va-k').value, tv = $('#va-g');
      yan.innerHTML = yukleniyor();
      try {
        if (k === 'otegezegen') {
          const j = await exoAl(), yontemler = {};
          for (const p of j.gezegenler) if (p.pl_orbper > 0 && p.pl_rade > 0) (yontemler[p.discoverymethod] ??= []).push([p.pl_orbper, p.pl_rade]);
          const ana = Object.entries(yontemler).sort((a, b) => b[1].length - a[1].length).slice(0, 5);
          ciz(tv, ana.map(([ad, n]) => ({ ad, noktalar: n, boyut: 1.8 })), { tur: 'nokta', logX: true, logY: true, xEtiket: t('u.va.donemGun'), yEtiket: t('u.va.yaricapRe') });
          const s = istat(j.gezegenler.map((p) => p.pl_rade)), sp = istat(j.gezegenler.map((p) => p.pl_orbper));
          baslik = t('u.va.exoBaslik');
          ozet = t('u.va.exoOzet', { n: j.gezegenler.length, r: sayi(s.medyan, 2), p: sayi(sp.medyan, 2), yontem: ana.map(([a, n]) => `${a} ${n.length}`).join(', ') });
          yan.innerHTML = `${kaynakSatiri(j)}<h3>${baslik}</h3>${istatHTML(t('u.va.yaricap'), s, 'R⊕')}${istatHTML(t('u.va.donem'), sp, t('u.va.gunBirim'))}<p class="aciklama">${t('u.va.exoAciklama')}</p>`;
          ilerleme('analiz', { hedef: 'otegezegen' });
        } else if (k === 'kesif') {
          const j = await exoAl(), yil = {};
          for (const p of j.gezegenler) if (p.disc_year) yil[p.disc_year] = (yil[p.disc_year] ?? 0) + 1;
          ciz(tv, [{ ad: 'n', noktalar: Object.entries(yil).map(([y, n]) => [Number(y), n]) }], { tur: 'cubuk', xEtiket: t('u.va.kesifYili'), yEtiket: t('u.va.gezegenSayisi') });
          const zirve = Object.entries(yil).sort((a, b) => b[1] - a[1])[0];
          baslik = t('u.va.kesifBaslik');
          ozet = t('u.va.kesifOzet', { n: j.gezegenler.length, yil: zirve[0], sayi: zirve[1] });
          yan.innerHTML = `${kaynakSatiri(j)}<h3>${baslik}</h3><p>${esc(ozet)}</p><p class="aciklama">${t('u.va.kesifAciklama')}</p>`;
          ilerleme('analiz', { hedef: 'otegezegen' });
        } else if (k === 'hr') {
          await yildizlariYukle();
          const n = YILDIZ.liste.filter((y) => y.plx > 2 && y.bv != null).map((y) => [y.bv, y.v + 5 + 5 * Math.log10(y.plx / 1000)]);
          ciz(tv, [{ ad: '*', noktalar: n.map(([x, y]) => [x, -y]), renk: RENK[0], boyut: 2.6 }], { tur: 'nokta', xEtiket: t('u.va.renkIndeksi'), yEtiket: t('u.va.mutlakEksen') });
          const s = istat(n.map((x) => x[1]));
          baslik = t('u.va.hrBaslik');
          ozet = t('u.va.hrOzet', { n: n.length, m: sayi(s.medyan, 2) });
          yan.innerHTML = `${YILDIZ.gercek ? kaynakSatiri(YILDIZ.kaynak) : rozet('sim', t('u.yk.yedekListe'))}<h3>${baslik}</h3>${istatHTML('M_V', s)}<p class="aciklama">${t('u.va.hrAciklama')}</p>`;
        } else if (k === 'kp') {
          const j = await api('/api/gok/uzay-havasi');
          const n = (j.kp ?? []).map((x) => [Date.parse(x.t + 'Z'), x.kp]);
          ciz(tv, [{ ad: 'Kp', noktalar: n }], { tur: 'cubuk', xZaman: true, yMin: 0, yMax: 9, cubukRenk: (v) => (v >= 5 ? '#d1453b' : v >= 4 ? '#e0a12b' : '#2a9d6a') });
          const s = istat(n.map((x) => x[1]));
          baslik = t('u.va.kpBaslik'); ozet = t('u.va.kpOzet', { n: n.length, ort: sayi(s.ort, 2), max: sayi(s.max, 2) });
          yan.innerHTML = `${kaynakSatiri(j)}<h3>${baslik}</h3>${istatHTML('Kp', s)}`;
        } else if (k === 'transit') {
          yan.innerHTML = `${rozet('sim', t('u.va.transitModel'))}<h3>${t('u.va.transitBaslik')}</h3>
            <label>${t('u.va.oran')} <input type="range" id="tr-k" min="0.01" max="0.25" step="0.005" value="0.1"><b id="tr-kd"></b></label>
            <label>${t('u.va.carpma')} <input type="range" id="tr-b" min="0" max="1.1" step="0.01" value="0.3"><b id="tr-bd"></b></label>
            <label>${t('u.va.donemGun')} <input type="range" id="tr-p" min="0.5" max="30" step="0.5" value="3.5"><b id="tr-pd"></b></label>
            <label>a / R★ <input type="range" id="tr-a" min="3" max="40" step="0.5" value="9"><b id="tr-ad"></b></label>
            <label>${t('u.va.gurultu')} <input type="range" id="tr-g" min="0" max="3000" step="50" value="400"><b id="tr-gd"></b></label><div id="tr-sonuc"></div>`;
          const hesapla = () => {
            const kk = +$('#tr-k').value, b = +$('#tr-b').value, P = +$('#tr-p').value, a = +$('#tr-a').value, gur = +$('#tr-g').value * 1e-6;
            for (const [id, v] of [['kd', kk], ['bd', b], ['pd', P], ['ad', a], ['gd', gur * 1e6]]) $(`#tr-${id}`).textContent = sayi(v, 3);
            // İki daire kesişim alanı ile örtme oranı
            const ortme = (d) => { if (d >= 1 + kk) return 0; if (d <= 1 - kk) return kk * kk; const k0 = Math.acos((kk * kk + d * d - 1) / (2 * kk * d)), k1 = Math.acos((1 - kk * kk + d * d) / (2 * d)); return (kk * kk * k0 + k1 - Math.sqrt(Math.max(0, (4 * d * d - (1 + d * d - kk * kk) ** 2) / 4))) / Math.PI; };
            const sure = (P / Math.PI) * Math.asin(Math.min(1, Math.sqrt(Math.max(0, (1 + kk) ** 2 - b * b)) / a)) * 24;
            let tohum = 7; const r = () => ((tohum = (tohum * 16807) % 2147483647) / 2147483647);
            const n = [];
            for (let i = -240; i <= 240; i++) { const zt = (i / 240) * Math.max(3, sure); const faz = (2 * Math.PI * zt) / (P * 24); const d = Math.hypot(a * Math.sin(faz), b); const g = Math.sqrt(-2 * Math.log(r() || 1e-9)) * Math.cos(2 * Math.PI * r()); n.push([zt, 1 - ortme(d) + g * gur]); }
            ciz(tv, [{ ad: t('u.va.modelGurultu'), noktalar: n, boyut: 1.6 }], { tur: 'nokta', xEtiket: t('u.va.zamanSaat'), yEtiket: t('u.va.goreliAki') });
            const derinlik = b < 1 + kk ? ortme(b) : 0;
            $('#tr-sonuc').innerHTML = `<div class="kv-izgara tek">${satir(t('u.va.derinlik'), `${sayi(derinlik * 1e6, 0)} ppm`)}${satir(t('u.va.gecisSuresi'), t('u.gp.saat', { n: sayi(sure, 2) }))}${satir(t('u.va.gunesBenzeri'), `${sayi(kk * 109.1, 2)} R⊕`)}</div>`;
            baslik = t('u.va.transitBaslik'); ozet = t('u.va.transitOzet', { k: kk, b, p: P, a, d: sayi(derinlik * 1e6, 0), s: sayi(sure, 2) });
          };
          yan.querySelectorAll('input').forEach((i) => (i.oninput = hesapla)); hesapla();
        } else if (k === 'karacisim') {
          yan.innerHTML = `${rozet('hesap', t('u.va.planck'))}<h3>${t('u.va.karacisimBaslik')}</h3><label>${t('u.va.sicaklik')} <input type="range" id="kc-t" min="2500" max="30000" step="100" value="5772"><b id="kc-td"></b></label>
            <div class="cipler">${[[t('gok.gunes'), 5772], ['Betelgeuse', 3600], ['Sirius A', 9940], ['Rigel', 12100]].map(([a, v]) => `<button type="button" data-t="${v}">${esc(a)}</button>`).join('')}</div><div id="kc-s"></div><small>${t('u.va.sicaklikNot')}</small>`;
          const h = 6.62607015e-34, c = 299792458, kB = 1.380649e-23;
          const hesapla = () => {
            const T = +$('#kc-t').value; $('#kc-td').textContent = `${T} K`;
            const B = (l) => (2 * h * c * c) / l ** 5 / (Math.exp((h * c) / (l * kB * T)) - 1);
            const n = []; for (let nm = 100; nm <= 3000; nm += 10) n.push([nm, B(nm * 1e-9) * 1e-13]);
            ciz(tv, [{ ad: `${T} K`, noktalar: n, renk: RENK[1] }], { xEtiket: t('u.va.dalgaBoyu'), yEtiket: t('u.va.spektral') });
            const tepe = (2.897771955e-3 / T) * 1e9;
            $('#kc-s').innerHTML = `<div class="kv-izgara tek">${satir(t('u.va.wien'), `${sayi(tepe, 0)} nm`)}${satir(t('u.va.yuzeyAkisi'), `${sayi((5.670374419e-8 * T ** 4) / 1e6, 2)} MW/m²`)}</div>`;
            baslik = t('u.va.karacisimBaslik'); ozet = t('u.va.karacisimOzet', { T, tepe: sayi(tepe, 0) });
          };
          $('#kc-t').oninput = hesapla; yan.querySelector('.cipler').onclick = (e) => { const b = e.target.closest('[data-t]'); if (b) { $('#kc-t').value = b.dataset.t; hesapla(); } }; hesapla();
        }
      } catch (e) { yan.innerHTML = hataKutusu(e); ciz(tv, [], {}); }
    }
    $('#va-k').onchange = goster;
    notaKaydetDugmesi($('#va-not'), () => `${t('u.va.analiz')}: ${baslik}`, () => ozet, () => `${t('uygulama.analiz')} — ${$('#va-k').selectedOptions[0].textContent}`);
    const boyut = () => goster(); addEventListener('ms:boyut', boyut);
    const guncelle = (a) => { if (a?.veri) { $('#va-k').value = a.veri; goster(); } };
    if (arg?.veri) $('#va-k').value = arg.veri;
    requestAnimationFrame(goster);
    return { guncelle, boyut, kapat: () => removeEventListener('ms:boyut', boyut) };
  },
};

// 8. Gözlemevi Kontrolü — kubbe/teleskop, hava, gökyüzü koşulları, kaynak durumu
const kontrol = {
  id: 'kontrol', renk: '#1f3a5f', boyut: [1000, 680],
  ikon: '<path d="M3 20h18M5 20v-6a7 7 0 0 1 14 0v6"/><path d="M12 7l3-4"/>',
  olustur(govde) {
    govde.innerHTML = `<div class="kontrol-izgara"><section class="kart" id="kt-tel"></section><section class="kart" id="kt-gok"></section><section class="kart genis" id="kt-hava"></section><section class="kart genis" id="kt-kayit"></section><section class="kart genis" id="kt-kaynak"></section></div>`;
    const $ = (s) => govde.querySelector(s);
    $('#kt-tel').innerHTML = `<h3>${t('u.kt.teleskopKubbe')}</h3><div id="kt-durum"></div><label class="gz-alan">${t('u.kt.hedef')}<select id="kt-hedef"></select></label><div class="dugmeler"><button type="button" class="birincil" id="kt-git">${t('u.kt.hedefeYonel')}</button><button type="button" id="kt-park">${t('u.kt.park')}</button><button type="button" id="kt-goz">${t('genel.gozlemModu')}</button></div>
      <div class="ok-tuslari">${[['▲', 0, 2], ['◀', -2, 0], ['▶', 2, 0], ['▼', 0, -2]].map(([a, x, y]) => `<button type="button" data-d="${x},${y}">${a}</button>`).join('')}</div>`;
    const sel = $('#kt-hedef'), gruplar = {}; for (const h of hedefListesi()) (gruplar[h.grup] ??= []).push(h);
    sel.innerHTML = Object.entries(gruplar).map(([g, l]) => `<optgroup label="${esc(g)}">${l.map((h) => `<option value="${esc(h.id)}">${esc(h.ad)}</option>`).join('')}</optgroup>`).join('');
    $('#kt-git').onclick = () => { const h = hedefBul(sel.value); if (!h || h.alt < 5) { OFIS.bildirim(t('u.kt.ufukAlti', { ad: h?.ad ?? t('u.kt.hedef') })); return; } if (h.tur === 'gunes' && !TELESKOP.filtre) { OFIS.bildirim(t('u.kt.filtreGerek')); return; } TELESKOP.takip = h.id; teleskopYonelt(h.az, h.alt); OFIS.bildirim(t('u.kt.donuyor', { ad: h.ad })); };
    $('#kt-park').onclick = () => { teleskopParket(); OFIS.bildirim(t('u.kt.parkaGidiyor')); };
    $('#kt-goz').onclick = () => OFIS.gozlemAc({ hedef: TELESKOP.takip ?? sel.value });
    $('#kt-tel').querySelector('.ok-tuslari').onclick = (e) => { const b = e.target.closest('[data-d]'); if (!b) return; const [x, y] = b.dataset.d.split(',').map(Number); TELESKOP.takip = null; teleskopYonelt(TELESKOP.hedefAz + x, TELESKOP.hedefAlt + y); };
    const durumCiz = () => {
      const h = TELESKOP.takip ? hedefBul(TELESKOP.takip) : null;
      $('#kt-durum').innerHTML = `<div class="kv-izgara tek">${satir(t('u.ortak.azimut'), `${sayi(TELESKOP.az, 2)}° ${yon(TELESKOP.az)}`)}${satir(t('u.ortak.yukseklik'), `${sayi(TELESKOP.alt, 2)}°`)}${satir(t('gozlemevi.durum'), TELESKOP.hareket ? `<span class="durum-sari">${t('gozlemevi.donuyor')}</span>` : TELESKOP.takip ? `<span class="durum-yesil">${t('gozlemevi.takipte')}</span>` : t(TELESKOP.park ? 'gozlemevi.park' : 'gozlemevi.sabit'))}${satir(t('u.kt.hedef'), h ? esc(h.ad) : '—')}${satir(t('u.kt.yarik'), t('u.kt.yarikYon', { az: sayi(TELESKOP.az, 1) }))}</div>`;
    };
    const gokCiz = () => {
      const z = simdi(), s = sistem(z), k = G.karanlik(s.gunes.altGorunur);
      const ast = G.dogusBatis(z, KONUM, (x) => ({ alt: G.gunesSistemi(x, KONUM).gunes.alt }), -18);
      const gun = G.dogusBatis(z, KONUM, (x) => ({ alt: G.gunesSistemi(x, KONUM).gunes.alt }), -0.833);
      $('#kt-gok').innerHTML = `<h3>${t('u.kt.gokKosullari')} ${rozet('hesap')}</h3><div class="kv-izgara tek">${satir(t('gozlemevi.durum'), t(`karanlik.${k.seviye}`))}${satir(t('u.kt.gunesYuk'), `${sayi(s.gunes.altGorunur, 1)}°`)}${satir(t('u.kt.gunBatDog'), `${saat(gun.batis)} / ${saat(gun.dogus)}`)}${satir(t('u.kt.astroKaranlik'), `${saat(ast.batis)} – ${saat(ast.dogus)}`)}${satir(t('gok.ay'), t(s.ay.buyuyen ? 'u.kt.ayBuyuyen' : 'u.kt.ayKuculen', { p: sayi(s.ay.aydinlik * 100, 0), yuk: s.ay.altGorunur > 0 ? `${sayi(s.ay.altGorunur, 0)}°` : t('genel.ufukAltinda') }))}${satir(t('u.kt.lst'), G.saatAcisi(s._meta.lst, 0))}</div><small>${esc(konumAdi())}${KONUM.varsayilan ? ` — ${t('u.kt.envNot')}` : ''}</small>`;
    };
    async function havaCiz() {
      const el = $('#kt-hava'); el.innerHTML = `<h3>${t('u.kt.hava')}</h3>${yukleniyor()}`;
      try {
        const j = await api('/api/gok/hava'), a = j.anlik;
        const uygun = a.cloud_cover < 30 && a.relative_humidity_2m < 85 && a.wind_speed_10m < 35;
        el.innerHTML = `<h3>${t('u.kt.hava')}</h3>${kaynakSatiri(j)}<div class="ozet-kartlar"><div class="ozet"><span>${t('u.kt.bulut')}</span><b>%${a.cloud_cover}</b></div><div class="ozet"><span>${t('u.kt.sicaklik')}</span><b>${sayi(a.temperature_2m, 1)} °C</b><small>${t('u.kt.ciy', { c: sayi(a.dew_point_2m, 1) })}</small></div><div class="ozet"><span>${t('u.kt.nem')}</span><b>%${a.relative_humidity_2m}</b></div><div class="ozet"><span>${t('u.kt.ruzgar')}</span><b>${sayi(a.wind_speed_10m, 0)} km/h</b><small>${t('u.kt.hamle', { v: sayi(a.wind_gusts_10m, 0) })}</small></div></div>
          <p class="${uygun ? 'durum-yesil' : 'durum-sari'}">${t(uygun ? 'u.kt.uygun' : 'u.kt.sinirli')}${a.relative_humidity_2m > 90 ? ` ${t('u.kt.nemUyari')}` : ''}</p>
          <h3>${t('u.kt.bulutTahmin')}</h3><canvas class="grafik kucuk" id="kt-bulut"></canvas>`;
        ciz(el.querySelector('#kt-bulut'), [{ ad: t('u.kt.toplam'), noktalar: j.saatlik.map((s) => [Date.parse(s.t), s.bulut]) }, { ad: t('u.kt.alcak'), noktalar: j.saatlik.map((s) => [Date.parse(s.t), s.alcak]) }, { ad: t('u.kt.yuksek'), noktalar: j.saatlik.map((s) => [Date.parse(s.t), s.yuksek]) }], { xZaman: true, yMin: 0, yMax: 100 });
      } catch (e) { el.innerHTML = `<h3>${t('u.kt.hava')}</h3>${hataKutusu(e)}`; }
    }
    const kayitCiz = () => {
      const l = [...DEFTER.gozlemler].reverse().slice(0, 6);
      $('#kt-kayit').innerHTML = `<h3>${t('u.kt.sonKayitlar')}</h3>${l.length ? `<table class="tablo"><thead><tr><th>${t('sistem.zaman')}</th><th>${t('u.kt.hedef')}</th><th>${t('u.kt.teleskop')}</th><th>${t('u.kt.buyutme')}</th><th>${t('u.ortak.yukseklik')}</th><th>${t('u.kt.kosullar')}</th></tr></thead><tbody>${l.map((o) => `<tr><td>${tarihSaat(o.gozlemZamani ?? o.zaman)}</td><td>${esc(o.hedef)}</td><td>${esc(o.teleskop ?? '')}</td><td>${o.buyutme ?? '—'}×</td><td>${sayi(o.alt, 1)}°</td><td>${esc(o.kosullar ?? '')}</td></tr>`).join('')}</tbody></table>` : `<p class="soluk">${t('u.nt.kayitYok')}</p>`}`;
    };
    $('#kt-kaynak').innerHTML = `<h3>${t('u.kt.veriKaynaklari')}</h3><p>${t('u.kt.kaynakAciklama')}</p><div class="dugmeler"><button type="button" id="kt-sina">${t('sistem.sina')}</button></div><div id="kt-ks"></div>`;
    $('#kt-sina').onclick = async () => {
      const el = $('#kt-ks'); el.innerHTML = yukleniyor(t('sistem.sinaniyor'));
      try { const j = await api('/api/gok/kaynak-durumu'); el.innerHTML = `<table class="tablo"><thead><tr><th>${t('sistem.kaynak')}</th><th>${t('gozlemevi.durum')}</th><th>ms</th></tr></thead><tbody>${j.kaynaklar.map((k) => `<tr><td>${esc(k.ad)}</td><td class="${k.durum === 'erişilebilir' ? 'durum-yesil' : 'durum-kirmizi'}">${k.durum === 'erişilebilir' ? t('sistem.erisilebilir') : esc(t('sistem.erisilemiyor') + k.durum.replace(/^[^(]*/, ' '))}</td><td>${k.ms}</td></tr>`).join('')}</tbody></table><small>${t('kutuphane.astrocats')}</small>`; }
      catch (e) { el.innerHTML = hataKutusu(e); }
    };
    durumCiz(); gokCiz(); havaCiz(); kayitCiz();
    const z1 = setInterval(durumCiz, 500), z2 = setInterval(gokCiz, 60000), k1 = dinle('defter', kayitCiz);
    defterYukle();
    return { kapat: () => { clearInterval(z1); clearInterval(z2); k1(); } };
  },
};

export const UYGULAMALAR = [arastirma, katalog, gezegen, nasa, uzay, notlar, analiz, kontrol];
export { KITAPLAR };
