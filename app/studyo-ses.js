// Astronomer Observatory — Video Stüdyosu: ses motoru.
// Kullanıcının yüklediği ses dosyaları + tamamen sentezlenen (telifsiz) atmosfer ve geçiş efektleri.
// Aynı grafik hem canlı önizlemede (AudioContext) hem de dışa aktarmada (OfflineAudioContext) kurulur.

import { TERCIH } from './tercihler.js';

const HIZ = 48000;
// Canlı önizleme seviyesi: Ayarlar → Ses bölümündeki ana ve sinematik seviyeler (dışa aktarılan filmi etkilemez)
const onizlemeSeviyesi = () => { const a = { ana: 0.8, sinematik: 0.8, sessiz: false, ...(TERCIH.sesAyar ?? {}) }; return a.sessiz ? 0 : Math.min(1.25, (a.ana / 0.8) * (a.sinematik / 0.8)); };
let kimlik = 1;

function gurultu(ac, sn = 2) {
  const t = ac.createBuffer(1, Math.floor(ac.sampleRate * sn), ac.sampleRate), d = t.getChannelData(0);
  let s = 12345; for (let i = 0; i < d.length; i++) { s = (s * 1664525 + 1013904223) >>> 0; d[i] = (s / 4294967296) * 2 - 1; }
  return t;
}
// Uzay/bilim atmosferi: açık beşli üzerine kurulu, yavaş soluk alan pad (Dsus2)
function atmosfer(ac, hedef, t0, toplam, simdi, seviye) {
  const bit = simdi + Math.max(0.1, toplam - t0), cikis = ac.createGain(), suz = ac.createBiquadFilter(), dugumler = [];
  suz.type = 'lowpass'; suz.frequency.value = 900; suz.Q.value = 0.4;
  const lfo = ac.createOscillator(), lfoK = ac.createGain(); lfo.frequency.value = 0.045; lfoK.gain.value = 380; lfo.connect(lfoK).connect(suz.frequency); lfo.start(simdi); lfo.stop(bit); dugumler.push(lfo);
  // Zarf: 4 sn giriş, son 5 sn çıkış; kapanıştan önce hafif yükseliş
  const z = (t) => Math.min(1, t / 4) * Math.min(1, Math.max(0, (toplam - t) / 5)) * (1 + 0.25 * Math.max(0, Math.min(1, (t - toplam + 16) / 8)));
  cikis.gain.setValueAtTime(z(t0) * seviye, simdi);
  for (let t = Math.ceil(t0); t <= toplam; t++) cikis.gain.linearRampToValueAtTime(z(t) * seviye, simdi + (t - t0));
  [[73.42, 0.2, -0.3], [110, 0.17, 0.3], [146.83, 0.13, -0.5], [164.81, 0.1, 0.5], [220, 0.08, 0], [329.63, 0.035, -0.6], [440, 0.022, 0.6]].forEach(([f, g, p], i) => {
    for (const [tip, det, k] of [['sine', -4, 1], ['triangle', 5, 0.35]]) {
      const o = ac.createOscillator(), kz = ac.createGain(), pan = ac.createStereoPanner();
      o.type = tip; o.frequency.value = f; o.detune.value = det + i * 1.5; kz.gain.value = g * k; pan.pan.value = p;
      const tr = ac.createOscillator(), trK = ac.createGain(); tr.frequency.value = 0.07 + i * 0.023; trK.gain.value = g * k * 0.35; tr.connect(trK).connect(kz.gain); tr.start(simdi); tr.stop(bit);
      o.connect(kz).connect(pan).connect(suz); o.start(simdi); o.stop(bit); dugumler.push(o, tr);
    }
  });
  const hava = ac.createBufferSource(), hS = ac.createBiquadFilter(), hK = ac.createGain();
  hava.buffer = gurultu(ac, 3); hava.loop = true; hS.type = 'bandpass'; hS.frequency.value = 5200; hS.Q.value = 0.6; hK.gain.value = 0.012;
  hava.connect(hS).connect(hK).connect(cikis); hava.start(simdi); hava.stop(bit); dugumler.push(hava);
  suz.connect(cikis).connect(hedef);
  return dugumler;
}
// Geçiş efekti: süzgeçten geçen gürültü süpürmesi (whoosh)
function supurme(ac, hedef, an, seviye) {
  const k = ac.createBufferSource(), s = ac.createBiquadFilter(), g = ac.createGain(), bas = an - 0.9;
  k.buffer = gurultu(ac, 2.2); s.type = 'bandpass'; s.Q.value = 0.9;
  s.frequency.setValueAtTime(180, bas); s.frequency.exponentialRampToValueAtTime(2600, an); s.frequency.exponentialRampToValueAtTime(320, an + 1.1);
  g.gain.setValueAtTime(0.0001, bas); g.gain.exponentialRampToValueAtTime(0.16 * seviye, an); g.gain.exponentialRampToValueAtTime(0.0001, an + 1.1);
  k.connect(s).connect(g).connect(hedef); k.start(bas); k.stop(an + 1.2);
  return [k];
}
// Logo vuruşu: derin, yumuşak darbe
function vurus(ac, hedef, an, seviye) {
  const o = ac.createOscillator(), g = ac.createGain();
  o.type = 'sine'; o.frequency.setValueAtTime(72, an); o.frequency.exponentialRampToValueAtTime(36, an + 2.4);
  g.gain.setValueAtTime(0.0001, an); g.gain.exponentialRampToValueAtTime(0.5 * seviye, an + 0.05); g.gain.exponentialRampToValueAtTime(0.0001, an + 3);
  o.connect(g).connect(hedef); o.start(an); o.stop(an + 3.1);
  return [o];
}

