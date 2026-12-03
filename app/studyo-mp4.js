// Astronomer Observatory — Video Stüdyosu: gerçek MP4 dışa aktarma.
// WebCodecs (VideoEncoder H.264 + AudioEncoder AAC) ile kare kare kodlar ve dosyayı burada
// yazılan küçük ISO-BMFF (MP4) yazıcısıyla birleştirir. Harici kitaplık kullanılmaz.
// moov kutusu başa yazılır (fast start); video ve ses 1 saniyelik parçalarla harmanlanır.

const u32 = (n) => [(n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255];
const u16 = (n) => [(n >> 8) & 255, n & 255];
const u64 = (n) => [...u32(Math.floor(n / 2 ** 32)), ...u32(n >>> 0)];
const yazi = (s) => [...s].map((c) => c.charCodeAt(0));
const sifir = (n) => new Array(n).fill(0);
function kutu(tip, ...ic) {
  const boy = ic.reduce((s, p) => s + p.length, 0) + 8, b = new Uint8Array(boy);
  new DataView(b.buffer).setUint32(0, boy); b.set(yazi(tip), 4);
  let o = 8; for (const p of ic) { b.set(p, o); o += p.length; }
  return b;
}
const tam = (tip, surum, bayrak, ...ic) => kutu(tip, [surum, (bayrak >> 16) & 255, (bayrak >> 8) & 255, bayrak & 255], ...ic);
const MATRIS = [...u32(0x10000), ...sifir(12), ...u32(0x10000), ...sifir(12), ...u32(0x40000000)];
const RENK = { primaries: { bt709: 1, bt470bg: 5, smpte170m: 6 }, transfer: { bt709: 1, smpte170m: 6, 'iec61966-2-1': 13 }, matrix: { rgb: 0, bt709: 1, bt470bg: 5, smpte170m: 6 } };

// iz: { tur: 'video'|'ses', olcek, ornekler: [{ boyut, sure, anahtar, kayma }], parcalar: [{ ilk, adet, ofset }], ... }
function stbl(iz, giris) {
  const o = iz.ornekler, stts = [], ctts = [];
  for (const s of o) { const son = stts[stts.length - 1]; if (son && son[1] === s.sure) son[0]++; else stts.push([1, s.sure]); }
  const kaymali = o.some((s) => s.kayma);
  if (kaymali) for (const s of o) { const son = ctts[ctts.length - 1]; if (son && son[1] === s.kayma) son[0]++; else ctts.push([1, s.kayma]); }
  const stsc = []; iz.parcalar.forEach((p, i) => { const son = stsc[stsc.length - 1]; if (!son || son[1] !== p.adet) stsc.push([i + 1, p.adet]); });
  const buyuk = iz.parcalar.some((p) => p.ofset > 0xfffffff0);
  const kutular = [
    tam('stsd', 0, 0, u32(1), giris),
    tam('stts', 0, 0, u32(stts.length), stts.flatMap(([n, d]) => [...u32(n), ...u32(d)])),
  ];
  if (kaymali) kutular.push(tam('ctts', 0, 0, u32(ctts.length), ctts.flatMap(([n, d]) => [...u32(n), ...u32(d)])));
  if (iz.tur === 'video') { const a = o.map((s, i) => (s.anahtar ? i + 1 : 0)).filter(Boolean); kutular.push(tam('stss', 0, 0, u32(a.length), a.flatMap(u32))); }
  kutular.push(
    tam('stsc', 0, 0, u32(stsc.length), stsc.flatMap(([ilk, adet]) => [...u32(ilk), ...u32(adet), ...u32(1)])),
    tam('stsz', 0, 0, u32(0), u32(o.length), o.flatMap((s) => u32(s.boyut))),
    buyuk ? tam('co64', 0, 0, u32(iz.parcalar.length), iz.parcalar.flatMap((p) => u64(p.ofset))) : tam('stco', 0, 0, u32(iz.parcalar.length), iz.parcalar.flatMap((p) => u32(p.ofset))),
  );
  return kutu('stbl', ...kutular);
}
function trak(iz, kimlik, filmOlcek) {
  const sureIz = iz.ornekler.reduce((s, x) => s + x.sure, 0), sureFilm = Math.round((sureIz / iz.olcek) * filmOlcek), video = iz.tur === 'video';
  let giris;
  if (video) {
    const ek = [kutu('avcC', iz.avcC)], r = iz.renk;
    if (r && RENK.primaries[r.primaries] != null && RENK.transfer[r.transfer] != null && RENK.matrix[r.matrix] != null) ek.push(kutu('colr', yazi('nclx'), u16(RENK.primaries[r.primaries]), u16(RENK.transfer[r.transfer]), u16(RENK.matrix[r.matrix]), [r.fullRange ? 0x80 : 0]));
    giris = kutu('avc1', sifir(6), u16(1), sifir(16), u16(iz.w), u16(iz.h), u32(0x480000), u32(0x480000), u32(0), u16(1), sifir(32), u16(0x18), [0xff, 0xff], ...ek);
  } else {
    const asc = [...iz.asc], dsi = [0x05, asc.length, ...asc], dcd = [0x04, 13 + dsi.length, 0x40, 0x15, 0, 0, 0, ...u32(iz.bitHizi), ...u32(iz.bitHizi), ...dsi], sl = [0x06, 1, 2];
    const es = [0x03, 3 + dcd.length + sl.length, 0, 0, 0, ...dcd, ...sl];
    giris = kutu('mp4a', sifir(6), u16(1), sifir(8), u16(iz.kanal), u16(16), sifir(4), u32(iz.olcek * 65536), tam('esds', 0, 0, es));
  }
  return kutu('trak',
    tam('tkhd', 0, 3, u32(0), u32(0), u32(kimlik), u32(0), u32(sureFilm), sifir(8), u16(0), u16(0), u16(video ? 0 : 0x100), u16(0), MATRIS, u32(video ? iz.w * 65536 : 0), u32(video ? iz.h * 65536 : 0)),
    kutu('mdia',
      tam('mdhd', 0, 0, u32(0), u32(0), u32(iz.olcek), u32(sureIz), u16(0x55c4), u16(0)),
      tam('hdlr', 0, 0, u32(0), yazi(video ? 'vide' : 'soun'), sifir(12), yazi(video ? 'VideoHandler' : 'SoundHandler'), [0]),
      kutu('minf',
        video ? tam('vmhd', 0, 1, sifir(8)) : tam('smhd', 0, 0, sifir(4)),
        kutu('dinf', tam('dref', 0, 0, u32(1), tam('url ', 0, 1))),
        stbl(iz, giris))));
}
// izler: [{ ..., veri: [Uint8Array] }] → Blob
export function mp4Yaz(izler) {
  const FILM = 1000, ftyp = kutu('ftyp', yazi('isom'), u32(0x200), yazi('isom'), yazi('iso2'), yazi('avc1'), yazi('mp41'));
  // Harmanlama: her izin örnekleri ~1 sn'lik parçalara bölünür, parçalar zaman sırasıyla yazılır
  const sira = [];
  for (const iz of izler) {
    iz.parcalar = []; let t = 0, ilk = 0, bas = 0;
    iz.ornekler.forEach((s, i) => {
      t += s.sure;
      if (t - bas >= iz.olcek || i === iz.ornekler.length - 1) { const p = { ilk, adet: i - ilk + 1, ofset: 0, zaman: bas / iz.olcek, iz }; iz.parcalar.push(p); sira.push(p); ilk = i + 1; bas = t; }
    });
  }
  sira.sort((a, b) => a.zaman - b.zaman || (a.iz.tur === 'video' ? -1 : 1));
  const sure = Math.max(...izler.map((iz) => iz.ornekler.reduce((s, x) => s + x.sure, 0) / iz.olcek));
  const moov = () => kutu('moov', tam('mvhd', 0, 0, u32(0), u32(0), u32(FILM), u32(Math.round(sure * FILM)), u32(0x10000), u16(0x100), sifir(10), MATRIS, sifir(24), u32(izler.length + 1)), ...izler.map((iz, i) => trak(iz, i + 1, FILM)));
  const veriBoyu = izler.reduce((s, iz) => s + iz.ornekler.reduce((a, x) => a + x.boyut, 0), 0), genis = veriBoyu + 16 > 0xffffffff;
  const yerlestir = (taban) => { let o = taban; for (const p of sira) { p.ofset = o; for (let i = p.ilk; i < p.ilk + p.adet; i++) o += p.iz.ornekler[i].boyut; } };
  yerlestir(0); let m = moov();
  if (!genis && ftyp.length + m.length + 8 + veriBoyu > 0xfffffff0) { for (const p of sira) p.ofset = 2 ** 32 + 1; m = moov(); } // co64 boyutuyla yeniden ölç
  yerlestir(ftyp.length + m.length + (genis ? 16 : 8)); m = moov();
  const mdatBas = genis ? new Uint8Array([...u32(1), ...yazi('mdat'), ...u64(veriBoyu + 16)]) : new Uint8Array([...u32(veriBoyu + 8), ...yazi('mdat')]);
  const parcalar = [ftyp, m, mdatBas];
  for (const p of sira) for (let i = p.ilk; i < p.ilk + p.adet; i++) parcalar.push(p.iz.veri[i]);
  return new Blob(parcalar, { type: 'video/mp4' });
}

// ------------------------------------------------------------
// Kodlayıcı seçimi
// ------------------------------------------------------------
export const webCodecsVar = () => typeof VideoEncoder === 'function' && typeof VideoFrame === 'function';
export function onerilenBitHizi(w, h, fps, kalite = 1) { return Math.round(w * h * Math.min(fps, 30) * 0.19 * (fps > 30 ? 1.5 : 1) * kalite); }
export async function videoAyariSec(w, h, fps, bitHizi) {
  if (!webCodecsVar()) return null;
  const mbs = Math.ceil(w / 16) * Math.ceil(h / 16), hiz = mbs * fps;
  // H.264 seviyeleri: [onaltılık, azami MB/sn, azami kare MB]
  const seviyeler = [[0x28, 245760, 8704], [0x2a, 522240, 8704], [0x32, 589824, 22080], [0x33, 983040, 36864], [0x34, 2073600, 36864]].filter(([, a, b]) => hiz <= a && mbs <= b);
  for (const hiz2 of ['no-preference', 'prefer-software']) for (const [sev] of seviyeler) for (const profil of ['6400', '4d40', '42e0']) {
    const ayar = { codec: `avc1.${profil}${sev.toString(16).padStart(2, '0')}`, width: w, height: h, bitrate: bitHizi, framerate: fps, latencyMode: 'quality', avc: { format: 'avc' }, hardwareAcceleration: hiz2 };
    try { const r = await VideoEncoder.isConfigSupported(ayar); if (r.supported) return ayar; } catch { /* sıradaki */ }
  }
  return null;
}
export async function sesAyariSec(ornekHizi = 48000, kanal = 2) {
  if (typeof AudioEncoder !== 'function') return null;
  const ayar = { codec: 'mp4a.40.2', sampleRate: ornekHizi, numberOfChannels: kanal, bitrate: 192000 };
  try { return (await AudioEncoder.isConfigSupported(ayar)).supported ? ayar : null; } catch { return null; }
}

// ------------------------------------------------------------
// Kayıt oturumu
// ------------------------------------------------------------
export class Mp4Kaydedici {
  constructor({ w, h, fps, ayar }) {
    Object.assign(this, { w, h, fps, ayar, hata: null, kare: 0 });
    this.video = { tur: 'video', olcek: fps * 1000, w, h, ornekler: [], veri: [], avcC: null, renk: null, zaman: [] };
    this.ses = null;
    this.kodlayici = new VideoEncoder({
      output: (parca, meta) => {
        const d = new Uint8Array(parca.byteLength); parca.copyTo(d);
        if (meta?.decoderConfig?.description) { const a = meta.decoderConfig.description; this.video.avcC = new Uint8Array(a.buffer ?? a, a.byteOffset ?? 0, a.byteLength); }
        if (meta?.decoderConfig?.colorSpace) this.video.renk = meta.decoderConfig.colorSpace;
        this.video.veri.push(d); this.video.zaman.push(parca.timestamp);
        this.video.ornekler.push({ boyut: d.length, sure: 1000, anahtar: parca.type === 'key', kayma: 0 });
      },
      error: (e) => { this.hata = e; },
    });
    this.kodlayici.configure(ayar);
  }
  // kaynak: canvas (veya ImageBitmap); kare zamanı kare numarasından hesaplanır
  async kareEkle(kaynak) {
    if (this.hata) throw this.hata;
    const us = 1e6 / this.fps, f = new VideoFrame(kaynak, { timestamp: Math.round(this.kare * us), duration: Math.round(us) });
    this.kodlayici.encode(f, { keyFrame: this.kare % (this.fps * 2) === 0 }); f.close(); this.kare++;
    while (this.kodlayici.encodeQueueSize > 6) await new Promise((r) => setTimeout(r, 2));
  }
  // tampon: AudioBuffer (miksaj çıktısı)
  async sesEkle(tampon, ayar) {
    const iz = { tur: 'ses', olcek: tampon.sampleRate, kanal: tampon.numberOfChannels, bitHizi: ayar.bitrate, ornekler: [], veri: [], asc: null };
    let hata = null;
    const k = new AudioEncoder({
      output: (parca, meta) => {
        const d = new Uint8Array(parca.byteLength); parca.copyTo(d);
        if (meta?.decoderConfig?.description) { const a = meta.decoderConfig.description; iz.asc = new Uint8Array(a.buffer ?? a, a.byteOffset ?? 0, a.byteLength); }
        iz.veri.push(d); iz.ornekler.push({ boyut: d.length, sure: 1024, anahtar: true, kayma: 0 });
      },
      error: (e) => { hata = e; },
    });
    k.configure(ayar);
    const N = tampon.length, C = tampon.numberOfChannels, ADIM = 1024 * 16;
    for (let o = 0; o < N; o += ADIM) {
      const n = Math.min(ADIM, N - o), veri = new Float32Array(n * C);
      for (let c = 0; c < C; c++) veri.set(tampon.getChannelData(c).subarray(o, o + n), c * n);
      const ad = new AudioData({ format: 'f32-planar', sampleRate: tampon.sampleRate, numberOfFrames: n, numberOfChannels: C, timestamp: Math.round((o / tampon.sampleRate) * 1e6), data: veri });
      k.encode(ad); ad.close();
      while (k.encodeQueueSize > 8) await new Promise((r) => setTimeout(r, 2));
    }
    await k.flush(); k.close();
    if (hata) throw hata;
    if (!iz.asc) { const fi = [96000, 88200, 64000, 48000, 44100, 32000, 24000, 22050, 16000, 12000, 11025, 8000].indexOf(tampon.sampleRate); iz.asc = new Uint8Array([(2 << 3) | (fi >> 1), ((fi & 1) << 7) | (C << 3)]); }
    if (iz.ornekler.length) this.ses = iz;
  }
  async bitir() {
    await this.kodlayici.flush(); this.kodlayici.close();
    if (this.hata) throw this.hata;
    const v = this.video;
    if (!v.ornekler.length || !v.avcC) throw new Error('Kodlayıcı çıktı üretmedi.');
    // Sunum sırası kod çözme sırasından farklıysa (B kareleri) kayma tablosu yazılır
    const us = 1e6 / this.fps, sirali = v.zaman.every((z, i) => i === 0 || z > v.zaman[i - 1]);
    if (!sirali) { const k = v.zaman.map((z, i) => Math.round(z / us) - i), taban = Math.min(...k); v.ornekler.forEach((s, i) => { s.kayma = (k[i] - taban) * 1000; }); }
    return mp4Yaz(this.ses ? [v, this.ses] : [v]);
  }
  iptal() { try { this.kodlayici.close(); } catch { /* zaten kapalı */ } }
}
