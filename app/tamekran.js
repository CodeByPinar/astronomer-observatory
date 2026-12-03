// Tam ekran yöneticisi (Fullscreen API). Modlar: panel (genel panel), sahne (yalnızca 3B kampüs),
// fp (birinci şahıs), uygulama (araştırma bilgisayarı). ESC tarayıcı tarafından tam ekrandan çıkarır.
export const TAM = { mod: null };
const destek = () => !!document.documentElement.requestFullscreen;
export const tamEkranDestekleniyor = destek;
export const tamEkranda = () => !!document.fullscreenElement;

export async function tamEkranGir(mod = 'panel', el = document.documentElement) {
  if (!destek()) return false;
  try {
    if (document.fullscreenElement && document.fullscreenElement !== el) await document.exitFullscreen();
    if (!document.fullscreenElement) await el.requestFullscreen({ navigationUI: 'hide' });
    TAM.mod = mod; document.body.dataset.tamEkran = mod; yay();
    return true;
  } catch (h) { console.warn('[tam ekran]', h.message); return false; }
}
export async function tamEkranCik() { try { if (document.fullscreenElement) await document.exitFullscreen(); } catch {} }
export const tamEkranDegistir = (mod, el) => (document.fullscreenElement ? tamEkranCik() : tamEkranGir(mod, el));
function yay() { dispatchEvent(new CustomEvent('ao:tamekran', { detail: { aktif: !!document.fullscreenElement, mod: TAM.mod } })); }
document.addEventListener('fullscreenchange', () => {
  if (!document.fullscreenElement) { TAM.mod = null; delete document.body.dataset.tamEkran; }
  else if (!TAM.mod) { TAM.mod = 'panel'; document.body.dataset.tamEkran = 'panel'; }
  yay();
});
