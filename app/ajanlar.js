// Yapay zekâ ajanları yönetim ekranı: kurum özeti, departman yoğunluğu, filtreli kadro, ajan profili,
// görev atama ve durum değiştirme, ajanlar arası iletişim kayıtları, iş akışları ve hiyerarşi.
// Veriler: SSE anlık görüntüsü (OFIS.durum) + köprünün /api/ozet, /api/gorevler, /api/iletisim, /api/profil uçları.
// "Simülasyon" işaretli görevlerde gerçek işlem yapılmaz; arayüz bunu her yerde rozetle belirtir.
import { t, dil, kisaZamanB, siralaB } from './i18n.js';
import { esc, api, apiPost, OFIS, dinle } from './ortak.js';

const T = (a, d) => t(`ay.${a}`, d);
export const INCE_RENK = { calisiyor: '#1f9d5a', dusunuyor: '#7c5cd6', isbirligi: '#0e9aa7', atandi: '#b7791f', bekliyor: '#c2780a', bosta: '#2f6fd6', hata: '#d23f3f', cevrimdisi: '#8a92a0', bilinmiyor: '#b7791f', tamamlandi: '#1f9d5a', durduruldu: '#8a92a0', sirada: '#6b7280' };
const GOREVDE = ['atandi', 'calisiyor', 'dusunuyor', 'bekliyor', 'isbirligi'];
const S = { sekme: 'ajanlar', q: '', departman: '', durum: '', yonetici: '', gorev: '', profil: null, ozet: null, gorevler: null, akislar: [], mesajlar: null, profilVeri: null, sablonlar: [], taslak: {}, yukleniyor: false, sonYukleme: 0 };
let govde = null;

const alan = (a, ad) => (dil() === 'en' ? a?.en?.[ad] : null) ?? a?.[ad] ?? '';
const ajanlar = () => (OFIS.durum?.().ajanlar ?? []).filter((a) => a.id);
const harita = () => new Map(ajanlar().map((a) => [a.id, a]));
const ince = (a) => (a.mod === 'bilinmiyor' ? 'bilinmiyor' : a.ince ?? a.mod);
const depAd = (d) => (dil() === 'en' ? d.en : d.ad);
const departmanlar = () => OFIS.durum?.().anlik?.departmanlar ?? [];
const rozet = (d, ek = '') => `<span class="rozet" style="--renk:${INCE_RENK[d] ?? '#8a92a0'}">${esc(T(`d.${d}`))}${ek}</span>`;
const sim = (y) => (y === 'simulasyon' ? `<span class="ay-sim" title="${esc(T('simAciklama'))}">${T('sim')}</span>` : '');
const cubuk = (p, renk = 'var(--lacivert)') => `<span class="ay-cubuk"><i style="width:${Math.max(0, Math.min(100, p))}%;background:${renk}"></i></span>`;
const basHarf = (ad) => ad.split(' ').map((s) => s[0]).slice(0, 2).join('');
const kisi = (id, h) => { const a = h.get(id); return a ? `<button type="button" class="ay-kisi" data-profil="${esc(id)}">${esc(a.ad)}</button>` : esc(id ?? '—'); };
const bildir = (m, tur) => OFIS.bildirim?.(m, tur);
const zaman = (z) => (z ? kisaZamanB(z) : '—');

async function yukle(zorla = false) {
  if (S.yukleniyor || (!zorla && Date.now() - S.sonYukleme < 900)) return;
  S.yukleniyor = true; S.sonYukleme = Date.now();
  try {
    const [o, g, m, p] = await Promise.allSettled([api('/api/ozet'), api('/api/gorevler?sinir=120'), api('/api/iletisim?sinir=80'), S.profil ? api(`/api/profil?ajan=${encodeURIComponent(S.profil)}`) : Promise.resolve(null)]);
    S.ozet = o.status === 'fulfilled' ? o.value : null;
    if (g.status === 'fulfilled') { S.gorevler = g.value.gorevler; S.akislar = g.value.isAkislari ?? []; } else S.gorevler ??= [];
    S.mesajlar = m.status === 'fulfilled' ? m.value.mesajlar : S.mesajlar ?? [];
    if (S.profil) S.profilVeri = p.status === 'fulfilled' && p.value ? p.value : S.profilVeri?.ajan?.id === S.profil ? S.profilVeri : null;
    if (!S.sablonlar.length) api('/api/kayit').then((k) => { S.sablonlar = k.isAkislari ?? []; ciz(); }).catch(() => {});
  } finally { S.yukleniyor = false; ciz(); }
}

