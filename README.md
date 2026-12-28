# BodeScope

Bode diyagramını blok blok öğreten etkileşimli bir araç. Kaydırıcıyı oynatırsınız; genlik, faz, asimptot ve aradaki düzeltme farkı anında değişir.

**[Siteyi aç → furkanyildiz-control.github.io/bodescope](https://furkanyildiz-control.github.io/bodescope/)**

![BodeScope: ikinci derece karmaşık çift sayfası](docs/ekran.png)

## Sayfalar

| Sayfa | Değiştirdiğiniz | Gördüğünüz |
|---|---|---|
| 1. Sabit kazanç | K ve işareti | 10 kat = +20 dB; K < 0 fazı 180° kaydırır |
| 2. Orijin sⁿ | n = −3 … +3, K | Her integratör −20 dB/dek ve −90° ekler |
| 3. 1. derece reel | Kökün yeri (LHP ↔ RHP), sıfır/kutup | Genlik aynı kalır, faz ters döner |
| 4. 2. derece karmaşık | ωₙ, ζ | Rezonans tepesi ve ωₙ'deki 20·log(2ζ) farkı |
| 5. Zaman gecikmesi | T, isteğe bağlı bir kutup | Genlik 0 dB kalır, −180° geçişi sola kayar |
| 6. Hepsini topla | Kendi G(s)'iniz | Her bloğun katkısı ve toplam |

## Kullanım

- Sayfalar arasında üstteki adımlarla veya ← → tuşlarıyla geçin.
- Grafiğin üstünde gezinin: o frekanstaki gerçek değer, asimptot ve fark tabloda görünür.
- **Eğriyi sabitle** o anki eğriyi gri bırakır; parametreyi değiştirip önceki haliyle karşılaştırın.
- Lejanttaki bir öğeye tıklayınca o katman gizlenir.

![BodeScope: blokların toplamı](docs/toplam.png)

## Yerelde çalıştırma

`index.html` dosyasını indirip tarayıcıda açmanız yeterli. React, KaTeX ve yazı tipleri CDN'den yüklendiği için internet bağlantısı gerekir.

Kodu değiştirdikten sonra sayfayı yeniden üretmek için:

```bash
npm install
npm run build
```

| Dosya | İçerik |
|---|---|
| `src/bode.js` | Hesaplama motoru: blokların gerçek ve asimptotik genlik/fazı |
| `src/app.jsx` | Arayüz ve grafik çizimi |
| `src/shell.html` | Sayfa iskeleti ve stiller |
| `index.html` | Derlenmiş site (elle düzenlemeyin) |

## Yöntem

- Faz asimptotu, kırılma frekansının 0.1 ve 10 katı arasında doğrusal alınır. Karmaşık çiftte de aynı köşeler kullanılır; bazı kitaplar burada ζ'ya bağlı köşeler seçer.
- Zaman gecikmesinin asimptotu yoktur; gecikme kendi gerçek fazıyla toplanır.
- Blokların fazı ayrı ayrı hesaplanıp toplandığı için eğride ±180° sıçraması olmaz.

## English

BodeScope is an interactive Bode plot tool (Turkish UI) that shows exact curves, straight-line asymptotes and the correction between them for each building block of a transfer function.

## Lisans

[MIT](LICENSE)
