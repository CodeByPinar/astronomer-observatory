// Astronomer Observatory — Video Stüdyosu.
// Mevcut Three.js sahnesini kullanarak sinematik kamera rotaları, sahne/zaman çizelgesi düzenleme,
// görüntü efektleri (renk, alan derinliği, gren, vinyet, mercek parlaması), başlıklar, ses miksajı ve
// gerçek MP4 dışa aktarma sağlar. Stüdyo kapalıyken sahneye hiçbir etkisi yoktur; açıkken kamera,
// çatı görünürlüğü ve ortam durumu geçici olarak devralınır ve kapanışta geri yüklenir.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';
import { BokehPass } from 'three/addons/postprocessing/BokehPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { Mp4Kaydedici, videoAyariSec, sesAyariSec, onerilenBitHizi, webCodecsVar } from './studyo-mp4.js?v=1';
import { SesMotoru } from './studyo-ses.js?v=1';

const PI = Math.PI, lerp = (a, b, t) => a + (b - a) * t, sinirla = (x, a, b) => Math.max(a, Math.min(b, x));
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const BICIMLER = { '1080p': [1920, 1080, '1920×1080 · Full HD'], '4k': [3840, 2160, '3840×2160 · 4K'], dikey: [1080, 1920, '1080×1920 · Dikey'], kare: [1080, 1080, '1080×1080 · Kare'] };
const mmFov = (mm) => THREE.MathUtils.radToDeg(2 * Math.atan(12 / mm));
const yield_ = () => new Promise((r) => { const k = new MessageChannel(); k.port1.onmessage = () => r(); k.port2.postMessage(0); });
const zamanYaz = (s) => `${String(Math.floor(s / 60)).padStart(2, '0')}:${(s % 60).toFixed(1).padStart(4, '0')}`;

// Sinema geçişi: renk düzenleme (soğuk mavi / koyu lacivert gölgeler, doğal beyazlar), vinyet, gren, mercek parlaması
const SinemaShader = {
  uniforms: { tDiffuse: { value: null }, uCoz: { value: new THREE.Vector2(1920, 1080) }, uOran: { value: 16 / 9 }, uZaman: { value: 0 }, uGren: { value: 0.3 }, uVinyet: { value: 0.4 }, uSoguk: { value: 0.6 }, uKontrast: { value: 0.25 }, uDoygunluk: { value: 0.92 }, uFlare: { value: 0.5 }, uGunes: { value: new THREE.Vector3(0.5, 0.5, 0) } },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: `uniform sampler2D tDiffuse; uniform vec2 uCoz; uniform float uOran, uZaman, uGren, uVinyet, uSoguk, uKontrast, uDoygunluk, uFlare; uniform vec3 uGunes; varying vec2 vUv;
    float karma(vec2 p){ vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
    float parlak(vec2 uv){ return dot(texture2D(tDiffuse, clamp(uv, 0.001, 0.999)).rgb, vec3(0.3333)); }
    void main(){
      vec3 c = texture2D(tDiffuse, vUv).rgb;
      if (uFlare > 0.001 && uGunes.z > 0.5) {
        vec2 g = uGunes.xy, o = vec2(0.012 / uOran, 0.012);
        float gor = smoothstep(0.8, 0.98, 0.2 * (parlak(g) + parlak(g + o) + parlak(g - o) + parlak(g + o * vec2(1.0, -1.0)) + parlak(g - o * vec2(1.0, -1.0))));
        vec2 a = vec2(uOran, 1.0), d = (vUv - g) * a; float r = length(d);
        float hale = exp(-r * 7.5) * 0.42 + exp(-r * 34.0) * 0.5;
        float cizgi = exp(-abs(d.y) * 70.0) * exp(-abs(d.x) * 2.4) * 0.18;
        vec2 eksen = vec2(0.5) - g; float hayalet = 0.0;
        hayalet += smoothstep(0.06, 0.045, length((vUv - (g + eksen * 0.55)) * a)) * 0.05;
        hayalet += smoothstep(0.11, 0.09, length((vUv - (g + eksen * 1.25)) * a)) * 0.035;
        hayalet += smoothstep(0.035, 0.02, length((vUv - (g + eksen * 1.7)) * a)) * 0.07;
        hayalet += smoothstep(0.2, 0.17, length((vUv - (g + eksen * 2.05)) * a)) * 0.02;
        c += (vec3(1.0, 0.97, 0.92) * (hale + cizgi) + vec3(0.62, 0.78, 1.0) * hayalet) * uFlare * gor;
      }
      float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
      c = mix(vec3(l), c, uDoygunluk);
      vec3 serin = c * mix(vec3(0.88, 0.96, 1.1), vec3(1.0, 1.0, 0.992), smoothstep(0.04, 0.78, l)) + vec3(0.0, 0.005, 0.022) * (1.0 - l);
      c = mix(c, serin, uSoguk);
      c = mix(c, c * c * (3.0 - 2.0 * c), uKontrast);
      float v = smoothstep(0.38, 1.02, length((vUv - 0.5) * vec2(1.0, 1.0)) * 1.5);
      c *= 1.0 - uVinyet * 0.72 * v;
      float n = karma(floor(vUv * uCoz) + fract(uZaman * 7.13) * 911.0) - 0.5;
      c += n * uGren * 0.075 * (1.0 - 0.55 * l);
      gl_FragColor = vec4(clamp(c, 0.0, 1.0), 1.0);
    }`,
};

let sayac = 1;
const cift = (tr, en) => ({ tr, en });
const yeniSahne = (o = {}) => ({
  id: `s${Date.now().toString(36)}${sayac++}`, ad: cift('Yeni sahne', 'New scene'), sure: 6,
  p0: [120, 70, 170], h0: [0, 4, -5], p1: [100, 60, 150], h1: [0, 4, -5], f0: 35, f1: 35,
  yol: 'dogrusal', aci: 30, egri: 'yumusak', gece: 0, cati: true,
  gecis: { tur: 'cozul', sure: 1.2 }, baslik: cift('', ''), alt: cift('', ''), konum: 'altSol', stil: 'normal',
  dof: { acik: false, guc: 0.5, odak: null }, ses: 1, ...o,
});