// ---------- Özet ----------
function ozetHTML(l) {
  const say = (fn) => l.filter(fn).length, o = S.ozet;
  const k = [['toplam', l.length], ['aktif', say((a) => !['cevrimdisi', 'bilinmiyor'].includes(ince(a)))], ['bosta', say((a) => ince(a) === 'bosta')], ['gorevde', say((a) => GOREVDE.includes(ince(a)))],
    ['tamamlanan', o ? o.gorev.tamamlandi : l.reduce((s, a) => s + (a.sayac?.tamamlanan ?? 0), 0)], ['hata', say((a) => ince(a) === 'hata')]];
  return `<div class="ay-ozet">${k.map(([ad, n]) => `<div class="ay-kutu ayk-${ad}"><b>${n}</b><span>${T(`ozet.${ad}`)}</span></div>`).join('')}</div>`;
}

// ---------- Kadro ----------
function suz(l) {
  const q = S.q.toLocaleLowerCase(dil());
  return l.filter((a) => (!S.departman || a.departman === S.departman) && (!S.durum || ince(a) === S.durum) && (!S.yonetici || a.yonetici === S.yonetici) &&
    (!S.gorev || (S.gorev === 'var') === !!a.gorev) && (!q || `${a.ad} ${a.id} ${a.no} ${alan(a, 'unvan')} ${a.pozisyon} ${alan(a, 'uzmanlik')} ${a.gorev?.baslik ?? ''}`.toLocaleLowerCase(dil()).includes(q)));
}
const secenek = (v, ad, secili) => `<option value="${esc(v)}"${v === secili ? ' selected' : ''}>${esc(ad)}</option>`;
function kadroHTML(l) {
  const h = harita(), s = suz(l).sort((a, b) => (GOREVDE.includes(ince(b)) || ince(b) === 'hata') - (GOREVDE.includes(ince(a)) || ince(a) === 'hata') || siralaB(a.ad, b.ad));
  const yoneticiler = [...new Set(l.map((a) => a.yonetici).filter(Boolean))].map((id) => h.get(id)).filter(Boolean).sort((a, b) => siralaB(a.ad, b.ad));
  return `<div class="ay-suz">
      <input type="search" id="ay-q" data-suz="q" value="${esc(S.q)}" placeholder="${T('ara')}">
      <select data-suz="departman" aria-label="${T('departman')}">${secenek('', T('tumDepartmanlar'), S.departman)}${departmanlar().map((d) => secenek(d.id, depAd(d), S.departman)).join('')}</select>
      <select data-suz="durum" aria-label="${T('durum')}">${secenek('', T('tumDurumlar'), S.durum)}${['calisiyor', 'dusunuyor', 'isbirligi', 'bekliyor', 'atandi', 'bosta', 'hata', 'cevrimdisi'].map((d) => secenek(d, T(`d.${d}`), S.durum)).join('')}</select>
      <select data-suz="gorev" aria-label="${T('gorev')}">${secenek('', T('gorevHepsi'), S.gorev)}${secenek('var', T('gorevVar'), S.gorev)}${secenek('yok', T('gorevYok'), S.gorev)}</select>
      <select data-suz="yonetici" aria-label="${T('yonetici')}">${secenek('', T('tumYoneticiler'), S.yonetici)}${yoneticiler.map((a) => secenek(a.id, a.ad, S.yonetici)).join('')}</select>
      <span>${T('sayi', { n: s.length, m: l.length })}</span></div>
    <table class="tablo ay-tablo"><thead><tr><th>${T('ajan')}</th><th>${T('departman')}</th><th>${T('durum')}</th><th>${T('aktifGorev')}</th></tr></thead><tbody>
    ${s.map((a) => { const d = departmanlar().find((x) => x.id === a.departman), i = ince(a); return `<tr data-profil="${esc(a.id)}" tabindex="0"><td><b>${esc(a.ad)}</b><small>${esc(alan(a, 'unvan'))}</small></td><td>${esc(d ? depAd(d) : '—')}<small>${esc(a.ekip ?? '')}</small></td><td>${rozet(i)}</td><td>${a.gorev ? `<span class="ay-gorev">${esc(a.gorev.baslik)} ${sim(a.gorev.yurutme)}</span>${cubuk(a.gorev.ilerleme, INCE_RENK[i])}` : i === 'calisiyor' && a.kayit?.gorev ? esc(a.kayit.gorev) : '<span class="ay-soluk">—</span>'}${a.sayac?.sirada ? `<small>${T('siradaN', { n: a.sayac.sirada })}</small>` : ''}</td></tr>`; }).join('') || `<tr><td colspan="4" class="bos">${T('eslesmeYok')}</td></tr>`}
    </tbody></table>`;
}

