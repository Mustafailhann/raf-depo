# Raf | Depo takibi

Her fiziksel cihaz için benzersiz barkod veya seri numarası kullanılır. Aynı marka ve modeldeki tüm cihazlar tek stok satırında sayılır. Ürün kutusunda her cihaz için aynı olan bir ürün kodu varsa cihazın kendi seri numarasını okutun.

## İlk kayıt

1. **Stok girişi** ekranında **Fotoğraftan ekle** düğmesine dokunun. **Fotoğraf çek** ile tek kutunun ön yüzünü çekin veya **Fotoğraf seç** ile galeriden bir görüntü alın. Model kodunun okunabildiği, parlamayan bir açı seçin.
2. Ürün adı, marka ve model alanları okunan yazılarla doldurulur. Metinleri kontrol edin ve gerekirse düzenleyin. **Kırp** ile çerçeveyi ya da köşelerini sürükleyerek görseli düzeltin. Görselin tamamının kaydedilmesini istemiyorsanız önizlemeyi inceleyin. Kutunun sınırı veya ürün doğru ayrıştırılamazsa görüntünün büyük bir kısmı seçilebilir.
3. **Cihaz barkodları** alanındaki kamera simgesiyle seri numarasını okutun. Bilgisayarda okuyucuyu kullanabilir veya kodu elle girip Enter tuşuna basabilirsiniz. Aynı modelden birden fazla cihaz varsa bu alana en fazla 50 benzersiz barkod eklenebilir.
4. İsterseniz rafı girin. **Stoğa ekle** ile kaydedin. Tekrar aynı ürünü kaydetmek için stok satırını açıp **Barkod ekle** düğmesini kullanın. Aynı modeli yeniden fotoğraflamanız gerekmez. Model detayında fotoğrafa dokunarak büyütebilirsiniz.
5. Önce barkod kullanmak için giriş ekranında **Barkod tara** seçeneği vardır. Kayıtlı modelleri seçebilir, yeni modelde fotoğraf çekebilir veya bilgileri elle yazabilirsiniz.

**Sorgula** cihazın mevcut durumunu gösterir. **Stok çıkışı** onay ister. Geri gelen cihaz aynı kodla yeniden stoğa alınabilir. Stokta bulunan bir cihazın rafı, markası veya modeli cihaz detayından düzeltilebilir.

Örnek ekranında KAM-001 ve KAM-002 kodlarına dokunarak iki cihazın tek satırda sayıldığını görebilirsiniz. Bu ekran gerçek kayıt oluşturmaz.

## Veri ve erişim

- Uygulama tek depo ve aynı ChatGPT hesabıyla açılan cihazlar için tasarlandı. İnternet bağlantısı gerekir. Açık sayfa diğer cihazlardan gelen kayıtları yaklaşık sekiz saniyede bir, ayrıca pencere etkinleştiğinde alır.
- Marka ve model eşleşmesinde büyük ve küçük harflerle fazladan boşluklar dikkate alınmaz. Barkodlar metin olarak saklanır. Büyük ve küçük harf farkı ile baştaki sıfırlar korunur.
- Giriş, çıkış ve düzeltme hareketleri kullanıcı bazında saklanır. Her kodun son hareketi stok durumunu belirler. Veritabanındaki benzersiz sürüm anahtarı eşzamanlı mükerrer kayıtları engeller.
- CSV indir seçeneği filtrelenmiş stok listesini veya hareketleri verir. Hesap tablosuna aktarırken baştaki sıfırları korumak için barkod sütununu metin olarak seçin.
- Barkodlar ZXing ile, kutu yazıları Türkçe ve İngilizce Tesseract OCR ile tarayıcıda okunur. OCR sonucu baskı tipi, netlik ve ışığa bağlıdır. Sunucuya yalnızca kaydettiğiniz bilgiler ve onaylanan ürün görselinin küçültülmüş JPEG kopyası gider. Görsel hesabınıza özel R2 alanında tutulur ve modeldeki cihazlar tarafından paylaşılır. Orijinal fotoğraf dosyası yüklenmez. Donanım okuyucusunda klavye modu ve Enter sonlandırması kullanın. F2 barkod alanına geçer.

## Yerel geliştirme

Node.js 24 ve npm ile çalışır. Ana dizinde aşağıdaki komutları sırayla çalıştırın. Boş geliştirme veritabanında iki SQL dosyasını sırayla uygulayın. Önceki sürümden geçiş yapıyorsanız yalnızca uygulanmamış dosyayı çalıştırın.

```sh
npm ci
node --import tsx --test tests/*.test.mjs
npm run build
node --import ./scripts/sites-env.mjs ./node_modules/wrangler/bin/wrangler.js d1 execute DB --local --config dist/server/wrangler.json --persist-to .wrangler/state --file drizzle/0000_fair_timeslip.sql
node --import ./scripts/sites-env.mjs ./node_modules/wrangler/bin/wrangler.js d1 execute DB --local --config dist/server/wrangler.json --persist-to .wrangler/state --file drizzle/0001_good_vulture.sql
npm run dev -- --hostname 127.0.0.1
```

Yerel geliştirmede terminalde gösterilen adresi kullanın. Geliştirme oturumu ve verileri yayındaki depodan ayrıdır. Kamera erişimi için telefonunuzda özel HTTPS bağlantısını açın. Altyapı ve yerel oturum ayrıntıları FRAMEWORK.md dosyasındadır.