export function studyoKur(c) {
  const { sahne, kamera, renderer, kontroller, aoDisi, MOBIL } = c;
  const L = (tr, en) => (c.dil() === 'en' ? en : tr);
  const ses = new SesMotoru();
  const S = { acik: false, mesgul: null, oynuyor: false, tam: false, T: 0, simT: 0, secili: null, sekme: 'sahne', serbest: false, serbestMm: 35, gece: -1, cati: null, onceki: null, sonuc: null, hata: null, tuslar: {}, render: null, onizW: 0, onizH: 0 };
  let film = null, kok = null, oniz = null, og = null, stKontrol = null, cmp = null, gtao = null, bokeh = null, sinema = null, catiGrup = null;

  // ------------------------------------------------------------
  // Hazır açılar ve senaryolar (oda-yerel koordinatlar dünya koordinatına çevrilir)
  // ------------------------------------------------------------
  const oda = (id, x, y, z) => { const o = c.ODA[id], v = new THREE.Vector3(x, 0, z).applyMatrix4(o.R); return [+v.x.toFixed(2), +(y + (o.y ?? 0)).toFixed(2), +v.z.toFixed(2)]; };
  const K = c.KUBBE;
  const HAZIR = {
    havadan: () => ({ ad: cift('Kampüs · havadan geniş açı', 'Campus · aerial wide'), sure: 9, p0: [178, 108, 236], h0: [2, 0, 2], p1: [124, 70, 172], h1: [0, 4, -6], f0: 28, f1: 30 }),
    kubbeYaklas: () => ({ ad: cift('Ana kubbeye yaklaşma', 'Approach to the main dome'), sure: 8, p0: [66, 27, 22], h0: [K.cx, 8, K.cz], p1: [27, 13.5, -9], h1: [K.cx, 9, K.cz], f0: 35, f1: 42, dof: { acik: true, guc: 0.35, odak: null } }),
    kubbeYorunge: () => ({ ad: cift('Kubbe çevresinde yörünge', 'Orbit around the dome'), sure: 9, yol: 'yorunge', aci: 55, p0: [K.cx + 34, 12, K.cz - 16], h0: [K.cx, 8, K.cz], p1: [K.cx + 30, 15, K.cz - 14], h1: [K.cx, 8.5, K.cz], f0: 35, f1: 35 }),
    anaKapi: () => ({ ad: cift('Ana kapı', 'Main gate'), sure: 7, p0: [86, 3.2, 160], h0: [80, 4.4, 126], p1: [83, 4.6, 144], h1: [80, 4.6, 126], f0: 28, f1: 32 }),
    meydan: () => ({ ad: cift('Giriş meydanı', 'Entrance plaza'), sure: 7, p0: [46, 4, 40], h0: [6, 3.5, 6], p1: [34, 3, 30], h1: [2, 4, 2], f0: 28, f1: 28 }),
    otopark: () => ({ ad: cift('Otopark · alçak uçuş', 'Parking · low flyover'), sure: 7, p0: [30, 2.2, 49], h0: [56, 0.8, 55], p1: [42, 3.4, 51], h1: [66, 0.8, 58], f0: 35, f1: 35, dof: { acik: true, guc: 0.4, odak: 9 } }),
    laboratuvar: () => ({ ad: cift('Araştırma kanadı · kesit', 'Research wing · cutaway'), sure: 8, cati: false, p0: [-20, 15, 17], h0: [-27, 1, -7], p1: [-50, 13, 17], h1: [-54, 1, -7], f0: 30, f1: 30 }),
    koridor: () => ({ ad: cift('Koridor yürüyüşü', 'Corridor walkthrough'), sure: 8, egri: 'dogrusal', p0: [-13, 1.65, 0], h0: [-60, 1.55, 0], p1: [-44, 1.65, 0], h1: [-80, 1.5, 0], f0: 22, f1: 22 }),
    kontrol: () => ({ ad: cift('Uzay Görev Kontrol Merkezi', 'Mission Control Center'), sure: 7, p0: oda('kontrol', -5.4, 2.5, 4.6), h0: oda('kontrol', 0.5, 1.5, -5), p1: oda('kontrol', 4.6, 2.1, 3.6), h1: oda('kontrol', -0.5, 1.6, -5), f0: 24, f1: 26 }),
    veri: () => ({ ad: cift('Veri Analiz Merkezi', 'Data Analysis Center'), sure: 7, p0: oda('veri', -4.4, 1.7, 4.2), h0: oda('veri', 0.6, 1.5, -5.6), p1: oda('veri', 2.6, 1.6, 1.4), h1: oda('veri', -0.4, 1.6, -5.8), f0: 28, f1: 38, dof: { acik: true, guc: 0.45, odak: null } }),
    teleskop: () => ({ ad: cift('Ana teleskop · kubbe içi', 'Main telescope · inside the dome'), sure: 9, yol: 'yorunge', aci: 70, gece: 1, p0: [K.cx + 7.4, 2.6, K.cz + 5.2], h0: [K.cx, 4.6, K.cz], p1: [K.cx + 6.6, 3.6, K.cz + 4.6], h1: [K.cx, 5.2, K.cz], f0: 22, f1: 24 }),
    gezegen: () => ({ ad: cift('Gezegen Bilimleri Merkezi', 'Planetary Science'), sure: 7, p0: [-24.6, 1.75, 5.6], h0: [-34.3, 1.25, 8.4], p1: [-29.4, 1.55, 9.6], h1: [-34.3, 1.2, 11.6], f0: 30, f1: 38, dof: { acik: true, guc: 0.45, odak: null } }),
    arastirma: () => ({ ad: cift('Astronomi Araştırma Merkezi', 'Astronomy Research'), sure: 6, p0: oda('arastirma', 4.6, 1.75, 4.4), h0: oda('arastirma', -1.6, 1.2, -2.4), p1: oda('arastirma', 1.2, 1.6, 3.2), h1: oda('arastirma', -2.6, 1.2, -2.6), f0: 28, f1: 32, dof: { acik: true, guc: 0.4, odak: null } }),
    gozlemSahasi: () => ({ ad: cift('Gözlem sahası · gece', 'Observatory field · night'), sure: 8, gece: 1, p0: [40, 2.2, -62], h0: [0, 5, -88], p1: [28, 3, -66], h1: [-6, 6, -88], f0: 24, f1: 24 }),
    geceHavadan: () => ({ ad: cift('Kampüs · gece havadan', 'Campus · night aerial'), sure: 9, gece: 1, yol: 'yorunge', aci: 26, p0: [-118, 58, 150], h0: [0, 2, 8], p1: [-104, 50, 132], h1: [0, 3, 4], f0: 28, f1: 30 }),
    gokyuzu: () => ({ ad: cift('Gece gökyüzü', 'Night sky'), sure: 6, gece: 1, p0: [0, 30, 40], h0: [-26, 112, 104], p1: [0, 30, 40], h1: [14, 112, 100], f0: 24, f1: 24 }),
  };
  const SENARYOLAR = {
    tanitim: {
      ad: cift('Tanıtım filmi (≈80 sn)', 'Promo film (≈80 s)'),
      uret: () => [
        yeniSahne({ ...HAZIR.gokyuzu(), ad: cift('Açılış · logo', 'Opening · logo'), sure: 6.5, stil: 'logo', konum: 'orta', gecis: { tur: 'karart', sure: 1.6 }, baslik: cift('Astronomer Observatory', 'Astronomer Observatory'), alt: cift('Gözlemin Sınırlarının Ötesinde', 'Beyond the Limits of Observation'), ses: 1 }),
        yeniSahne({ ...HAZIR.havadan(), sure: 9, gecis: { tur: 'cozul', sure: 1.8 }, baslik: cift('Yapay Zekâ ile Astronominin Buluştuğu Yer', 'Where Artificial Intelligence Meets Astronomy'), alt: cift('Araştırma kampüsü', 'Research campus') }),
        yeniSahne({ ...HAZIR.kubbeYaklas(), sure: 8, gecis: { tur: 'cozul', sure: 1.4 }, baslik: cift('Ana Gözlemevi Kubbesi', 'Main Observatory Dome'), alt: cift('1 m sınıfı optik teleskop', '1 m class optical telescope') }),
        yeniSahne({ ...HAZIR.laboratuvar(), sure: 7.5, gecis: { tur: 'cozul', sure: 1.4 }, baslik: cift('Araştırma Laboratuvarları', 'Research Laboratories'), alt: cift('Yapay zekâ ajanları iş başında', 'AI agents at work') }),
        yeniSahne({ ...HAZIR.koridor(), sure: 6, gecis: { tur: 'cozul', sure: 1.2 } }),
        yeniSahne({ ...HAZIR.kontrol(), sure: 7, gecis: { tur: 'cozul', sure: 1.2 }, baslik: cift('Uzay Görev Kontrol Merkezi', 'Mission Control Center'), alt: cift('Görev takibi · gözlem koşulları', 'Mission tracking · observing conditions') }),
        yeniSahne({ ...HAZIR.veri(), sure: 6.5, gecis: { tur: 'cozul', sure: 1.2 }, baslik: cift('Veri Analiz Merkezi', 'Data Analysis Center'), alt: cift('Bilimsel veriden bilgiye', 'From scientific data to insight') }),
        yeniSahne({ ...HAZIR.gezegen(), sure: 6.5, gecis: { tur: 'cozul', sure: 1.2 }, baslik: cift('Gezegen Bilimleri · Astronomi Araştırmaları', 'Planetary Science · Astronomy Research'), alt: cift('', '') }),
        yeniSahne({ ...HAZIR.teleskop(), sure: 8, gecis: { tur: 'karart', sure: 1.6 }, baslik: cift('Keşfet. Öğren. Anla.', 'Explore. Discover. Understand.'), alt: cift('Gece gözlemi', 'Night observation') }),
        yeniSahne({ ...HAZIR.geceHavadan(), sure: 8.5, gecis: { tur: 'cozul', sure: 1.6 }, baslik: cift('Karanlık gökyüzü, aydınlık zihinler', 'Dark skies, bright minds'), alt: cift('', '') }),
        yeniSahne({ ...HAZIR.gokyuzu(), ad: cift('Kapanış · logo', 'Closing · logo'), sure: 7, p0: [K.cx + 15, 2.6, K.cz - 31], h0: [K.cx, 12, K.cz], p1: [K.cx + 13, 2.8, K.cz - 29], h1: [K.cx + 2, 86, K.cz + 28], stil: 'logo', konum: 'orta', gecis: { tur: 'cozul', sure: 1.8 }, baslik: cift('Astronomer Observatory', 'Astronomer Observatory'), alt: cift('Evrene Yeni Bir Bakış', 'A New Perspective on the Universe') }),
      ],
    },
    dikey: {
      ad: cift('Kısa dikey tanıtım (≈30 sn)', 'Short vertical teaser (≈30 s)'), bicim: 'dikey',
      uret: () => [
        yeniSahne({ ...HAZIR.gokyuzu(), sure: 4, stil: 'logo', konum: 'orta', gecis: { tur: 'karart', sure: 1.2 }, baslik: cift('Astronomer Observatory', 'Astronomer Observatory'), alt: cift('Gözlemin Sınırlarının Ötesinde', 'Beyond the Limits of Observation') }),
        yeniSahne({ ...HAZIR.kubbeYorunge(), sure: 6, gecis: { tur: 'cozul', sure: 1.2 }, baslik: cift('Yapay Zekâ ile Astronomi', 'AI Meets Astronomy'), alt: cift('', '') }),
        yeniSahne({ ...HAZIR.kontrol(), sure: 5, gecis: { tur: 'cozul', sure: 1 }, baslik: cift('Görev Kontrol', 'Mission Control'), alt: cift('', '') }),
        yeniSahne({ ...HAZIR.teleskop(), sure: 6, gecis: { tur: 'cozul', sure: 1 }, baslik: cift('Keşfet. Öğren. Anla.', 'Explore. Discover. Understand.'), alt: cift('', '') }),
        yeniSahne({ ...HAZIR.geceHavadan(), sure: 5, gecis: { tur: 'cozul', sure: 1 } }),
        yeniSahne({ ...HAZIR.gokyuzu(), sure: 4.5, stil: 'logo', konum: 'orta', gecis: { tur: 'cozul', sure: 1.2 }, baslik: cift('Astronomer Observatory', 'Astronomer Observatory'), alt: cift('Evrene Yeni Bir Bakış', 'A New Perspective on the Universe') }),
      ],
    },
    gece: {
      ad: cift('Gece gözlemi (≈25 sn)', 'Night observation (≈25 s)'),
      uret: () => [
        yeniSahne({ ...HAZIR.gozlemSahasi(), sure: 8, gecis: { tur: 'karart', sure: 1.5 }, baslik: cift('Gözlem Sahası', 'Observatory Field'), alt: cift('Kısık kırmızı ışık · karanlık gökyüzü', 'Dim red light · dark skies') }),
        yeniSahne({ ...HAZIR.teleskop(), sure: 9, gecis: { tur: 'cozul', sure: 1.5 } }),
        yeniSahne({ ...HAZIR.geceHavadan(), sure: 8, gecis: { tur: 'cozul', sure: 1.5 }, baslik: cift('Keşfet. Öğren. Anla.', 'Explore. Discover. Understand.'), alt: cift('', '') }),
      ],
    },
  };
  const varsayilanFilm = () => ({ ad: 'Astronomer Observatory', dil: c.dil() === 'en' ? 'en' : 'tr', bicim: '1080p', fps: 30, kalite: 1, bulaniklik: 0, sahneler: SENARYOLAR.tanitim.uret(), fx: { soguk: 0.6, kontrast: 0.28, doygunluk: 0.92, vinyet: 0.42, gren: 0.3, flare: 0.5, dof: true, ao: true, serit: false }, ses: { atmosfer: 0.6, efekt: 0.6, ana: 0.9 } });
  const kaydet = () => { try { localStorage.setItem('ao-studyo-film', JSON.stringify(film)); } catch { /* depolama dolu olabilir */ } };
  const yukle = () => { try { const f = JSON.parse(localStorage.getItem('ao-studyo-film') || 'null'); if (f?.sahneler?.length) return { ...varsayilanFilm(), ...f, fx: { ...varsayilanFilm().fx, ...f.fx }, ses: { ...varsayilanFilm().ses, ...f.ses }, sahneler: f.sahneler.map((s) => yeniSahne(s)) }; } catch { /* bozuk kayıt */ } return varsayilanFilm(); };

  // ------------------------------------------------------------
  // Zaman çizelgesi ve kamera hesabı
  // ------------------------------------------------------------
  const toplam = () => film.sahneler.reduce((t, s) => t + s.sure, 0);
  const baslangiclar = () => { let t = 0; return film.sahneler.map((s) => { const b = t; t += s.sure; return b; }); };
  const gecisSuresi = (i) => { const s = film.sahneler[i]; if (i === 0) return s.gecis.tur === 'kes' ? 0 : Math.min(s.gecis.sure, s.sure * 0.5); if (s.gecis.tur === 'kes') return 0; return Math.min(s.gecis.sure, s.sure * 0.8, film.sahneler[i - 1].sure * 0.8); };
  const egri = (tur, u) => (tur === 'dogrusal' ? u : tur === 'yavasla' ? (u <= 0 ? 2 * u : u >= 1 ? 1 : 1 - (1 - u) * (1 - u)) : u <= 0 ? 0.22 * u : u >= 1 ? 1 + 0.22 * (u - 1) : 0.78 * u * u * (3 - 2 * u) + 0.22 * u);
  const _p = new THREE.Vector3(), _h = new THREE.Vector3(), _a = new THREE.Vector3(), _b = new THREE.Vector3();
  function kameraAl(s, u) {
    const e = egri(s.egri, u), oran = kamera.aspect;
    _h.fromArray(s.h0).lerp(_a.fromArray(s.h1 ?? s.h0), e);
    if (s.yol === 'yorunge') {
      const d0 = _a.fromArray(s.p0).sub(_b.fromArray(s.h0)), d1 = new THREE.Vector3().fromArray(s.p1 ?? s.p0).sub(_b.fromArray(s.h1 ?? s.h0));
      const r = lerp(Math.hypot(d0.x, d0.z), Math.hypot(d1.x, d1.z), e), y = lerp(d0.y, d1.y, e), aci = Math.atan2(d0.z, d0.x) + THREE.MathUtils.degToRad(s.aci) * e;
      _p.set(_h.x + Math.cos(aci) * r, _h.y + y, _h.z + Math.sin(aci) * r);
    } else _p.fromArray(s.p0).lerp(_a.fromArray(s.p1 ?? s.p0), e);
    // Dar (dikey/kare) kadrajda konu çerçevede kalsın diye dikey görüş açısı genişletilir
    const k = lerp(1, 1.75, sinirla((1.3 - oran) / (1.3 - 0.5625), 0, 1));
    const fov = THREE.MathUtils.radToDeg(2 * Math.atan(Math.tan(THREE.MathUtils.degToRad(mmFov(lerp(s.f0, s.f1, sinirla(e, 0, 1)))) / 2) * k));
    return { p: _p, h: _h, fov };
  }
  // t anındaki durum: etkin sahne(ler), çözülme oranı, kararma
  function durumAl(t) {
    const sh = film.sahneler, bas = baslangiclar(), T = toplam();
    t = sinirla(t, 0, Math.max(0, T - 1e-4));
    let i = sh.length - 1; while (i > 0 && bas[i] > t) i--;
    const s = sh[i], tau = t - bas[i], d = { a: { s, u: tau / s.sure, i, tau }, b: null, karisim: 0, siyah: 0 };
    const dg = gecisSuresi(i);
    if (i === 0) { if (dg > 0 && tau < dg) d.siyah = 1 - tau / dg; }
    else if (dg > 0 && tau < dg / 2) {
      if (s.gecis.tur === 'cozul') { const o = sh[i - 1]; d.a = { s: o, u: (o.sure + tau) / o.sure, i: i - 1, tau: o.sure + tau }; d.b = { s, u: tau / s.sure, i, tau }; d.karisim = 0.5 + tau / dg; }
      else d.siyah = 1 - tau / (dg / 2);
    }
    if (i < sh.length - 1) {
      const dn = gecisSuresi(i + 1), kalan = s.sure - tau, n = sh[i + 1];
      if (dn > 0 && kalan < dn / 2) { if (n.gecis.tur === 'cozul') { d.b = { s: n, u: -kalan / n.sure, i: i + 1, tau: -kalan }; d.karisim = 0.5 - kalan / dn; } else d.siyah = Math.max(d.siyah, 1 - kalan / (dn / 2)); }
    } else { const kalan = s.sure - tau; if (kalan < 1.4) d.siyah = Math.max(d.siyah, 1 - kalan / 1.4); }
    return d;
  }
  // Ses motoru için zaman bilgisi
  const sesZamani = () => { const bas = baslangiclar(); return { toplam: toplam(), sinirlar: film.sahneler.map((s, i) => ({ t: bas[i], ses: s.ses, gecis: i > 0 && s.gecis.tur !== 'kes', logo: s.stil === 'logo' })) }; };

  // ------------------------------------------------------------
  // Görüntü hattı
  // ------------------------------------------------------------
  function fxKur() {
    if (cmp) return;
    cmp = new EffectComposer(renderer, new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: MOBIL ? 0 : 4 }));
    cmp.addPass(new RenderPass(sahne, kamera));
    gtao = new GTAOPass(sahne, kamera, 4, 4); gtao.blendIntensity = 0.9;
    gtao.updateGtaoMaterial({ radius: 0.6, distanceExponent: 1.6, thickness: 1.3, scale: 1.15, samples: 12, distanceFallOff: 1, screenSpaceRadius: false });
    gtao.updatePdMaterial({ lumaPhi: 10, depthPhi: 2, normalPhi: 3, radius: 5, rings: 2, samples: 12 });
    const asil = gtao.render.bind(gtao);
    gtao.render = (...a) => { const v = aoDisi.map((o) => o.visible); aoDisi.forEach((o) => (o.visible = false)); try { asil(...a); } finally { aoDisi.forEach((o, i) => (o.visible = v[i])); } };
    bokeh = new BokehPass(sahne, kamera, { focus: 30, aperture: 0.00002, maxblur: 0.006 });
    sinema = new ShaderPass(SinemaShader);
    cmp.addPass(gtao); cmp.addPass(bokeh); cmp.addPass(new OutputPass()); cmp.addPass(sinema);
  }
  function boyutAyarla(w, h) {
    if (S.onizW === w && S.onizH === h) return;
    S.onizW = w; S.onizH = h;
    renderer.setPixelRatio(1); renderer.setSize(w, h, false);
    cmp.setPixelRatio(1); cmp.setSize(w, h);
    kamera.aspect = w / h; kamera.updateProjectionMatrix();
    sinema.uniforms.uCoz.value.set(w, h); sinema.uniforms.uOran.value = w / h;
  }
  // Çatılar: mimari modda gizli olan tavanların yanına hava çekimleri için çatı kaplaması
  function catiKur() {
    if (catiGrup) return;
    catiGrup = new THREE.Group(); catiGrup.visible = false; c.statik.add(catiGrup);
    const zar = new THREE.MeshStandardMaterial({ color: 0xdcdedf, roughness: 0.85 }), kenar = new THREE.MeshStandardMaterial({ color: 0xb9bdc2, roughness: 0.6, metalness: 0.3 }), cam = new THREE.MeshStandardMaterial({ color: 0x9fb4c6, roughness: 0.15, metalness: 0.4, transparent: true, opacity: 0.55 }), birim = new THREE.MeshStandardMaterial({ color: 0xc6cacf, roughness: 0.5, metalness: 0.5 });
    const kutu = new THREE.BoxGeometry(1, 1, 1), M4 = new THREE.Matrix4(), Q = new THREE.Quaternion();
    let tohum = 7; const rs = () => { tohum = (tohum * 1664525 + 1013904223) >>> 0; return tohum / 4294967296; };
    for (const o of Object.values(c.ODA)) {
      if (o.dis || o.daire || o.id === 'teras' || o.id === 'atrium') continue;
      const gecit = o.id.startsWith('bag-'), ekle = (mat, x, y, z, w, h, d) => { const m = new THREE.Mesh(kutu, mat); M4.copy(o.R).multiply(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), Q, new THREE.Vector3(w, h, d))).decompose(m.position, m.quaternion, m.scale); m.castShadow = !gecit; m.receiveShadow = true; catiGrup.add(m); };
      ekle(gecit ? cam : zar, 0, c.H + 0.05, 0, o.w + 0.34, 0.1, o.d + 0.34);
      if (gecit) continue;
      ekle(kenar, 0, c.H + 0.16, -o.d / 2 - 0.12, o.w + 0.5, 0.36, 0.1); ekle(kenar, 0, c.H + 0.16, o.d / 2 + 0.12, o.w + 0.5, 0.36, 0.1);
      if (!o.dolasim && o.w >= 10) for (let k = 0; k < 2; k++) ekle(birim, (rs() - 0.5) * (o.w - 5), c.H + 0.55, (rs() - 0.5) * (o.d - 5), 1.6 + rs() * 1.4, 0.9, 1.2 + rs());
    }
  }
  function catiAyarla(v) {
    if (S.cati === v) return; S.cati = v;
    catiKur(); catiGrup.visible = v; c.tavan(v);
  }
  // Güneşin kadrajdaki konumu (mercek parlaması için)
  const _g = new THREE.Vector3();
  function gunesGuncelle(g) {
    const u = sinema.uniforms.uGunes.value;
    if (g > 0.45) { u.z = 0; return; }
    const y = c.gunesYonu(); _g.copy(kamera.position).addScaledVector(y, 1000).project(kamera);
    u.set(_g.x * 0.5 + 0.5, _g.y * 0.5 + 0.5, _g.z < 1 && Math.abs(_g.x) < 1.25 && Math.abs(_g.y) < 1.25 ? 1 : 0);
  }
  function sahneUygula(s, u, t, serbestKam = false) {
    if (!serbestKam) { const k = kameraAl(s, u); kamera.position.copy(k.p); kamera.lookAt(k.h); kamera.fov = k.fov; }
    else kamera.fov = THREE.MathUtils.radToDeg(2 * Math.atan(Math.tan(THREE.MathUtils.degToRad(mmFov(S.serbestMm)) / 2) * lerp(1, 1.75, sinirla((1.3 - kamera.aspect) / (1.3 - 0.5625), 0, 1))));
    kamera.updateProjectionMatrix(); kamera.updateMatrixWorld();
    if (S.gece !== s.gece) { S.gece = s.gece; c.ortam.deger = s.gece; c.ortamUygula(s.gece); }
    catiAyarla(!!s.cati); c.kubbeOpak(s.cati ? 1 : null);
    const fx = film.fx, U = sinema.uniforms;
    gtao.enabled = fx.ao && !MOBIL;
    bokeh.enabled = fx.dof && s.dof?.acik;
    if (bokeh.enabled) { const odak = s.dof.odak ?? kamera.position.distanceTo(serbestKam ? stKontrol.target : _h), mm = serbestKam ? S.serbestMm : lerp(s.f0, s.f1, sinirla(u, 0, 1)); bokeh.uniforms.focus.value = odak; bokeh.uniforms.aperture.value = (s.dof.guc * 0.012 * (mm / 35)) / Math.max(4, odak); bokeh.uniforms.maxblur.value = 0.003 + 0.007 * s.dof.guc; }
    U.uZaman.value = t; U.uGren.value = fx.gren; U.uVinyet.value = fx.vinyet; U.uSoguk.value = fx.soguk; U.uKontrast.value = fx.kontrast; U.uDoygunluk.value = fx.doygunluk; U.uFlare.value = fx.flare;
    gunesGuncelle(s.gece);
  }
  // t anındaki kareyi g (2B bağlam) üzerine çizer
  function kareCiz(t, g, W, H, ustKatman = true) {
    const d = durumAl(t);
    g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
    sahneUygula(d.a.s, d.a.u, t); cmp.render(); g.drawImage(renderer.domElement, 0, 0, W, H);
    if (d.b && d.karisim > 0.001) { sahneUygula(d.b.s, d.b.u, t); cmp.render(); g.globalAlpha = sinirla(d.karisim, 0, 1); g.drawImage(renderer.domElement, 0, 0, W, H); g.globalAlpha = 1; }
    if (ustKatman) ustCiz(t, g, W, H, d);
    return d;
  }
  // Kararma, sinema şeridi ve başlıklar (kareden bağımsız, her zaman keskin)
  function ustCiz(t, g, W, H, d = durumAl(t)) {
    g.globalAlpha = 1;
    if (film.fx.serit && W / H > 1.7) { const b = Math.round((H - W / 2.39) / 2); g.fillStyle = '#000'; g.fillRect(0, 0, W, b); g.fillRect(0, H - b, W, b); }
    const bas = baslangiclar();
    film.sahneler.forEach((s, i) => { const tau = t - bas[i]; if (tau > -0.01 && tau < s.sure + 0.01) baslikCiz(g, W, H, s, tau, i); });
    if (d.siyah > 0.001) { g.globalAlpha = sinirla(d.siyah, 0, 1); g.fillStyle = '#000'; g.fillRect(0, 0, W, H); g.globalAlpha = 1; }
  }
  const yum = (x) => { x = sinirla(x, 0, 1); return x * x * (3 - 2 * x); };
  const YAZI = '"Segoe UI", "Inter", system-ui, -apple-system, sans-serif';
  function satirlar(g, metin, genislik) {
    const k = metin.split(/\s+/), s = []; let a = '';
    for (const w of k) { const d = a ? `${a} ${w}` : w; if (g.measureText(d).width > genislik && a) { s.push(a); a = w; } else a = d; }
    if (a) s.push(a); return s;
  }
  function baslikCiz(g, W, H, s, tau, i) {
    const ana = s.baslik?.[film.dil] || '', alt = s.alt?.[film.dil] || ''; if (!ana && !alt) return;
    const logo = s.stil === 'logo', giris = logo ? 0.9 : Math.max(0.7, gecisSuresi(i) / 2 + 0.25), sonraki = i < film.sahneler.length - 1 ? gecisSuresi(i + 1) / 2 : 1.4, cikis = s.sure - sonraki - 0.3;
    const pg = yum((tau - giris) / 1.1), pc = yum((cikis - tau) / 0.8), a = Math.min(pg, pc); if (a <= 0.002) return;
    const B = Math.sqrt(W * H) / 12, kenar = W * 0.07;
    g.save(); g.textBaseline = 'alphabetic'; g.shadowColor = 'rgba(2,6,14,.55)'; g.shadowBlur = B * 0.22; g.shadowOffsetY = B * 0.02;
    if (logo) {
      const m = B * 1.25, cx = W / 2, cy = H * 0.4, o = 0.94 + 0.06 * pg;
      g.globalAlpha = a; g.translate(cx, cy); g.scale(o, o);
      // Kurum işareti (yükleme ekranındaki simgeyle aynı)
      g.fillStyle = '#1f3a5f'; g.beginPath(); g.roundRect(-m / 2, -m / 2, m, m, m * 0.22); g.fill();
      g.shadowColor = 'transparent'; g.strokeStyle = '#fff'; g.lineWidth = m * 0.0625; g.lineCap = 'round';
      g.beginPath(); g.arc(0, m * 0.1875, m * 0.28125, PI, 2 * PI); g.stroke();
      g.beginPath(); g.moveTo(0, m * 0.1875); g.lineTo(m * 0.1875, -m * 0.125); g.stroke();
      g.fillStyle = '#fff'; g.beginPath(); g.arc(0, m * 0.1875, m * 0.0625, 0, 2 * PI); g.fill();
      g.setTransform(1, 0, 0, 1, 0, 0); g.textAlign = 'center'; g.shadowColor = 'rgba(2,6,14,.6)';
      g.font = `600 ${B * 0.62}px ${YAZI}`; g.letterSpacing = `${lerp(0.14, 0.02, pg) * B * 0.62}px`; g.fillStyle = '#fff';
      const y0 = cy + m * 0.5 + B * 0.95; satirlar(g, ana, W * 0.86).forEach((sat, k) => g.fillText(sat, cx, y0 + k * B * 0.74));
      const pa = yum((tau - giris - 0.7) / 1.1) * pc; g.globalAlpha = pa;
      g.fillStyle = 'rgba(205,222,247,.95)'; g.fillRect(cx - B * 0.6 * pa, y0 + B * 0.34, B * 1.2 * pa, Math.max(1, B * 0.012));
      g.font = `400 ${B * 0.25}px ${YAZI}`; g.letterSpacing = `${B * 0.25 * 0.32}px`; g.fillStyle = 'rgba(214,227,246,.96)';
      satirlar(g, alt.toLocaleUpperCase(film.dil === 'tr' ? 'tr-TR' : 'en-US'), W * 0.84).forEach((sat, k) => g.fillText(sat, cx, y0 + B * 0.86 + k * B * 0.36));
    } else {
      const orta = s.konum === 'orta', ust = s.konum === 'ust', x = orta ? W / 2 : kenar, gen = W - kenar * 2;
      g.textAlign = orta ? 'center' : 'left'; g.globalAlpha = a;
      g.font = `300 ${B * 0.46}px ${YAZI}`; g.letterSpacing = `${lerp(0.09, 0.012, pg) * B * 0.46}px`;
      const st = satirlar(g, ana, gen), sy = B * 0.56, yuk = st.length * sy + (alt ? B * 0.42 : 0);
      let y = (orta ? H / 2 - yuk / 2 + sy * 0.8 : ust ? H * 0.13 + sy : H * 0.86 - yuk + sy * 0.8) + (1 - pg) * B * 0.16;
      if (film.fx.serit && W / H > 1.7 && !orta) y += ust ? (H - W / 2.39) / 2 : -(H - W / 2.39) / 2;
      const cw = B * 0.5 * pg; g.fillStyle = 'rgba(180,208,255,.95)'; g.fillRect(orta ? x - cw / 2 : x, y - sy * 0.98, cw, Math.max(2, B * 0.022));
      g.fillStyle = '#fff'; st.forEach((sat, k) => g.fillText(sat, x, y + k * sy));
      if (alt) { const pa = yum((tau - giris - 0.45) / 1.0) * pc; g.globalAlpha = pa; g.font = `500 ${B * 0.17}px ${YAZI}`; g.letterSpacing = `${B * 0.17 * 0.26}px`; g.fillStyle = 'rgba(208,223,246,.95)'; g.fillText(alt.toLocaleUpperCase(film.dil === 'tr' ? 'tr-TR' : 'en-US'), x, y + (st.length - 1) * sy + B * 0.36); }
    }
    g.restore();
  }

  // ------------------------------------------------------------
  // Önizleme döngüsü (ana animasyon döngüsünden çağrılır)
  // ------------------------------------------------------------
  function onizBoyutu() {
    const k = kok.querySelector('#st-cerceve'), [bw, bh] = BICIMLER[film.bicim], oran = bw / bh;
    const pay = S.tam ? 0 : 24, aw = Math.max(80, k.clientWidth - pay), ah = Math.max(80, k.clientHeight - pay);
    let w = aw, h = aw / oran; if (h > ah) { h = ah; w = ah * oran; }
    const dpr = Math.min(devicePixelRatio || 1, S.tam ? 2 : 1.5), olcek = Math.min(dpr, (S.tam ? bw : 1440) / w);
    const pw = Math.max(2, Math.round((w * olcek) / 2) * 2), ph = Math.max(2, Math.round((h * olcek) / 2) * 2);
    if (oniz.width !== pw || oniz.height !== ph) { oniz.width = pw; oniz.height = ph; }
    oniz.style.width = `${Math.round(w)}px`; oniz.style.height = `${Math.round(h)}px`;
    boyutAyarla(pw, ph);
  }
  function kare(ham) {
    if (!S.acik) return false;
    if (S.mesgul) return true;
    const dt = Math.min(ham, 0.1); S.simT += dt; c.sahneAdim(dt, S.simT);
    if (S.oynuyor) { S.T += dt; if (S.T >= toplam()) { S.T = Math.max(0, toplam() - 0.02); durdur(); if (S.tam) tamCik(); } }
    onizBoyutu();
    const W = oniz.width, H = oniz.height;
    if (S.serbest && !S.oynuyor) {
      const s = seciliSahne(); serbestHareket(dt); stKontrol.update();
      sahneUygula(s, 0, S.simT, true); cmp.render(); og.globalAlpha = 1; og.drawImage(renderer.domElement, 0, 0, W, H);
      if (film.fx.serit && W / H > 1.7) { const b = Math.round((H - W / 2.39) / 2); og.fillStyle = '#000'; og.fillRect(0, 0, W, b); og.fillRect(0, H - b, W, b); }
    } else kareCiz(S.T, og, W, H);
    imlecGuncelle();
    return true;
  }
  function serbestHareket(dt) {
    const t = S.tuslar, ileri = (t.KeyW ? 1 : 0) - (t.KeyS ? 1 : 0), yan = (t.KeyD ? 1 : 0) - (t.KeyA ? 1 : 0), dikey = (t.KeyE ? 1 : 0) - (t.KeyQ ? 1 : 0);
    if (!ileri && !yan && !dikey) return;
    const hiz = (t.ShiftLeft || t.ShiftRight ? 26 : 8) * dt, yon = kamera.getWorldDirection(_a), sag = _b.crossVectors(yon, kamera.up).normalize();
    const d = new THREE.Vector3().addScaledVector(yon, ileri * hiz).addScaledVector(sag, yan * hiz); d.y += dikey * hiz;
    kamera.position.add(d); stKontrol.target.add(d);
  }
  const seciliSahne = () => film.sahneler.find((s) => s.id === S.secili) ?? film.sahneler[0];
  const seciliIndeks = () => Math.max(0, film.sahneler.findIndex((s) => s.id === S.secili));
  async function oynat(bastan = false) {
    if (S.mesgul) return;
    if (bastan || S.T >= toplam() - 0.05) S.T = 0;
    S.serbest = false; S.oynuyor = true; arayuzDurum();
    await ses.cal(sesZamani(), film.ses, S.T);
  }
  function durdur() { S.oynuyor = false; ses.durdur(); arayuzDurum(); }
  function git(t) { const o = S.oynuyor; if (o) ses.durdur(); S.T = sinirla(t, 0, Math.max(0, toplam() - 0.02)); S.serbest = false; if (o) ses.cal(sesZamani(), film.ses, S.T); arayuzDurum(); }
  async function tamGir() { S.tam = true; kok.classList.add('oynat-tam'); try { await kok.requestFullscreen?.({ navigationUI: 'hide' }); } catch { /* tam ekran reddedilebilir */ } }
  function tamCik() { S.tam = false; kok.classList.remove('oynat-tam'); if (document.fullscreenElement === kok) document.exitFullscreen?.().catch(() => {}); }
  function serbestGir() {
    if (S.serbest || S.oynuyor) return;
    const d = durumAl(S.T), k = kameraAl(d.a.s, d.a.u); kamera.position.copy(k.p); stKontrol.target.copy(k.h);
    S.serbestMm = Math.round(lerp(d.a.s.f0, d.a.s.f1, sinirla(d.a.u, 0, 1))); S.serbest = true; arayuzDurum();
  }
  function kameraYakala(hangi) {
    const s = seciliSahne(), p = kamera.position.toArray().map((v) => +v.toFixed(2)), h = stKontrol.target.toArray().map((v) => +v.toFixed(2));
    if (hangi === 0) { s.p0 = p; s.h0 = h; s.f0 = S.serbestMm; } else { s.p1 = p; s.h1 = h; s.f1 = S.serbestMm; }
    kaydet(); ciz();
  }
  function kamerayaGit(hangi) {
    const s = seciliSahne(); kamera.position.fromArray(hangi ? s.p1 ?? s.p0 : s.p0); stKontrol.target.fromArray(hangi ? s.h1 ?? s.h0 : s.h0);
    S.serbestMm = hangi ? s.f1 : s.f0; S.serbest = true; durdur();
  }

  // ------------------------------------------------------------
  // Dışa aktarma
  // ------------------------------------------------------------
  async function disaAktar() {
    if (S.mesgul) return;
    durdur(); S.hata = null;
    const [w, h] = BICIMLER[film.bicim], fps = film.fps, T = toplam(), N = Math.ceil(T * fps), k = Math.max(1, film.bulaniklik | 0);
    const bit = onerilenBitHizi(w, h, fps, film.kalite), ayar = await videoAyariSec(w, h, fps, bit);
    if (!ayar) { if (typeof MediaRecorder === 'function' && oniz.captureStream) return canliKayit(); S.hata = L('Bu tarayıcı H.264 kodlamayı (WebCodecs) desteklemiyor; video üretilemedi.', 'This browser does not support H.264 encoding (WebCodecs); no video was produced.'); S.sekme = 'aktar'; return ciz(); }
    const R = (S.render = { n: 0, N, bas: performance.now(), duraklat: false, bitir: false, iptal: false, asama: 'video', w, h, fps, kodek: ayar.codec, bit });
    S.mesgul = 'render'; S.sonuc && URL.revokeObjectURL(S.sonuc.url); S.sonuc = null; renderArayuz();
    const tuval = document.createElement('canvas'); tuval.width = w; tuval.height = h; const g = tuval.getContext('2d', { alpha: false });
    const ara = k > 1 ? document.createElement('canvas') : null, ag = ara ? (ara.width = w, ara.height = h, ara.getContext('2d', { alpha: false })) : null;
    let kayit = null;
    try {
      boyutAyarla(w, h);
      kayit = new Mp4Kaydedici({ w, h, fps, ayar });
      const sim0 = S.simT;
      for (let i = 0; i < N; i++) {
        while (R.duraklat && !R.bitir && !R.iptal) await new Promise((r) => setTimeout(r, 120));
        if (R.bitir || R.iptal) break;
        const t = i / fps; c.sahneAdim(1 / fps, sim0 + t);
        if (k > 1) {
          // Hareket bulanıklığı: 180° obtüratör aralığında alt kareler ortalanır
          for (let j = 0; j < k; j++) { kareCiz(t + ((j / k) * 0.5) / fps, ag, w, h, false); g.globalAlpha = 1 / (j + 1); g.drawImage(ara, 0, 0); }
          g.globalAlpha = 1; ustCiz(t, g, w, h);
        } else kareCiz(t, g, w, h);
        await kayit.kareEkle(tuval);
        R.n = i + 1;
        if (i % 4 === 0) { og.drawImage(tuval, 0, 0, oniz.width, oniz.height); renderArayuz(); await yield_(); }
      }
      S.simT = sim0 + R.n / fps;
      if (R.iptal) { kayit.iptal(); throw new Error('iptal'); }
      let sesli = false, sesNotu = '';
      if (ses.sesVar(film.ses)) {
        R.asama = 'ses'; renderArayuz(); await yield_();
        const sAyar = await sesAyariSec();
        if (sAyar) { const z = sesZamani(); z.toplam = Math.max(0.2, R.n / fps); await kayit.sesEkle(await ses.miksle(z, film.ses), sAyar); sesli = true; }
        else sesNotu = L('Bu tarayıcıda AAC ses kodlayıcı yok; video sessiz kaydedildi.', 'No AAC audio encoder in this browser; the video was saved without sound.');
      }
      R.asama = 'yaz'; renderArayuz(); await yield_();
      const blob = await kayit.bitir();
      S.sonuc = { url: URL.createObjectURL(blob), blob, boyut: blob.size, w, h, fps, sure: R.n / fps, kare: R.n, kodek: ayar.codec, sesli, sesNotu, ad: `astronomer-observatory-${film.bicim}-${fps}fps-${film.dil}.mp4`, hesap: (performance.now() - R.bas) / 1000 };
    } catch (e) {
      if (e.message !== 'iptal') { console.error('[stüdyo] dışa aktarma:', e); S.hata = `${L('Dışa aktarma başarısız', 'Export failed')}: ${e.message}`; }
      try { kayit?.iptal(); } catch { /* yok say */ }
    } finally {
      S.mesgul = null; S.render = null; S.onizW = 0; S.sekme = 'aktar'; renderArayuz(); ciz();
    }
    return S.sonuc;
  }
  // WebCodecs yoksa: gerçek zamanlı kayıt (MediaRecorder)
  async function canliKayit() {
    const tur = ['video/mp4;codecs=avc1.640028,mp4a.40.2', 'video/webm;codecs=vp9,opus', 'video/webm'].find((m) => MediaRecorder.isTypeSupported(m));
    if (!tur) { S.hata = L('Tarayıcı video kaydını desteklemiyor.', 'This browser cannot record video.'); return ciz(); }
    const ac = ses.baglam(), hedef = ac.createMediaStreamDestination(), akis = oniz.captureStream(film.fps); hedef.stream.getAudioTracks().forEach((t) => akis.addTrack(t));
    const kayit = new MediaRecorder(akis, { mimeType: tur, videoBitsPerSecond: onerilenBitHizi(oniz.width, oniz.height, film.fps, film.kalite) }), parcalar = [];
    kayit.ondataavailable = (e) => e.data.size && parcalar.push(e.data);
    const bitti = new Promise((r) => (kayit.onstop = r));
    S.T = 0; S.serbest = false; S.oynuyor = true; arayuzDurum();
    const g = ses.kur(ac, hedef, sesZamani(), film.ses, 0, ac.currentTime + 0.05); kayit.start(500);
    await new Promise((r) => { const b = setInterval(() => { if (!S.oynuyor) { clearInterval(b); r(); } }, 100); });
    kayit.stop(); await bitti; g.dugumler.forEach((d) => { try { d.stop(); } catch { /* yok say */ } });
    const blob = new Blob(parcalar, { type: tur.split(';')[0] }), uz = tur.includes('mp4') ? 'mp4' : 'webm';
    S.sonuc = { url: URL.createObjectURL(blob), blob, boyut: blob.size, w: oniz.width, h: oniz.height, fps: film.fps, sure: toplam(), kodek: tur, sesli: true, sesNotu: L('WebCodecs bulunmadığı için gerçek zamanlı kayıt kullanıldı; çözünürlük önizleme boyutundadır.', 'WebCodecs is unavailable, so real-time recording was used at preview resolution.'), ad: `astronomer-observatory.${uz}`, hesap: toplam() };
    S.sekme = 'aktar'; ciz();
  }

  // ------------------------------------------------------------
  // Arayüz
  // ------------------------------------------------------------
  const IKON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="6" width="13" height="12" rx="2"/><path d="M16 10.5l5-3v9l-5-3z"/></svg>';
  const sayiAlan = (alan, v, adim = 0.1, min = '', max = '') => `<input type="number" data-a="${alan}" value="${v}" step="${adim}" ${min !== '' ? `min="${min}"` : ''} ${max !== '' ? `max="${max}"` : ''}>`;
  const kaydirici = (alan, v, min = 0, max = 1, adim = 0.01) => `<input type="range" data-a="${alan}" value="${v}" min="${min}" max="${max}" step="${adim}">`;
  const secim = (alan, v, sec) => `<select data-a="${alan}">${sec.map(([d, ad]) => `<option value="${d}" ${String(d) === String(v) ? 'selected' : ''}>${esc(ad)}</option>`).join('')}</select>`;
  const uclu = (alan, v) => `<div class="st-uc">${[0, 1, 2].map((i) => sayiAlan(`${alan}.${i}`, v?.[i] ?? 0, 0.5)).join('')}</div>`;
  function kokKur() {
    if (kok) return;
    const link = document.createElement('link'); link.rel = 'stylesheet'; link.href = '/astronomer-observatory/app/studyo.css?v=2'; document.head.append(link);
    kok = document.createElement('div'); kok.id = 'studyo-kok'; kok.hidden = true; kok.setAttribute('role', 'dialog'); kok.setAttribute('aria-label', 'Video Studio');
    document.body.append(kok);
    kok.innerHTML = `<header class="st-ust"></header><aside class="st-sol"></aside>
      <main class="st-orta"><div class="st-cerceve" id="st-cerceve"><canvas id="st-oniz" tabindex="0"></canvas><div class="st-rozet" id="st-rozet"></div></div><div class="st-tasima"></div></main>
      <aside class="st-sag"></aside><footer class="st-alt"></footer><div class="st-render" hidden></div>`;
    oniz = kok.querySelector('#st-oniz'); og = oniz.getContext('2d', { alpha: false });
    stKontrol = new OrbitControls(kamera, oniz);
    Object.assign(stKontrol, { enableDamping: true, dampingFactor: 0.1, minDistance: 0.4, maxDistance: 900, rotateSpeed: 0.6, zoomSpeed: 0.9, screenSpacePanning: true, enabled: false });
    stKontrol.addEventListener('start', () => { if (!S.serbest && !S.oynuyor && !S.mesgul) serbestGir(); });
    kok.addEventListener('click', tikla); kok.addEventListener('input', girdi); kok.addEventListener('change', degisti);
    oniz.addEventListener('keydown', (e) => { if (['KeyW', 'KeyA', 'KeyS', 'KeyD', 'KeyQ', 'KeyE', 'ShiftLeft', 'ShiftRight'].includes(e.code)) { S.tuslar[e.code] = true; if (!S.serbest) serbestGir(); e.preventDefault(); } });
    oniz.addEventListener('keyup', (e) => { S.tuslar[e.code] = false; }); oniz.addEventListener('blur', () => { S.tuslar = {}; });
    addEventListener('keydown', (e) => {
      if (!S.acik || S.mesgul || e.target.closest?.('input, textarea, select')) return;
      if (e.code === 'Space' && e.target !== oniz) { e.preventDefault(); S.oynuyor ? durdur() : oynat(); }
      else if (e.code === 'Escape') { if (S.tam) { tamCik(); durdur(); } }
    });
    document.addEventListener('fullscreenchange', () => { if (S.tam && !document.fullscreenElement) { S.tam = false; kok.classList.remove('oynat-tam'); } });
    c.dilDinle(() => { if (S.acik) ciz(); dugmeEtiketi(); });
  }
  function ciz() {
    if (!kok) return;
    const s = seciliSahne(), T = toplam();
    kok.querySelector('.st-ust').innerHTML = `<div class="st-marka"><svg viewBox="0 0 64 64"><rect width="64" height="64" rx="14" fill="#1f3a5f"/><path d="M14 44a18 18 0 0 1 36 0" fill="none" stroke="#fff" stroke-width="4"/><path d="M32 44 L44 24" stroke="#fff" stroke-width="4" stroke-linecap="round"/><circle cx="32" cy="44" r="4" fill="#fff"/></svg>${L('Video Stüdyosu', 'Video Studio')}<span>${film.sahneler.length} ${L('sahne', 'scenes')} · ${zamanYaz(T)}</span></div>
      <div class="st-arac">
        <select data-e="senaryo" title="${L('Hazır çekim senaryosu yükle', 'Load a preset scenario')}"><option value="">${L('Senaryo yükle…', 'Load scenario…')}</option>${Object.entries(SENARYOLAR).map(([k, v]) => `<option value="${k}">${esc(v.ad[c.dil() === 'en' ? 'en' : 'tr'])}</option>`).join('')}</select>
        <div class="st-seg" title="${L('Film metinlerinin dili', 'Language of on-screen titles')}">${['tr', 'en'].map((d) => `<button data-e="dil" data-d="${d}" class="${film.dil === d ? 'secili' : ''}">${d.toUpperCase()}</button>`).join('')}</div>
        ${secim('film.bicim', film.bicim, Object.entries(BICIMLER).map(([k, v]) => [k, v[2]]))}${secim('film.fps', film.fps, [[30, '30 FPS'], [60, '60 FPS']])}
        <button data-e="basa" title="${L('Başa sar', 'Rewind')}">⏮</button><button data-e="oynat" class="birincil" id="st-oynat"></button><button data-e="tam" title="${L('Tam ekran oynat', 'Play full screen')}">⛶</button>
        <button data-e="aktarSekme" class="vurgu">${L('Dışa aktar', 'Export')}</button><button data-e="kapat" title="${L('Stüdyoyu kapat', 'Close studio')}">✕</button>
      </div>`;
    kok.querySelector('.st-sol').innerHTML = `<div class="st-baslik"><span>${L('Sahneler', 'Scenes')}</span></div>
      <div class="st-liste">${film.sahneler.map((x, i) => `<div class="st-sahne ${x.id === s.id ? 'secili' : ''}" data-e="sec" data-id="${x.id}"><i>${i + 1}</i><div><b>${esc(x.ad[c.dil() === 'en' ? 'en' : 'tr'])}</b><small>${x.sure.toFixed(1)} sn · ${x.gece > 0.5 ? L('gece', 'night') : L('gündüz', 'day')} · ${{ kes: L('kesme', 'cut'), karart: L('kararma', 'fade'), cozul: L('çözülme', 'dissolve') }[x.gecis.tur]}</small></div>
        <div class="st-d"><button data-e="yukari" data-id="${x.id}" title="${L('Yukarı taşı', 'Move up')}">↑</button><button data-e="asagi" data-id="${x.id}" title="${L('Aşağı taşı', 'Move down')}">↓</button><button data-e="cogalt" data-id="${x.id}" title="${L('Çoğalt', 'Duplicate')}">⧉</button><button data-e="sil" data-id="${x.id}" class="tehlike" title="${L('Sil', 'Delete')}">✕</button></div></div>`).join('')}</div>
      <div class="st-ekle"><select data-e="hazir"><option value="">${L('Hazır kamera açısı ekle…', 'Add a preset camera shot…')}</option>${Object.entries(HAZIR).map(([k, v]) => `<option value="${k}">${esc(v().ad[c.dil() === 'en' ? 'en' : 'tr'])}</option>`).join('')}</select><button data-e="ekle">+ ${L('Boş sahne (şu anki kamera)', 'Empty scene (current camera)')}</button></div>`;
    kok.querySelector('.st-tasima').innerHTML = `<span class="st-sure" id="st-sure"></span>
      <button data-e="yakala0" title="${L('Önizlemedeki kamerayı sahnenin başlangıcı yap', 'Use the preview camera as the scene start')}">◧ ${L('Başlangıç = kamera', 'Start = camera')}</button><button data-e="yakala1">◨ ${L('Bitiş = kamera', 'End = camera')}</button>
      <button data-e="git0" class="kucuk">${L('Başlangıca git', 'Go to start')}</button><button data-e="git1" class="kucuk">${L('Bitişe git', 'Go to end')}</button>
      <span class="st-bosluk"></span><label>${L('Odak uzaklığı', 'Focal length')} <input type="number" data-a="serbestMm" value="${S.serbestMm}" min="12" max="200" step="1" style="width:62px"> mm</label>
      <button data-e="rota" class="kucuk">${L('Rotaya dön', 'Back to route')}</button><button data-e="onizle">${L('Sahneyi önizle', 'Preview scene')}</button>`;
    sagCiz(); zamanCizelgesi(); arayuzDurum();
  }
  function sagCiz() {
    const s = seciliSahne(), d = film.dil, sekmeler = [['sahne', L('Sahne', 'Scene')], ['gorunum', L('Görünüm', 'Look')], ['ses', L('Ses', 'Audio')], ['aktar', L('Dışa aktar', 'Export')]];
    let h = `<div class="st-sekmeler">${sekmeler.map(([k, ad]) => `<button data-e="sekme" data-s="${k}" class="${S.sekme === k ? 'secili' : ''}">${ad}</button>`).join('')}</div><div class="st-bolme">`;
    const sat = (etiket, ic) => `<div class="st-s"><label>${etiket}</label>${ic}</div>`;
    if (S.sekme === 'sahne') {
      h += `<h4>${L('Genel', 'General')}</h4>${sat(L('Ad', 'Name'), `<input type="text" data-a="s.ad.${c.dil() === 'en' ? 'en' : 'tr'}" value="${esc(s.ad[c.dil() === 'en' ? 'en' : 'tr'])}">`)}
        ${sat(L('Süre (sn)', 'Duration (s)'), sayiAlan('s.sure', s.sure, 0.5, 1, 60))}
        ${sat(L('Giriş geçişi', 'Transition in'), `<div class="st-iki">${secim('s.gecis.tur', s.gecis.tur, [['cozul', L('Sinematik çözülme', 'Cinematic dissolve')], ['karart', L('Kararma (fade)', 'Fade through black')], ['kes', L('Kesme', 'Cut')]])}${sayiAlan('s.gecis.sure', s.gecis.sure, 0.1, 0, 5)}</div>`)}
        ${sat(L('Ortam', 'Time of day'), `<div class="st-iki">${secim('s.gece', s.gece, [[0, L('Gündüz', 'Day')], [0.55, L('Alacakaranlık', 'Dusk')], [1, L('Gece', 'Night')]])}<label><input type="checkbox" data-a="s.cati" ${s.cati ? 'checked' : ''}> ${L('Çatılar', 'Roofs')}</label></div>`)}
        <h4>${L('Kamera hareketi', 'Camera move')}</h4>
        ${sat(L('Yol', 'Path'), `<div class="st-iki">${secim('s.yol', s.yol, [['dogrusal', L('Doğrusal kaydırma', 'Linear dolly')], ['yorunge', L('Hedef çevresinde yörünge', 'Orbit around target')]])}${sayiAlan('s.aci', s.aci, 5, -360, 360)}</div>`)}
        ${sat(L('Hız eğrisi', 'Easing'), secim('s.egri', s.egri, [['yumusak', L('Yumuşak başla/bitir', 'Ease in/out')], ['dogrusal', L('Sabit hız', 'Constant')], ['yavasla', L('Yavaşlayarak dur', 'Ease out')]]))}
        ${sat(L('Odak uzaklığı (mm)', 'Focal length (mm)'), `<div class="st-iki">${sayiAlan('s.f0', s.f0, 1, 12, 200)}${sayiAlan('s.f1', s.f1, 1, 12, 200)}</div>`)}
        ${sat(L('Başlangıç konumu', 'Start position'), uclu('s.p0', s.p0))}${sat(L('Başlangıç hedefi', 'Start target'), uclu('s.h0', s.h0))}
        ${sat(L('Bitiş konumu', 'End position'), uclu('s.p1', s.p1))}${sat(L('Bitiş hedefi', 'End target'), uclu('s.h1', s.h1))}
        ${sat(L('Alan derinliği', 'Depth of field'), `<div class="st-iki"><label><input type="checkbox" data-a="s.dof.acik" ${s.dof.acik ? 'checked' : ''}> ${L('Açık', 'On')}</label>${kaydirici('s.dof.guc', s.dof.guc)}</div>`)}
        ${sat(L('Odak mesafesi (m)', 'Focus distance (m)'), `<input type="number" data-a="s.dof.odak" value="${s.dof.odak ?? ''}" min="0.3" step="0.5" placeholder="${L('otomatik: hedef', 'auto: target')}">`)}
        <h4>${L('Başlık', 'Title')} (${d.toUpperCase()})</h4>
        ${sat(L('Ana metin', 'Headline'), `<textarea rows="2" data-a="s.baslik.${d}">${esc(s.baslik[d])}</textarea>`)}${sat(L('Alt metin', 'Subline'), `<input type="text" data-a="s.alt.${d}" value="${esc(s.alt[d])}">`)}
        ${sat(L('Yerleşim', 'Placement'), `<div class="st-iki">${secim('s.konum', s.konum, [['altSol', L('Alt sol', 'Lower left')], ['orta', L('Orta', 'Centre')], ['ust', L('Üst sol', 'Upper left')]])}${secim('s.stil', s.stil, [['normal', L('Başlık', 'Title')], ['logo', L('Logo + slogan', 'Logo + tagline')]])}</div>`)}
        <p class="st-not">${L('Diğer dildeki metni düzenlemek için üstteki TR/EN düğmesini kullanın.', 'Use the TR/EN switch above to edit the other language.')}</p>
        <h4>${L('Ses', 'Audio')}</h4>${sat(L('Sahne ses seviyesi', 'Scene volume'), kaydirici('s.ses', s.ses))}`;
    } else if (S.sekme === 'gorunum') {
      const f = film.fx;
      h += `<h4>${L('Renk', 'Colour')}</h4>${sat(L('Soğuk ton', 'Cool grade'), kaydirici('film.fx.soguk', f.soguk))}${sat(L('Kontrast', 'Contrast'), kaydirici('film.fx.kontrast', f.kontrast, 0, 0.8))}${sat(L('Doygunluk', 'Saturation'), kaydirici('film.fx.doygunluk', f.doygunluk, 0.5, 1.2))}
        <h4>${L('Mercek', 'Lens')}</h4>${sat(L('Vinyet', 'Vignette'), kaydirici('film.fx.vinyet', f.vinyet))}${sat(L('Film greni', 'Film grain'), kaydirici('film.fx.gren', f.gren))}${sat(L('Mercek parlaması', 'Lens flare'), kaydirici('film.fx.flare', f.flare))}
        ${sat(L('Alan derinliği', 'Depth of field'), `<label><input type="checkbox" data-a="film.fx.dof" ${f.dof ? 'checked' : ''}> ${L('Sahne ayarlarını uygula', 'Apply per-scene settings')}</label>`)}
        ${sat(L('Ortam gölgesi', 'Ambient occlusion'), `<label><input type="checkbox" data-a="film.fx.ao" ${f.ao ? 'checked' : ''}> ${L('Açık', 'On')}</label>`)}
        ${sat(L('Sinema şeridi', 'Letterbox'), `<label><input type="checkbox" data-a="film.fx.serit" ${f.serit ? 'checked' : ''}> 2.39:1</label>`)}
        <p class="st-not">${L('Varsayılanlar bilim ve uzay atmosferine göre ayarlıdır: soğuk mavi gölgeler, koyu lacivert ve doğal beyazlar. Efektler bilinçli olarak hafiftir.', 'Defaults suit a science and space mood: cool blue shadows, deep navy and natural whites. Effects are deliberately subtle.')}</p>
        <button data-e="fxSifirla" class="kucuk">${L('Varsayılanlara dön', 'Reset to defaults')}</button>`;
    } else if (S.sekme === 'ses') {
      const a = film.ses;
      h += `<h4>${L('Yerleşik (sentezlenmiş, telifsiz)', 'Built-in (synthesised, royalty-free)')}</h4>${sat(L('Atmosfer', 'Ambience'), kaydirici('film.ses.atmosfer', a.atmosfer))}${sat(L('Geçiş efektleri', 'Transition FX'), kaydirici('film.ses.efekt', a.efekt))}${sat(L('Ana seviye', 'Master'), kaydirici('film.ses.ana', a.ana))}
        <h4>${L('Kendi ses dosyalarınız', 'Your audio files')}</h4><input type="file" accept="audio/*" data-e="sesDosya" multiple>
        <p class="st-not">${L('Yalnızca kullanım hakkına sahip olduğunuz müzikleri yükleyin. Dosyalar tarayıcıda kalır, hiçbir yere gönderilmez; sayfa yenilenince yeniden eklenmeleri gerekir.', 'Only upload music you have the rights to use. Files stay in the browser and are not uploaded anywhere; re-add them after a reload.')}</p>
        ${ses.klipler.map((k) => `<div class="st-klip"><b title="${esc(k.ad)}">${esc(k.ad)}</b>${sat(L('Başlangıç (sn)', 'Start (s)'), sayiAlan(`k.${k.id}.bas`, k.bas, 0.1, 0))}${sat(L('Seviye', 'Volume'), kaydirici(`k.${k.id}.ses`, k.ses))}${sat(L('Giriş / çıkış', 'Fade in / out'), `<div class="st-iki">${sayiAlan(`k.${k.id}.giris`, k.giris, 0.1, 0)}${sayiAlan(`k.${k.id}.cikis`, k.cikis, 0.1, 0)}</div>`)}<button data-e="klipSil" data-id="${k.id}" class="kucuk tehlike">${L('Kaldır', 'Remove')}</button> <small class="st-not">${k.tampon.duration.toFixed(1)} sn</small></div>`).join('')}`;
    } else {
      const [w, hh] = BICIMLER[film.bicim], N = Math.ceil(toplam() * film.fps), r = S.sonuc;
      h += `<h4>${L('Çıktı', 'Output')}</h4>${sat(L('Biçim', 'Format'), secim('film.bicim', film.bicim, Object.entries(BICIMLER).map(([k, v]) => [k, v[2]])))}${sat(L('Kare hızı', 'Frame rate'), secim('film.fps', film.fps, [[30, '30 FPS'], [60, '60 FPS']]))}
        ${sat(L('Kalite', 'Quality'), secim('film.kalite', film.kalite, [[0.6, L('Standart', 'Standard')], [1, L('Yüksek', 'High')], [1.5, L('Çok yüksek', 'Very high')]]))}
        ${sat(L('Hareket bulanıklığı', 'Motion blur'), secim('film.bulaniklik', film.bulaniklik, [[0, L('Kapalı', 'Off')], [4, L('4 alt kare (4× süre)', '4 sub-frames (4× time)')], [8, L('8 alt kare (8× süre)', '8 sub-frames (8× time)')]]))}
        <p class="st-not">MP4 · H.264${ses.sesVar(film.ses) ? ' + AAC' : ''} · ${w}×${hh} · ${N} ${L('kare', 'frames')} · ≈${(onerilenBitHizi(w, hh, film.fps, film.kalite) / 1e6).toFixed(0)} Mbit/sn</p>
        <p class="st-not">${webCodecsVar() ? L('Kareler tek tek, gerçek zamandan bağımsız kodlanır: takılma olmaz, sahne sırası ve kamera hareketleri aynen korunur.', 'Frames are encoded one by one, independent of real time: no dropped frames, and scene order and camera moves are preserved exactly.') : L('WebCodecs yok: gerçek zamanlı kayıt (MediaRecorder) kullanılacak.', 'WebCodecs unavailable: real-time recording (MediaRecorder) will be used.')}</p>
        <button data-e="aktar" class="vurgu">${L('Çekimi başlat (render)', 'Start render')}</button>
        ${S.hata ? `<p class="st-not hata">${esc(S.hata)}</p>` : ''}
        ${r ? `<div class="st-sonuc"><h4>${L('Son çıktı', 'Latest output')}</h4><video src="${r.url}" controls playsinline></video><a href="${r.url}" download="${esc(r.ad)}">${L('MP4 dosyasını indir', 'Download MP4')}</a>
          <p class="st-not">${r.w}×${r.h} · ${r.fps} FPS · ${r.sure.toFixed(1)} sn · ${(r.boyut / 1048576).toFixed(1)} MB · ${esc(r.kodek)}${r.sesli ? ' + AAC' : ''} · ${L('işlem', 'render')} ${r.hesap.toFixed(0)} sn</p>${r.sesNotu ? `<p class="st-not uyari">${esc(r.sesNotu)}</p>` : ''}</div>` : ''}
        <h4>${L('Proje', 'Project')}</h4><div class="st-iki"><button data-e="projeIndir" class="kucuk">${L('Rotayı kaydet (.json)', 'Save route (.json)')}</button><label class="kucuk" style="display:block"><input type="file" accept="application/json,.json" data-e="projeYukle" style="width:100%"></label></div>
        <p class="st-not">${L('Sahneler ve ayarlar bu tarayıcıda otomatik saklanır.', 'Scenes and settings are saved automatically in this browser.')}</p>`;
    }
    kok.querySelector('.st-sag').innerHTML = `${h}</div>`;
  }
  function zamanCizelgesi() {
    const T = Math.max(1, toplam()), bas = baslangiclar(), y = (t) => `${((t / T) * 100).toFixed(3)}%`, adim = T > 150 ? 20 : T > 60 ? 10 : 5;
    let cetvel = ''; for (let t = 0; t <= T; t += adim) cetvel += `<i style="left:${y(t)}"></i><span style="left:${y(t)}">${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}</span>`;
    kok.querySelector('.st-alt').innerHTML = `<div class="st-baslik"><span>${L('Zaman çizelgesi', 'Timeline')}</span><span>${L('Blokları sürükleyerek sıralayın · sağ kenardan süreyi değiştirin · cetvele tıklayarak gidin', 'Drag blocks to reorder · drag the right edge to change duration · click the ruler to seek')}</span></div>
      <div class="st-zc" id="st-zc"><div class="st-cetvel" data-e="cetvel">${cetvel}</div>
      <div class="st-iz" data-e="cetvel"><em>${L('Sahneler', 'Scenes')}</em>${film.sahneler.map((s, i) => `<div class="st-blok ${s.gece > 0.5 ? 'gece' : ''} ${s.id === S.secili ? 'secili' : ''}" draggable="true" data-id="${s.id}" style="left:${y(bas[i])};width:${y(s.sure)}"><div class="st-gecis" style="width:${((gecisSuresi(i) / 2 / s.sure) * 100).toFixed(1)}%"></div>${i + 1} · ${esc(s.ad[c.dil() === 'en' ? 'en' : 'tr'])}<u>${esc(s.baslik[film.dil] || '')}</u><div class="st-tut" data-tut="${s.id}"></div></div>`).join('')}</div>
      <div class="st-iz ses"><em>${L('Ses', 'Audio')}</em>${film.ses.atmosfer > 0 ? `<div class="st-sesblok atmosfer" style="left:0;width:100%">${L('Atmosfer (sentezlenmiş)', 'Ambience (synthesised)')}</div>` : ''}${ses.klipler.map((k) => `<div class="st-sesblok" data-klip="${k.id}" style="left:${y(k.bas)};width:${y(Math.min(k.tampon.duration, T))}" title="${esc(k.ad)}">♪ ${esc(k.ad)}</div>`).join('')}</div>
      <div class="st-imlec" id="st-imlec"></div></div>`;
    const zc = kok.querySelector('#st-zc');
    // Sürükle-bırak ile sıralama
    zc.querySelectorAll('.st-blok').forEach((el) => {
      el.addEventListener('dragstart', (e) => { e.dataTransfer.setData('text/plain', el.dataset.id); e.dataTransfer.effectAllowed = 'move'; });
      el.addEventListener('dragover', (e) => { e.preventDefault(); el.classList.add('birak'); }); el.addEventListener('dragleave', () => el.classList.remove('birak'));
      el.addEventListener('drop', (e) => { e.preventDefault(); const kaynak = e.dataTransfer.getData('text/plain'), a = film.sahneler.findIndex((s) => s.id === kaynak), b = film.sahneler.findIndex((s) => s.id === el.dataset.id); if (a < 0 || b < 0 || a === b) return; const [s] = film.sahneler.splice(a, 1); film.sahneler.splice(b, 0, s); kaydet(); ciz(); });
      el.addEventListener('click', () => { S.secili = el.dataset.id; git(baslangiclar()[seciliIndeks()] + gecisSuresi(seciliIndeks()) / 2 + 0.01); ciz(); });
    });
    // Süre tutamağı
    zc.querySelectorAll('.st-tut').forEach((el) => el.addEventListener('pointerdown', (e) => {
      e.preventDefault(); e.stopPropagation(); const s = film.sahneler.find((x) => x.id === el.dataset.tut), x0 = e.clientX, s0 = s.sure, olcek = toplam() / zc.clientWidth; el.setPointerCapture(e.pointerId);
      const tasi = (ev) => { s.sure = sinirla(Math.round((s0 + (ev.clientX - x0) * olcek) * 2) / 2, 1, 60); el.parentElement.style.width = `${((s.sure / toplam()) * 100).toFixed(2)}%`; };
      const birak = () => { el.removeEventListener('pointermove', tasi); el.removeEventListener('pointerup', birak); kaydet(); ciz(); };
      el.addEventListener('pointermove', tasi); el.addEventListener('pointerup', birak);
    }));
    zc.querySelectorAll('.st-tut').forEach((el) => { el.draggable = false; el.addEventListener('dragstart', (e) => { e.preventDefault(); e.stopPropagation(); }); });
    // Ses kliplerini kaydırma
    zc.querySelectorAll('[data-klip]').forEach((el) => el.addEventListener('pointerdown', (e) => {
      const k = ses.klipler.find((x) => String(x.id) === el.dataset.klip), x0 = e.clientX, b0 = k.bas, olcek = toplam() / zc.clientWidth; el.setPointerCapture(e.pointerId);
      const tasi = (ev) => { k.bas = sinirla(Math.round((b0 + (ev.clientX - x0) * olcek) * 10) / 10, 0, toplam()); el.style.left = `${((k.bas / toplam()) * 100).toFixed(2)}%`; };
      const birak = () => { el.removeEventListener('pointermove', tasi); el.removeEventListener('pointerup', birak); if (S.sekme === 'ses') sagCiz(); };
      el.addEventListener('pointermove', tasi); el.addEventListener('pointerup', birak);
    }));
    imlecGuncelle(true);
  }
  let sonImlec = -1;
  function imlecGuncelle(zorla = false) {
    if (!kok || (!zorla && Math.abs(S.T - sonImlec) < 0.02)) return; sonImlec = S.T;
    const im = kok.querySelector('#st-imlec'), sure = kok.querySelector('#st-sure');
    if (im) im.style.left = `${((S.T / Math.max(1, toplam())) * 100).toFixed(3)}%`;
    if (sure) sure.textContent = `${zamanYaz(S.T)} / ${zamanYaz(toplam())}`;
  }
  function arayuzDurum() {
    if (!kok) return;
    const b = kok.querySelector('#st-oynat'); if (b) b.textContent = S.oynuyor ? `❚❚ ${L('Duraklat', 'Pause')}` : `▶ ${L('Oynat', 'Play')}`;
    const r = kok.querySelector('#st-rozet'); if (r) { r.className = `st-rozet ${S.serbest ? 'uyari' : ''}`; r.textContent = S.serbest ? L('Serbest kamera · sürükle: döndür · sağ tuş: kaydır · tekerlek: yakınlaş · W A S D Q E: uç', 'Free camera · drag: orbit · right button: pan · wheel: zoom · W A S D Q E: fly') : S.oynuyor ? L('Oynatılıyor', 'Playing') : L('Rota önizlemesi · kamerayı elle yönetmek için görüntüyü sürükleyin', 'Route preview · drag the image to take manual control'); }
    if (stKontrol) stKontrol.enabled = S.acik && !S.oynuyor && !S.mesgul;
    imlecGuncelle(true);
  }
  function renderArayuz() {
    const el = kok.querySelector('.st-render'), R = S.render; el.hidden = !R; if (!R) return;
    const gecen = (performance.now() - R.bas) / 1000, hiz = R.n / Math.max(0.1, gecen), kalan = (R.N - R.n) / Math.max(0.1, hiz);
    el.innerHTML = `<div><h3>${{ video: L('Video kareleri işleniyor…', 'Rendering video frames…'), ses: L('Ses miksleniyor…', 'Mixing audio…'), yaz: L('MP4 dosyası yazılıyor…', 'Writing MP4 file…') }[R.asama]}</h3>
      <div class="st-not">${R.w}×${R.h} · ${R.fps} FPS · ${esc(R.kodek)} · ${(R.bit / 1e6).toFixed(0)} Mbit/sn</div>
      <div class="st-cubuk"><i style="width:${((R.n / R.N) * 100).toFixed(1)}%"></i></div>
      <div class="st-not">${R.n} / ${R.N} ${L('kare', 'frames')} · %${((R.n / R.N) * 100).toFixed(0)} · ${hiz.toFixed(1)} ${L('kare/sn', 'fps')} · ${L('kalan', 'remaining')} ≈ ${zamanYaz(kalan)}${R.duraklat ? ` · ${L('DURAKLATILDI', 'PAUSED')}` : ''}</div>
      <div class="st-dugmeler"><button data-e="rDuraklat">${R.duraklat ? `▶ ${L('Sürdür', 'Resume')}` : `❚❚ ${L('Duraklat', 'Pause')}`}</button><button data-e="rBitir" title="${L('Buraya kadar işlenen kısmı dosyaya yaz', 'Write what has been rendered so far')}">■ ${L('Çekimi bitir', 'Finish now')}</button><button data-e="rIptal" class="tehlike">${L('İptal', 'Cancel')}</button></div></div>`;
  }
  const ata = (hedef, yol, deger) => { const p = yol.split('.'); let o = hedef; for (let i = 0; i < p.length - 1; i++) o = o[p[i]]; o[p[p.length - 1]] = deger; };
  function alanUygula(el) {
    const a = el.dataset.a; if (!a) return false;
    let v = el.type === 'checkbox' ? el.checked : el.type === 'number' || el.type === 'range' ? (el.value === '' ? null : parseFloat(el.value)) : el.value;
    if (el.tagName === 'SELECT' && el.value !== '' && !Number.isNaN(Number(el.value))) v = Number(el.value);
    if (a === 'serbestMm') { S.serbestMm = sinirla(v || 35, 12, 200); return false; }
    if (a.startsWith('k.')) { const [, id, alan] = a.split('.'), k = ses.klipler.find((x) => String(x.id) === id); if (k && v !== null) k[alan] = v; return alan === 'bas'; }
    if (v === null && a !== 's.dof.odak') return false;
    if (a.startsWith('s.')) { const s = seciliSahne(); if ((a.startsWith('s.p1') || a.startsWith('s.h1')) && !s[a.slice(2, 4)]) s[a.slice(2, 4)] = [...s[a.slice(2, 3) + '0']]; ata(s, a.slice(2), v); }
    else if (a.startsWith('film.')) ata(film, a.slice(5), v);
    kaydet(); return true;
  }
  function girdi(e) { const el = e.target; if (el.type === 'range' || el.type === 'number' || el.tagName === 'TEXTAREA' || el.type === 'text') { alanUygula(el); if (S.oynuyor && el.dataset.a?.startsWith('film.ses')) { /* canlı seviye bir sonraki oynatmada uygulanır */ } } }
  async function degisti(e) {
    const el = e.target, olay = el.dataset.e;
    if (olay === 'senaryo' && el.value) { const sn = SENARYOLAR[el.value]; film.sahneler = sn.uret(); if (sn.bicim) film.bicim = sn.bicim; S.secili = film.sahneler[0].id; S.T = 0; S.serbest = false; S.onizW = 0; durdur(); kaydet(); return ciz(); }
    if (olay === 'hazir' && el.value) { const s = yeniSahne(HAZIR[el.value]()); film.sahneler.splice(seciliIndeks() + 1, 0, s); S.secili = s.id; kaydet(); ciz(); return git(baslangiclar()[seciliIndeks()] + gecisSuresi(seciliIndeks()) / 2 + 0.01); }
    if (olay === 'sesDosya') { for (const d of el.files) { try { await ses.dosyaEkle(d); } catch { S.hata = `${L('Ses dosyası çözülemedi', 'Could not decode audio file')}: ${d.name}`; } } return ciz(); }
    if (olay === 'projeYukle' && el.files[0]) { try { const f = JSON.parse(await el.files[0].text()); if (!Array.isArray(f.sahneler) || !f.sahneler.length) throw new Error('sahne yok'); film = { ...varsayilanFilm(), ...f, sahneler: f.sahneler.map((s) => yeniSahne(s)) }; S.secili = film.sahneler[0].id; S.T = 0; S.onizW = 0; kaydet(); } catch (h) { S.hata = `${L('Proje dosyası okunamadı', 'Could not read project file')}: ${h.message}`; } return ciz(); }
    if (alanUygula(el)) { if (el.dataset.a === 'film.bicim') S.onizW = 0; ciz(); }
  }
  function tikla(e) {
    const el = e.target.closest('[data-e]'); if (!el || el.tagName === 'SELECT' || el.tagName === 'INPUT') return;
    const olay = el.dataset.e, id = el.dataset.id, i = film.sahneler.findIndex((s) => s.id === id);
    if (S.mesgul && !olay.startsWith('r')) return;
    switch (olay) {
      case 'kapat': return kapat();
      case 'oynat': return S.oynuyor ? durdur() : oynat();
      case 'basa': return git(0);
      case 'tam': return tamGir().then(() => oynat(true));
      case 'aktarSekme': S.sekme = 'aktar'; return sagCiz();
      case 'aktar': S.sekme = 'aktar'; return disaAktar();
      case 'dil': film.dil = el.dataset.d; kaydet(); return ciz();
      case 'sekme': S.sekme = el.dataset.s; return sagCiz();
      case 'sec': if (e.target.closest('.st-d')) return; S.secili = id; git(baslangiclar()[i] + gecisSuresi(i) / 2 + 0.01); return ciz();
      case 'yukari': case 'asagi': { const j = i + (olay === 'yukari' ? -1 : 1); if (j < 0 || j >= film.sahneler.length) return; [film.sahneler[i], film.sahneler[j]] = [film.sahneler[j], film.sahneler[i]]; kaydet(); return ciz(); }
      case 'cogalt': { const k = yeniSahne(JSON.parse(JSON.stringify({ ...film.sahneler[i], id: undefined }))); k.id = `s${Date.now().toString(36)}${sayac++}`; film.sahneler.splice(i + 1, 0, k); S.secili = k.id; kaydet(); return ciz(); }
      case 'sil': if (film.sahneler.length < 2) return; film.sahneler.splice(i, 1); if (S.secili === id) S.secili = film.sahneler[Math.max(0, i - 1)].id; S.T = Math.min(S.T, toplam() - 0.02); kaydet(); return ciz();
      case 'ekle': { if (!S.serbest) serbestGir(); const p = kamera.position.toArray().map((v) => +v.toFixed(2)), h = stKontrol.target.toArray().map((v) => +v.toFixed(2)), o = seciliSahne(); const s = yeniSahne({ p0: p, h0: h, p1: [...p], h1: [...h], f0: S.serbestMm, f1: S.serbestMm, gece: o.gece, cati: o.cati }); film.sahneler.splice(seciliIndeks() + 1, 0, s); S.secili = s.id; kaydet(); return ciz(); }
      case 'yakala0': if (!S.serbest) serbestGir(); return kameraYakala(0);
      case 'yakala1': if (!S.serbest) serbestGir(); return kameraYakala(1);
      case 'git0': return kamerayaGit(0);
      case 'git1': return kamerayaGit(1);
      case 'rota': S.serbest = false; return arayuzDurum();
      case 'onizle': { const j = seciliIndeks(); git(Math.max(0, baslangiclar()[j] - (j ? gecisSuresi(j) / 2 : 0))); return oynat(); }
      case 'cetvel': { const zc = kok.querySelector('#st-zc').getBoundingClientRect(); if (e.target.closest('.st-blok')) return; return git(((e.clientX - zc.left) / zc.width) * toplam()); }
      case 'fxSifirla': film.fx = varsayilanFilm().fx; kaydet(); return sagCiz();
      case 'klipSil': ses.sil(Number(id)); return ciz();
      case 'projeIndir': { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify(film, null, 2)], { type: 'application/json' })); a.download = 'astronomer-observatory-rota.json'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000); return; }
      case 'rDuraklat': if (S.render) { S.render.duraklat = !S.render.duraklat; renderArayuz(); } return;
      case 'rBitir': if (S.render) S.render.bitir = true; return;
      case 'rIptal': if (S.render) S.render.iptal = true; return;
    }
  }

  // ------------------------------------------------------------
  // Açma / kapama
  // ------------------------------------------------------------
  function ac() {
    if (S.acik) return;
    if (c.fpAktif()) c.fpBitir();
    kokKur(); fxKur();
    film ??= yukle(); S.secili ??= film.sahneler[0].id;
    S.onceki = { fov: kamera.fov, poz: kamera.position.clone(), hedef: kontroller.target.clone(), pr: renderer.getPixelRatio(), kontrol: kontroller.enabled, gece: c.ortam.deger, kuat: kamera.quaternion.clone() };
    kontroller.enabled = false; c.kapilar(true);
    S.acik = true; S.gece = -1; S.cati = null; S.onizW = 0; S.serbest = false; S.T = Math.min(S.T, Math.max(0, toplam() - 0.02));
    document.body.classList.add('studyo-acik'); kok.hidden = false; ciz();
  }
  function kapat() {
    if (!S.acik || S.mesgul) return;
    durdur(); if (S.tam) tamCik();
    S.acik = false; kok.hidden = true; document.body.classList.remove('studyo-acik');
    stKontrol.enabled = false; catiAyarla(false); c.kubbeOpak(null); c.kapilar(false);
    const o = S.onceki; kamera.fov = o.fov; kamera.position.copy(o.poz); kamera.quaternion.copy(o.kuat); kontroller.target.copy(o.hedef); kontroller.enabled = o.kontrol;
    renderer.setPixelRatio(o.pr); c.ortam.deger = S.gece < 0 ? o.gece : S.gece; c.ortamUygula(c.ortam.deger);
    c.boyutla(); kontroller.update();
  }
  // #departman araç çubuğuna stüdyo düğmesi (işaretlemeye dokunmadan, çalışma zamanında)
  let dugme = null;
  function dugmeEtiketi() { if (dugme) { const m = L('Video Stüdyosu', 'Video Studio'); dugme.title = m; dugme.setAttribute('aria-label', m); } }
  function dugmeEkle() {
    const cubuk = document.querySelector('#departman'); if (!cubuk || document.querySelector('#st-ac')) return;
    dugme = document.createElement('button'); dugme.id = 'st-ac'; dugme.type = 'button'; dugme.innerHTML = IKON; dugme.onclick = ac;
    cubuk.append(dugme); dugmeEtiketi();
  }
  dugmeEkle();

  const API = {
    kare, ac, kapat, oynat, durdur, git, disaAktar,
    acik: () => S.acik, durum: () => ({ acik: S.acik, mesgul: S.mesgul, oynuyor: S.oynuyor, T: +S.T.toFixed(2), toplam: film ? +toplam().toFixed(2) : 0, sahne: film?.sahneler.length ?? 0, serbest: S.serbest, hata: S.hata, render: S.render ? { n: S.render.n, N: S.render.N, asama: S.render.asama } : null, sonuc: S.sonuc ? { ...S.sonuc, blob: undefined } : null }),
    film: () => film, sonuc: () => S.sonuc, senaryo: (ad) => { film.sahneler = SENARYOLAR[ad].uret(); if (SENARYOLAR[ad].bicim) film.bicim = SENARYOLAR[ad].bicim; S.secili = film.sahneler[0].id; S.T = 0; S.onizW = 0; kaydet(); ciz(); },
    ayarla: (o) => { Object.assign(film, o); S.onizW = 0; kaydet(); ciz(); }, yenile: () => ciz(), ses,
  };
  window.__studyo = API;
  return API;
}