// ---------- Departmanlar ----------
function departmanHTML(l) {
  const satirlar = departmanlar().map((d) => {
    const u = l.filter((a) => a.departman === d.id), gorevde = u.filter((a) => GOREVDE.includes(ince(a))).length, hata = u.filter((a) => ince(a) === 'hata').length, sirada = u.reduce((s, a) => s + (a.sayac?.sirada ?? 0), 0), biten = u.reduce((s, a) => s + (a.sayac?.tamamlanan ?? 0), 0);
    return { d, n: u.length, gorevde, hata, sirada, biten, yog: u.length ? (gorevde + sirada) / u.length : 0, dir: u.find((a) => a.id === d.direktor) };
  });
  return `<table class="tablo ay-tablo"><thead><tr><th>${T('departman')}</th><th>${T('direktor')}</th><th>${T('ajanSayisi')}</th><th>${T('ozet.gorevde')}</th><th>${T('sirada')}</th><th>${T('ozet.tamamlanan')}</th><th>${T('ozet.hata')}</th><th>${T('yogunluk')}</th></tr></thead><tbody>
    ${satirlar.map((s) => `<tr data-departman="${esc(s.d.id)}" tabindex="0"><td><b>${esc(depAd(s.d))}</b><small>${esc(s.d.odalar.map((o) => OFIS.odaAdi?.(o) ?? o).join(' · '))}</small></td><td>${esc(s.dir?.ad ?? '—')}</td><td>${s.n}</td><td>${s.gorevde}</td><td>${s.sirada}</td><td>${s.biten}</td><td>${s.hata || '<span class="ay-soluk">0</span>'}</td><td>${cubuk(Math.min(100, s.yog * 100), s.yog > 0.85 ? '#d23f3f' : s.yog > 0.5 ? '#b7791f' : '#1f9d5a')}<small>%${Math.round(s.yog * 100)}</small></td></tr>`).join('')}
    </tbody></table><small class="pk-not">${T('yogunlukNot')}</small>`;
}

