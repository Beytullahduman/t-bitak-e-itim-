# Raf

Atölye ve eğitimlerde kaynakları kısa kod ve QR ile paylaşmak için küçük bir web uygulaması. Katılımcı hesap açmaz: QR'ı okutur ya da siteye girip 6 haneli kodu yazar.

JavaScript ile yazıldı, Vercel'de çalışır, kayıtlarını Turso'da (internetteki SQLite) tutar. Ek paket kullanmaz. "Raf" çalışma adıdır; `lib/sayfalar.js` içindeki `AD` satırından değişir.

| Dosya | Görevi |
|---|---|
| `api/index.js` | Vercel'in çalıştırdığı giriş noktası |
| `lib/raf.js` | Kurallar: girişler, isim ayarı, eğitmen paneli |
| `lib/gorunum.js` | Görünüm: arka plan, dört köşe, yüklenen görsellerin denetimi |
| `lib/sayfalar.js` | Ekranların HTML'i |
| `lib/db.js` | Veritabanı bağlantısı |
| `lib/qr.js` | QR kod üretimi |
| `public/` | Görünüm (CSS) ve küçük kolaylıklar |

## Ayarlar

| Ortam değişkeni | Açıklama |
|---|---|
| `EGITMEN_SIFRESI` | Eğitmen şifresi, en az 10 karakter. Değişince açık oturumlar kapanır |
| `TURSO_DATABASE_URL`, `TURSO_AUTH_TOKEN` | Vercel'de Turso bağlanınca kendiliğinden gelir |

`vercel.json` içindeki günlük görev, 30 günü dolan isimleri siler ve ücretsiz veritabanının 10 gün kullanılmayınca uykuya geçmesini önler.

## Bilgisayarda deneme

Node.js 24 gerekir. Turso ayarlanmadıysa kayıtlar `raf.db` dosyasına yazılır.

```powershell
$env:EGITMEN_SIFRESI = "en-az-on-karakter"
node yerel.js
```

Testler: `node --test`
