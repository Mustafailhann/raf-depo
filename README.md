# Raf | Depo takibi

Her fiziksel cihaz için benzersiz barkod veya seri numarası kullanılır. Aynı marka ve modeldeki tüm cihazlar tek stok satırında sayılır. Ürün kutusunda her cihaz için aynı olan bir ürün kodu varsa cihazın kendi seri numarasını okutun.

## İlk kayıt

1. **Stok girişi** ekranında okuyucuyla cihazın kodunu okutun. Elle giriyorsanız Enter tuşuna basın. Telefondan **Kamerayı aç** düğmesini kullanın.
2. Birden fazla cihaz aynı modelse diğer kodları da aynı penceredeki barkod alanına okutun. Bir seferde en fazla 50 barkod eklenebilir.
3. Kayıtlı modeli seçin veya marka ve modeli yazın. İsterseniz rafı da girin. **Stoğa ekle** düğmesine basın.
4. Stok satırına dokunarak cihazları görün. Yeni bir cihaz için **Barkod ekle** düğmesi modeli hazır getirir.

**Sorgula** cihazın mevcut durumunu gösterir. **Stok çıkışı** onay ister. Geri gelen cihaz aynı kodla yeniden stoğa alınabilir. Stokta bulunan bir cihazın rafı, markası veya modeli cihaz detayından düzeltilebilir.

Örnek ekranında KAM-001 ve KAM-002 kodlarına dokunarak iki cihazın tek satırda sayıldığını görebilirsiniz. Bu ekran gerçek kayıt oluşturmaz.

## Veri ve erişim

- Uygulama tek depo ve aynı ChatGPT hesabıyla açılan cihazlar için tasarlandı. İnternet bağlantısı gerekir. Açık sayfa diğer cihazlardan gelen kayıtları yaklaşık sekiz saniyede bir, ayrıca pencere etkinleştiğinde alır.
- Marka ve model eşleşmesinde büyük ve küçük harflerle fazladan boşluklar dikkate alınmaz. Barkodlar metin olarak saklanır. Büyük ve küçük harf farkı ile baştaki sıfırlar korunur.
- Giriş, çıkış ve düzeltme hareketleri kullanıcı bazında saklanır. Her kodun son hareketi stok durumunu belirler. Veritabanındaki benzersiz sürüm anahtarı eşzamanlı mükerrer kayıtları engeller.
- CSV indir seçeneği filtrelenmiş stok listesini veya hareketleri verir. Hesap tablosuna aktarırken baştaki sıfırları korumak için barkod sütununu metin olarak seçin.
- Kamera görüntüleri tarayıcıda ZXing ile işlenir. Fotoğraflar sunucuya gönderilmez. Donanım okuyucusunda klavye modu ve Enter sonlandırması kullanın. F2 barkod alanına geçer.

## Yerel geliştirme

Node.js 24 ve npm ile çalışır. Ana dizinde aşağıdaki komutları sırayla çalıştırın. SQL komutu yalnızca boş geliştirme veritabanı ilk kez oluşturulurken gerekir.

```sh
npm ci
node --import tsx --test tests/stock.test.mjs
npm run build
node --import ./scripts/sites-env.mjs ./node_modules/wrangler/bin/wrangler.js d1 execute DB --local --config dist/server/wrangler.json --persist-to .wrangler/state --file drizzle/0000_fair_timeslip.sql
npm run dev -- --hostname 127.0.0.1
```

Yerel geliştirmede terminalde gösterilen adresi kullanın. Geliştirme oturumu ve verileri yayındaki depodan ayrıdır. Kamera erişimi için telefonunuzda özel HTTPS bağlantısını açın. Altyapı ve yerel oturum ayrıntıları FRAMEWORK.md dosyasındadır.