// ---------- Görevler ve iş akışları ----------
function gorevSatiri(g, h) {
  return `<tr data-gorev="${esc(g.id)}"><td><b>${esc(g.baslik)}</b> ${sim(g.yurutme)}<small>${esc(g.id)} · ${T(`oncelik.${g.oncelik}`)} · ${zaman(g.guncelleme)}</small></td><td>${g.ajan ? kisi(g.ajan, h) : `<span class="ay-soluk">${T('atanmamis')}</span>`}</td><td>${rozet(g.durum)}${cubuk(g.ilerleme, INCE_RENK[g.durum])}</td><td class="ay-eylem">${eylemler(g)}</td></tr>`;
}
function eylemler(g) {
  const d = (e, ad, sinif = '') => `<button type="button" class="${sinif}" data-eylem="${e}" data-id="${esc(g.id)}">${T(`e.${ad}`)}</button>`;
  if (g.durum === 'atandi') return d('baslat', 'baslat', 'birincil') + (g.yurutme !== 'simulasyon' ? d('simule', 'simule') : '') + d('durdur', 'iptal');
  if (['calisiyor', 'dusunuyor', 'isbirligi', 'bekliyor'].includes(g.durum)) return d('durdur', 'durdur');
  if (g.durum === 'hata') return d('yeniden-dene', 'yeniden') + d('durdur', 'kapat');
  if (g.durum === 'sirada') return d('durdur', 'iptal');
  return '';
}
function gorevlerHTML() {
  const h = harita(), l = S.gorevler;
  const ak = S.akislar.map((a) => `<div class="ay-akis"><div><b>${esc(a.ad ?? a.sablon)}</b> · ${esc(a.konu)} ${sim(a.yurutme)} ${rozet(a.durum === 'suruyor' ? 'calisiyor' : a.durum)}</div><ol>${a.gorevler.map((x) => `<li style="--renk:${INCE_RENK[x.durum]}"><i></i>${kisi(x.ajan, h)} · ${esc(T(`d.${x.durum}`))}</li>`).join('')}</ol></div>`).join('');
  return `<section class="pk"><h3>${T('akisBaslik')}</h3><div class="ay-form satir-form">
      <select id="ay-sablon" data-tut>${S.sablonlar.map((s) => secenek(s.id, dil() === 'en' ? s.en : s.ad, S.taslak['ay-sablon'])).join('') || secenek('otegezegen-adayi', T('akisVarsayilan'), '')}</select>
      <input id="ay-konu" data-tut maxlength="200" placeholder="${T('akisKonu')}" value="${esc(S.taslak['ay-konu'] ?? '')}">
      <button type="button" class="birincil" data-eylem="akis" data-y="gercek">${T('e.akisBaslat')}</button><button type="button" data-eylem="akis" data-y="simulasyon">${T('e.akisSimule')}</button></div>
      <small class="pk-not">${T('akisNot')}</small>${ak}</section>
    <section class="pk"><h3>${T('simBaslik')}</h3><p class="ay-uyari">${T('simNot')}</p><div class="dugmeler"><button type="button" data-eylem="sim-baslat">${T('e.simBaslat')}</button><button type="button" data-eylem="sim-durdur">${T('e.simDurdur')}</button></div></section>
    <section class="pk"><h3>${T('sonGorevler')}</h3>${l === null ? `<p class="bos">${T('yukleniyor')}</p>` : `<table class="tablo ay-tablo"><thead><tr><th>${T('gorev')}</th><th>${T('ajan')}</th><th>${T('durum')}</th><th></th></tr></thead><tbody>${l.map((g) => gorevSatiri(g, h)).join('') || `<tr><td colspan="4" class="bos">${T('gorevKaydiYok')}</td></tr>`}</tbody></table>`}</section>`;
}