export class SesMotoru {
  constructor() { this.klipler = []; this.ac = null; this.calan = null; }
  baglam() { if (!this.ac) this.ac = new AudioContext({ sampleRate: HIZ }); return this.ac; }
  async dosyaEkle(dosya) {
    const tampon = await this.baglam().decodeAudioData(await dosya.arrayBuffer());
    const k = { id: kimlik++, ad: dosya.name, tampon, bas: 0, ses: 0.8, giris: 1.5, cikis: 2.5 };
    this.klipler.push(k); return k;
  }
  sil(id) { this.klipler = this.klipler.filter((k) => k.id !== id); }
  // zaman: { toplam, sinirlar: [{ t, ses, gecis, logo }] } — film zaman bilgisi; ayar: film.ses
  kur(ac, cikisDugumu, zaman, ayar, t0 = 0, simdi = ac.currentTime) {
    const dugumler = [], sinir = ac.createDynamicsCompressor(), ana = ac.createGain();
    sinir.threshold.value = -8; sinir.knee.value = 10; sinir.ratio.value = 6; sinir.attack.value = 0.005; sinir.release.value = 0.3;
    ana.connect(sinir).connect(cikisDugumu);
    // Sahne bazında ses seviyesi: sınırlarda 0,5 sn'lik yumuşak geçiş
    const s = zaman.sinirlar, seviye = (t) => { let v = s[0]?.ses ?? 1; for (const x of s) if (x.t <= t) v = x.ses; return v; };
    ana.gain.setValueAtTime(seviye(t0) * ayar.ana, simdi);
    for (const x of s) if (x.t > t0) { ana.gain.setValueAtTime(seviye(x.t - 0.001) * ayar.ana, simdi + Math.max(0, x.t - 0.25 - t0)); ana.gain.linearRampToValueAtTime(x.ses * ayar.ana, simdi + (x.t + 0.25 - t0)); }
    for (const k of this.klipler) {
      const son = k.bas + k.tampon.duration; if (son <= t0 || k.bas >= zaman.toplam) continue;
      const src = ac.createBufferSource(), g = ac.createGain(), atla = Math.max(0, t0 - k.bas), bas = simdi + Math.max(0, k.bas - t0), bitis = Math.min(son, zaman.toplam);
      src.buffer = k.tampon;
      g.gain.setValueAtTime(atla > 0 || k.giris <= 0 ? k.ses : 0.0001, bas);
      if (atla === 0 && k.giris > 0) g.gain.linearRampToValueAtTime(k.ses, bas + k.giris);
      if (k.cikis > 0) { g.gain.setValueAtTime(k.ses, simdi + Math.max(0, bitis - k.cikis - t0)); g.gain.linearRampToValueAtTime(0.0001, simdi + Math.max(0.01, bitis - t0)); }
      src.connect(g).connect(ana); src.start(bas, atla, Math.max(0.01, bitis - k.bas - atla)); dugumler.push(src);
    }
    if (ayar.atmosfer > 0 && zaman.toplam - t0 > 0.2) dugumler.push(...atmosfer(ac, ana, t0, zaman.toplam, simdi, ayar.atmosfer * 0.55));
    if (ayar.efekt > 0) for (const x of s) {
      if (x.gecis && x.t - 0.9 >= t0) dugumler.push(...supurme(ac, ana, simdi + (x.t - t0), ayar.efekt));
      if (x.logo && x.t + 0.4 >= t0) dugumler.push(...vurus(ac, ana, simdi + Math.max(0, x.t + 0.4 - t0), ayar.efekt));
    }
    return { dugumler, ana };
  }
  // Canlı önizleme
  async cal(zaman, ayar, t0) {
    this.durdur();
    const ac = this.baglam(); if (ac.state === 'suspended') { try { await ac.resume(); } catch { /* kullanıcı etkileşimi gerekebilir */ } }
    const cikis = ac.createGain(); cikis.gain.value = onizlemeSeviyesi(); cikis.connect(ac.destination);
    this.calan = this.kur(ac, cikis, zaman, ayar, t0, ac.currentTime + 0.05);
  }
  durdur() {
    if (!this.calan) return;
    const { dugumler, ana } = this.calan; this.calan = null;
    try { ana.gain.cancelScheduledValues(0); ana.gain.setTargetAtTime(0, this.ac.currentTime, 0.03); } catch { /* yok say */ }
    setTimeout(() => { for (const d of dugumler) { try { d.stop(); } catch { /* başlamamış olabilir */ } try { d.disconnect(); } catch { /* yok say */ } } try { ana.disconnect(); } catch { /* yok say */ } }, 150);
  }
  // Dışa aktarma miksajı → AudioBuffer (48 kHz, stereo)
  async miksle(zaman, ayar) {
    const ac = new OfflineAudioContext(2, Math.ceil(zaman.toplam * HIZ), HIZ);
    this.kur(ac, ac.destination, zaman, ayar, 0, 0);
    return ac.startRendering();
  }
  sesVar(ayar) { return this.klipler.length > 0 || ayar.atmosfer > 0 || ayar.efekt > 0; }
}
