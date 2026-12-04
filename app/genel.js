// Astronomer Observatory — genel (herkese açık) salt okunur sürüm katmanı.
// Yalnızca statik yayın derlemesinde (scripts/yayin-derle.mjs) sayfaya eklenir; yerel kurulumda yüklenmez.
// Sunucu olmadan çalışabilmesi için /api/ çağrılarını derleme anındaki anlık görüntülerden yanıtlar,
// yazma işlemlerini reddeder ve canlı olay akışının (SSE) yerine anlık görüntüyü veren bir vekil koyar.
(() => {
  const A = window.AO_GENEL; if (!A) return;
  const asilFetch = window.fetch.bind(window), AsilES = window.EventSource;
  const en = () => { try { return localStorage.getItem('ao.dil') === 'en'; } catch { return false; } };
  const L = (tr, eng) => (en() ? eng : tr);
  const yanit = (govde, durum = 200) => new Response(JSON.stringify(govde), { status: durum, headers: { 'Content-Type': 'application/json; charset=utf-8' } });
  const dosya = (yol) => asilFetch(`${A.taban}veri/${yol}`, { cache: 'no-cache' });
  const bas = performance.now();

  window.fetch = (girdi, secenek = {}) => {
    let url; try { url = new URL(typeof girdi === 'string' ? girdi : girdi.url, location.href); } catch { return asilFetch(girdi, secenek); }
    const i = url.pathname.indexOf('/api/'); if (i < 0 || url.origin !== location.origin) return asilFetch(girdi, secenek);
    const yol = url.pathname.slice(i + 5), yontem = (secenek.method ?? (typeof girdi === 'string' ? 'GET' : girdi.method) ?? 'GET').toUpperCase();
    if (yontem !== 'GET') return Promise.resolve(yanit({ ok: false, mesaj: L('Genel önizleme salt okunurdur; bu işlem yalnızca yerel kurulumda yapılabilir.', 'The public preview is read-only; this action is only available in a local installation.') }, 403));
    if (yol === 'state') return dosya('state.json');
    if (yol === 'arastirma') return dosya('arastirma.json');
    if (yol === 'mesaj') return Promise.resolve(yanit({ ok: true, mesajlar: [] }));
    // Görev veritabanı genel sürümde yayınlanmaz: görev, iletişim ve rapor listeleri boş döner, özet anlık görüntüden hesaplanır
    if (yol === 'gorevler') return Promise.resolve(yanit({ ok: true, gorevler: [], isAkislari: [] }));
    if (yol === 'iletisim') return Promise.resolve(yanit({ ok: true, mesajlar: [] }));
    if (yol === 'kayit') return dosya('state.json').then((r) => r.json()).then((d) => yanit({ ok: true, departmanlar: d.departmanlar ?? [], ajanlar: d.ajanlar ?? [], uyarilar: [], isAkislari: [] }));
    if (yol === 'profil') return dosya('state.json').then((r) => r.json()).then((d) => { const a = (d.ajanlar ?? []).find((x) => x.id === url.searchParams.get('ajan')); return a ? yanit({ ok: true, ajan: a, zincir: [], altlar: [], performans: a.sayac ?? {}, gorevler: [], mesajlar: [], raporlar: [] }) : yanit({ ok: false, mesaj: L('Bulunamadı.', 'Not found.') }, 404); });
    if (yol === 'sistem') return Promise.resolve(yanit({ ok: true, calismaSuresi: Math.round((performance.now() - bas) / 1000), bellek: { rss: 0, yigin: 0, yiginToplam: 0 }, sseIstemci: 0, onbellek: Object.keys(A.gok).length, cagrilar: [], node: '—', platform: L('statik yayın', 'static site'), zaman: new Date().toISOString() }));
    if (yol.startsWith('gok/')) {
      const anahtar = yol.slice(4) + url.search, kayit = A.gok[anahtar] ?? A.gok[yol.slice(4)];
      if (kayit && (A.gok[anahtar] || !url.search || yol === 'gok/apod')) return dosya(kayit);
      return Promise.resolve(yanit({ ok: false, mesaj: L('Bu canlı sorgu genel önizlemede kapalıdır; yerel kurulumda NASA, SIMBAD, Gaia ve MAST sorguları çalışır.', 'This live query is disabled in the public preview; NASA, SIMBAD, Gaia and MAST queries work in a local installation.') }, 503));
    }
    return Promise.resolve(yanit({ ok: false, mesaj: L('Bulunamadı.', 'Not found.') }, 404));
  };

  // Canlı olay akışı yerine: bağlantı açılır, anlık görüntü bir kez gönderilir, ardından yalnızca canlılık sinyali
  class AnlikGoruntuAkisi extends EventTarget {
    constructor(url) {
      super(); this.url = url; this.readyState = 0; this.withCredentials = false;
      setTimeout(async () => {
        if (this.readyState === 2) return;
        this.readyState = 1; this.dispatchEvent(new Event('open'));
        try { this.dispatchEvent(new MessageEvent('durum', { data: await (await dosya('state.json')).text() })); } catch { /* anlık görüntü zaten /api/state ile alındı */ }
        this._z = setInterval(() => this.dispatchEvent(new MessageEvent('ping', { data: '{}' })), 15000);
      }, 60);
    }
    close() { this.readyState = 2; clearInterval(this._z); }
  }
  const Vekil = function (url, secenek) { return String(url).includes('/api/events') ? new AnlikGoruntuAkisi(url) : new AsilES(url, secenek); };
  Object.assign(Vekil, { CONNECTING: 0, OPEN: 1, CLOSED: 2 }); Vekil.prototype = AsilES?.prototype;
  window.EventSource = Vekil;

  // Arayüz: bağlantı göstergesi "canlı" yerine genel önizlemeyi belirtir; mesai düğmesi gizlenir
  const etiket = () => document.documentElement.style.setProperty('--genel-etiket', JSON.stringify(L(`Genel önizleme · salt okunur · ${A.tarih}`, `Public preview · read-only · ${A.tarihEn}`)));
  const stil = document.createElement('style');
  stil.textContent = '#c-baglanti-metin{font-size:0!important}#c-baglanti-metin::after{content:var(--genel-etiket);font-size:12px}#c-baglanti .nokta{background:#2f6fd6!important;box-shadow:0 0 0 3px rgba(47,111,214,.15)!important}#mesai-dugme{display:none!important}@media (max-width:759px){#c-mesai{display:none!important}}';
  document.head.append(stil); etiket(); addEventListener('ao:dil', etiket);
})();