// ---------- İletişim ----------
const mesajHTML = (m, h) => `<li class="ay-mesaj"><div><time>${zaman(m.zaman)}</time> ${kisi(m.gonderen, h)} → ${kisi(m.alici, h)} <span class="ay-tur">${esc(T(`tur.${m.tur}`))}</span> <span class="ay-soluk">${esc(T(`md.${m.durum}`))}</span> ${sim(m.yurutme)}${m.gorev ? ` <span class="ay-soluk">${esc(m.gorev)}</span>` : ''}</div><p>${esc(m.metin)}</p></li>`;
function iletisimHTML(l) {
  const h = harita(), sirali = [...l].sort((a, b) => siralaB(a.ad, b.ad)), sec = (id) => `<select id="${id}" data-tut>${secenek('', T(id === 'ay-gonderen' ? 'gonderen' : 'alici'), '')}${sirali.map((a) => secenek(a.id, `${a.ad} — ${alan(a, 'unvan')}`, S.taslak[id])).join('')}</select>`;
  return `<section class="pk"><h3>${T('mesajGonder')}</h3><div class="ay-form">${sec('ay-gonderen')}${sec('ay-alici')}<textarea id="ay-metin" data-tut maxlength="6000" placeholder="${T('mesajMetni')}">${esc(S.taslak['ay-metin'] ?? '')}</textarea><div class="dugmeler"><button type="button" class="birincil" data-eylem="mesaj">${T('e.kaydet')}</button></div><small class="pk-not">${T('mesajNot')}</small></div></section>
    <section class="pk"><h3>${T('iletisimKayitlari')}</h3><ul class="ay-liste">${S.mesajlar === null ? `<li class="bos">${T('yukleniyor')}</li>` : S.mesajlar.map((m) => mesajHTML(m, h)).join('') || `<li class="bos">${T('iletisimYok')}</li>`}</ul></section>`;
}

// ---------- Hiyerarşi ----------
function hiyerarsiHTML(l) {
  const cocuk = new Map(); for (const a of l) { const k = a.yonetici ?? ''; if (!cocuk.has(k)) cocuk.set(k, []); cocuk.get(k).push(a); }
  const dal = (a, derinlik) => { const c = (cocuk.get(a.id) ?? []).sort((x, y) => y.seviye - x.seviye || siralaB(x.ad, y.ad)); return `<li><button type="button" class="ay-dugum" data-profil="${esc(a.id)}" style="--renk:${INCE_RENK[ince(a)]}"><i></i><b>${esc(a.ad)}</b><span>${esc(alan(a, 'unvan'))}</span>${c.length ? `<em>${c.length}</em>` : ''}</button>${c.length ? `<ul${derinlik >= 2 ? ' class="ay-sik"' : ''}>${c.map((x) => dal(x, derinlik + 1)).join('')}</ul>` : ''}</li>`; };
  return `<small class="pk-not">${T('hiyerarsiNot')}</small><ul class="ay-agac">${(cocuk.get('') ?? []).map((a) => dal(a, 0)).join('')}</ul>`;
}

