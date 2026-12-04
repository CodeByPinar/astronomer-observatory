# 3B varlıklar — kaynak ve lisans

## İnsan karakterleri (`karakter/`)

Kaynak: [Microsoft Rocketbox Avatar Library](https://github.com/microsoft/Microsoft-Rocketbox) — Lisans: **MIT**
(telif: Microsoft Corporation; lisans metni `karakter/LICENSE.txt` içinde, dağıtımda birlikte bulunmalıdır).

- 12 avatar FBX'ten GLB'ye dönüştürüldü; dokular 1024 px (mobil için 512 px, `_m`) boyutuna küçültüldü.
- `anim_m.glb` / `anim_f.glb`: kütüphanenin masada oturma hareket yakalama klipleri (`sit_table_*`), 12 kare/sn.
- Ajan–avatar eşlemesi ve prosedürel katmanlar (kol IK, parmak, bakış, göz kırpma, gözlük): `public/app/karakter.js`.
- Kıyafetlerde gerçek kurum logosu yoktur. Avatar yüklenemezse eski prosedürel karakter kullanılır.

## Dış mekân varlıkları

Bu bölümdeki tüm dosyalar [Poly Haven](https://polyhaven.com) üzerinden indirilmiştir.
Lisans: **CC0 1.0** (kamu malı; atıf zorunlu değildir, ticari kullanım serbesttir) — https://polyhaven.com/license

Yeniden indirmek için: `node scripts/varliklari-indir.mjs public/models`
(gökyüzü görseli indirildikten sonra `ffmpeg` ile 4096×2048 boyutuna küçültülür.)

## Modeller (`polyhaven/`, glTF, 1K doku)

| Varlık | Kullanım |
|--------|----------|
| shrub_02 | Yol kenarı doğal çalılar (yakın LOD) |
| shrub_03 | Saksı bitkileri |
| fern_02 | Çiçek tarhlarında eğrelti |
| flower_ursinia | Çiçek tarhlarında yakın plan çiçekler |
| planter_box_02 | Ahşap saksı kasaları |
| rock_moss_set_01 | Peyzaj kayaları |

## Dokular (`dokular/`, 1K JPG)

asphalt_02 (yollar, otoparklar) · concrete_pavers (kaldırım ve meydanlar) · herringbone_pavement_03 (yaya omurgaları) ·
leafy_grass (çim) · gravel_floor_02 (gözlem çayırı çevresi) · wood_chips (tarh malçı) · bark_brown_02, pine_bark (ağaç gövdeleri)

## HDRI (`hdri/`)

kloofendal_48d_partly_cloudy_puresky — 1K HDR (yansıma/çevre aydınlatması) ve tonlanmış JPG'den küçültülmüş `gok_4k.jpg` (gökyüzü).

## Prosedürel üretilenler (indirilmiş model değildir)

- **Araçlar** (`public/app/arac.js`): sedan, SUV, elektrikli hatchback, panelvan, pikap. Belirtilen kaynaklarda
  lisansı uygun, gerçekçi ve web için yeterince hafif modern araç modeli bulunmadığından ayrıntılı prosedürel geometri kullanıldı
  (Poly Haven'da modern araç yok; Kenney araçları stilize/oyuncak oranlı; Sketchfab indirmeleri hesap girişi gerektirir).
- **Ağaçlar** (`public/app/bitki.js`): çınar, ıhlamur, huş, kızılçam, ladin, servi, süs kirazı, Japon akçaağacı.
  Poly Haven ağaç modelleri 0,3–17 milyon üçgen olduğundan gerçek zamanlı kampüs için uygun değildir.

## Sesler (`public/app/sesler/`)

75 ses dosyasının tamamı `scripts/ses-uret.mjs` ile sayısal olarak sentezlenir (gürültü, süzgeç, salınıcı, zarf) ve `ffmpeg` ile MP3'e
dönüştürülür; kayıt ya da üçüncü taraf örnek kullanılmaz, bu yüzden telif kısıtı yoktur. Yeniden üretmek için: `npm run sesler`.
Telsiz ve konuşma uğultusu sesleri anlaşılır söz içermez. Oynatma: `public/app/ses.js`.