// ---------- Profil ----------
function profilHTML(l) {
  const h = harita(), a = h.get(S.profil); if (!a) return `<p class="bos">${T('ajanYok')}</p>`;
  const v = S.profilVeri?.ajan?.id === a.id ? S.profilVeri : null, i = ince(a), g = a.gorev, d = departmanlar().find((x) => x.id === a.departman), bagli = l.filter((x) => x.yonetici === a.id), pf = v?.performans ?? a.sayac ?? {};
  const zincir = []; for (let x = h.get(a.yonetici), n = 0; x && n < 10; x = h.get(x.yonetici), n++) zincir.push(x);
  const kv = (k, val) => `<div class="kv"><span>${k}</span><b>${val}</b></div>`, mesai = !!OFIS.durum?.().anlik?.mesai?.aktif;
  const gecmis = v?.gorevler ?? [];
  return `<div class="ay-profil-ust"><button type="button" class="ay-geri" data-eylem="geri">← ${T('geri')}</button>
      <div class="ay-avatar" style="--renk:${INCE_RENK[i]}">${esc(basHarf(a.ad))}</div>
      <div><h2>${esc(a.ad)}</h2><div class="ay-soluk">${esc(a.no)} · ${esc(alan(a, 'unvan'))}</div>${rozet(i)}</div>
      <button type="button" data-eylem="goster" data-id="${esc(a.id)}">${T('e.goster')}</button></div>
    <div class="pk-izgara ay-iki">
      <section class="pk"><h3>${T('kimlik')}</h3>${kv(T('kimlikNo'), `${esc(a.no)} · ${esc(a.id)}`)}${kv(T('departman'), esc(d ? depAd(d) : '—'))}${kv(T('ekip'), esc(a.ekip))}${kv(T('seviye'), `${esc(alan(a, 'seviyeAdi'))} (${a.seviye})`)}${kv(T('yetki'), `${a.yetki} / 5`)}${kv(T('yonetici'), a.yonetici ? kisi(a.yonetici, h) : '—')}${kv(T('masa'), `${esc(OFIS.odaAdi?.(a.oda) ?? a.oda)} · ${esc(a.masa)}`)}${kv(T('uzmanlik'), esc(alan(a, 'uzmanlik')))}
        <h4>${T('zincir')}</h4><p class="ay-zincir">${zincir.map((x) => kisi(x.id, h)).join(' → ') || '—'}</p>${bagli.length ? `<h4>${T('bagli', { n: bagli.length })}</h4><p class="ay-zincir">${bagli.map((x) => kisi(x.id, h)).join(' ')}</p>` : ''}</section>
      <section class="pk"><h3>${T('gorevTanimi')}</h3><p>${esc(alan(a, 'gorevTanimi'))}</p><h4>${T('sorumluluklar')}</h4><ul class="ay-madde">${(alan(a, 'sorumluluklar') || []).map((s) => `<li>${esc(s)}</li>`).join('')}</ul><h4>${T('araclar')}</h4><div class="cipler-kucuk">${(a.araclar ?? []).map((s) => `<span>${esc(s)}</span>`).join('')}</div>
        <h4>${T('performans')}</h4>${kv(T('ozet.tamamlanan'), pf.tamamlanan ?? 0)}${kv(T('hataKaydi'), pf.hata ?? 0)}${kv(T('durdurulan'), pf.durdurulan ?? 0)}${kv(T('ortSure'), pf.ortSureDk == null ? '—' : T('dk', { n: pf.ortSureDk }))}${kv(T('sonCalisma'), zaman(pf.sonCalisma ?? a.kayit?.guncelleme))}</section>
    </div>
    <section class="pk"><h3>${T('aktifGorev')}</h3>${g ? `<div class="ay-aktif"><div><b>${esc(g.baslik)}</b> ${sim(g.yurutme)}<small>${esc(g.id)} · ${T(`oncelik.${g.oncelik}`)} · ${T('deneme', { n: g.deneme, m: g.azamiDeneme })}${g.hata ? ` · ${esc(g.hata)}` : ''}</small></div>${rozet(g.durum)}</div>${cubuk(g.ilerleme, INCE_RENK[g.durum])}<div class="dugmeler ay-eylem">${eylemler(g)}</div>${g.yurutme !== 'simulasyon' && g.durum !== 'hata' ? `<small class="pk-not">${T('gercekNot')}</small>` : ''}` : `<p class="ay-soluk">${T('aktifYok')}</p>`}</section>
    <section class="pk"><h3>${T('yeniGorev')}</h3><div class="ay-form">
      <input id="ay-baslik" data-tut maxlength="300" placeholder="${T('gorevBasligi')}" value="${esc(S.taslak['ay-baslik'] ?? '')}">
      <textarea id="ay-aciklama" data-tut maxlength="4000" placeholder="${T('gorevAciklama')}">${esc(S.taslak['ay-aciklama'] ?? '')}</textarea>
      <div class="satir-form"><select id="ay-oncelik" data-tut>${['normal', 'dusuk', 'yuksek', 'acil'].map((o) => secenek(o, T(`oncelik.${o}`), S.taslak['ay-oncelik'] ?? 'normal')).join('')}</select>
        <label><input type="checkbox" id="ay-kuyruk" data-tut${S.taslak['ay-kuyruk'] ? ' checked' : ''}> ${T('kuyruk')}</label>
        <button type="button" class="birincil" data-eylem="ata" data-id="${esc(a.id)}">${T('e.ata')}</button><button type="button" data-eylem="ata-baslat" data-id="${esc(a.id)}"${mesai ? '' : ' disabled'}>${T('e.ataBaslat')}</button></div>
      <small class="pk-not">${mesai ? T('atamaNot') : T('mesaiKapali')}</small></div></section>
    <div class="pk-izgara ay-iki">
      <section class="pk"><h3>${T('gorevGecmisi')}</h3><ul class="ay-liste">${!v ? `<li class="bos">${T('yukleniyor')}</li>` : gecmis.map((x) => `<li><div><time>${zaman(x.guncelleme)}</time> ${rozet(x.durum)} ${sim(x.yurutme)}</div><p><b>${esc(x.baslik)}</b>${x.sonuc ? `<br>${esc(x.sonuc.slice(0, 260))}` : ''}${x.hata ? `<br><span class="ay-hata">${esc(x.hata)}</span>` : ''}</p></li>`).join('') || `<li class="bos">${T('gorevKaydiYok')}</li>`}</ul>
        ${v?.raporlar?.length ? `<h4>${T('raporlar')}</h4><ul class="ay-liste">${v.raporlar.map((r) => `<li><div><time>${zaman(r.zaman)}</time> ${esc(r.id)} ${sim(r.yurutme)}</div><p><b>${esc(r.baslik)}</b><br>${esc(r.ozet)}</p></li>`).join('')}</ul>` : ''}</section>
      <section class="pk"><h3>${T('iletisimKayitlari')}</h3><ul class="ay-liste">${!v ? `<li class="bos">${T('yukleniyor')}</li>` : v.mesajlar.map((m) => mesajHTML(m, h)).join('') || `<li class="bos">${T('iletisimYok')}</li>`}</ul></section>
    </div>`;
}

// ---------- Çizim ----------
const SEKMELER = ['ajanlar', 'departmanlar', 'gorevler', 'iletisim', 'hiyerarsi'];
function ciz() {
  if (!govde?.isConnected) return;
  const l = ajanlar(), odak = document.activeElement, odakId = govde.contains(odak) ? odak.id : null, secim = odakId && 'selectionStart' in odak ? [odak.selectionStart, odak.selectionEnd] : null, kaydir = govde.scrollTop;
  for (const e of govde.querySelectorAll('[data-tut]')) S.taslak[e.id] = e.type === 'checkbox' ? e.checked : e.value;
  const icerik = S.profil ? profilHTML(l) : { ajanlar: kadroHTML, departmanlar: departmanHTML, gorevler: gorevlerHTML, iletisim: iletisimHTML, hiyerarsi: hiyerarsiHTML }[S.sekme](l);
  govde.innerHTML = `${ozetHTML(l)}${S.profil ? '' : `<div class="ay-sekme" role="tablist">${SEKMELER.map((s) => `<button type="button" role="tab" data-sekme="${s}" aria-selected="${s === S.sekme}">${T(`sekme.${s}`)}</button>`).join('')}</div>`}<div class="ay-icerik">${l.length ? icerik : `<p class="bos">${t('ortak.veriBekleniyor')}</p>`}</div>`;
  govde.scrollTop = kaydir;
  if (odakId) { const e = govde.querySelector(`#${CSS.escape(odakId)}`); if (e) { e.focus(); if (secim && e.setSelectionRange) { try { e.setSelectionRange(...secim); } catch {} } } }
}

async function islem(govdeVeri, basari) {
  try { const j = await apiPost('/api/gorev', govdeVeri); OFIS.sesCal?.({ olustur: 'gorev-ata', baslat: 'gorev-basla', 'is-akisi': 'gorev-ata' }[govdeVeri.islem] ?? 'ui-tik'); if (basari) bildir(basari); await yukle(true); return j.sonuc; }
  catch (e) { bildir(e.message, 'hata'); return null; }
}
const deger = (id) => govde.querySelector(`#${id}`)?.value?.trim() ?? '';
const temizle = (...idler) => { for (const id of idler) { delete S.taslak[id]; const e = govde.querySelector(`#${id}`); if (e) e.value = ''; } };

async function tikla(e) {
  const b = e.target.closest('[data-sekme],[data-profil],[data-departman],[data-eylem]'); if (!b || !govde.contains(b)) return;
  if (b.dataset.sekme) { S.sekme = b.dataset.sekme; ciz(); return; }
  if (b.dataset.departman) { S.departman = b.dataset.departman; S.sekme = 'ajanlar'; ciz(); return; }
  if (b.dataset.profil && !b.dataset.eylem) { ajanProfil(b.dataset.profil); return; }
  const id = b.dataset.id;
  switch (b.dataset.eylem) {
    case 'geri': S.profil = null; S.profilVeri = null; ciz(); break;
    case 'goster': OFIS.ajanSec?.(id); break;
    case 'baslat': await islem({ islem: 'baslat', id }, T('b.basladi')); break;
    case 'durdur': await islem({ islem: 'durdur', id, neden: T('panelden') }, T('b.durduruldu')); break;
    case 'yeniden-dene': await islem({ islem: 'yeniden-dene', id }, T('b.yeniden')); break;
    case 'simule': { const g = (S.gorevler ?? []).find((x) => x.id === id) ?? ajanlar().find((a) => a.gorev?.id === id)?.gorev; if (!g) break; if (await islem({ islem: 'durdur', id, neden: T('simuleNeden') })) await islem({ islem: 'olustur', baslik: g.baslik, ajan: g.ajan, oncelik: g.oncelik, yurutme: 'simulasyon' }, T('b.simule')); break; }
    case 'ata': case 'ata-baslat': {
      const baslik = deger('ay-baslik'); if (!baslik) { bildir(T('baslikGerekli'), 'hata'); break; }
      const g = await islem({ islem: 'olustur', baslik, aciklama: deger('ay-aciklama'), ajan: id, oncelik: deger('ay-oncelik') || 'normal', kuyruk: !!govde.querySelector('#ay-kuyruk')?.checked }, T('b.atandi'));
      if (g) { temizle('ay-baslik', 'ay-aciklama'); if (b.dataset.eylem === 'ata-baslat' && g.durum === 'atandi') await islem({ islem: 'baslat', id: g.id }, T('b.basladi')); }
      break;
    }
    case 'akis': { const konu = deger('ay-konu'); if (!konu) { bildir(T('konuGerekli'), 'hata'); break; } if (await islem({ islem: 'is-akisi', sablon: deger('ay-sablon') || 'otegezegen-adayi', konu, yurutme: b.dataset.y }, T('b.akis'))) temizle('ay-konu'); break; }
    case 'sim-baslat': { const s = await islem({ islem: 'simulasyon-baslat' }); if (s) bildir(T('b.simAcildi', { n: s.acilan.length })); break; }
    case 'sim-durdur': { const s = await islem({ islem: 'simulasyon-durdur' }); if (s) bildir(T('b.simDurdu', { n: s.durdurulan })); break; }
    case 'mesaj': {
      const [gonderen, alici, metin] = [deger('ay-gonderen'), deger('ay-alici'), deger('ay-metin')]; if (!gonderen || !alici || !metin) { bildir(T('mesajEksik'), 'hata'); break; }
      try { await apiPost('/api/iletisim', { gonderen, alici, metin }); bildir(T('b.mesaj')); temizle('ay-metin'); await yukle(true); } catch (h) { bildir(h.message, 'hata'); }
      break;
    }
  }
}

export function ajanProfil(id) { S.profil = id; S.profilVeri = null; ciz(); if (govde) govde.scrollTop = 0; yukle(true); }

// kabuk.js bölüm sözleşmesi: { guncelle, kapat }
export function ajanlarBolumu(g) {
  govde = g; g.classList.add('bolum-govde', 'ay');
  g.addEventListener('click', tikla);
  g.addEventListener('keydown', (e) => { if (e.key === 'Enter' && e.target.matches('tr[data-profil],tr[data-departman]')) e.target.click(); });
  g.addEventListener('input', (e) => { const s = e.target.dataset?.suz; if (s) { S[s] = e.target.value; ciz(); } });
  const birak = dinle('gorevler', () => yukle());
  ciz(); yukle(true);
  return { guncelle: ciz, kapat: () => { birak(); if (govde === g) govde = null; } };
}
