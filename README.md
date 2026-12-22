# Logos Tech | Depo takibi

Aynı marka ve modeldeki cihazlar tek stok satırında sayılır. Ortak ürün barkodu her okutmada 1 adet ekler. Cihaza özel seri numaraları birer kez kaydedilir.

## İlk kayıt

Stok listesinden **Sekizde Sekiz ürünleri** veya **Logos ürünleri** sekmesini seçin. Her firmanın stokları ve hareketleri ayrı tutulur.

1. **Stok girişi** ekranında **Fotoğraftan ekle** düğmesine dokunun. **Fotoğraf çek** ile tek kutunun ön yüzünü çekin veya **Fotoğraf seç** ile galeriden bir görüntü alın. Model kodunun okunabildiği, parlamayan bir açı seçin.
2. Belirgin parlama algılanırsa fotoğraf reddedilir. Kırmızı uyarıdan **Yeniden çek** veya **Başka fotoğraf seç** ile devam edin. Ürün adı, marka ve model alanlarına aktarılan bilgileri kontrol edin. **Etiketi tara** aynı ürünün yan etiketinden eksik alanları tamamlar. İlk fotoğraf ve dolu alanlar korunur. IP sınıfı ile ölçüler ayrı gösterilir. Model kodu yoksa ölçüyü model olarak kullanmayı seçebilirsiniz. **Kırp** ile çerçeveyi ya da köşelerini sürükleyerek görseli düzeltin. Görselin tamamının kaydedilmesini istemiyorsanız önizlemeyi inceleyin. Kutunun sınırı veya ürün doğru ayrıştırılamazsa görüntünün büyük bir kısmı seçilebilir.
3. **Cihaz barkodları** alanındaki kamera simgesiyle barkodu okutun. Bilgisayarda okuyucuyu kullanabilir veya kodu elle girip Enter tuşuna basabilirsiniz. En fazla 50 adet eklenebilir. **Otomatik** seçeneği geçerli EAN, UPC ve diğer GTIN kodlarını ortak ürün barkodu olarak sayar. Yeni bir kod için **Ortak ürün barkodu** ya da **Cihaza özel seri numarası** türünü de seçebilirsiniz.
4. Barkodu olmayan ürünler için **Barkod oluştur** düğmesini kullanın. Code 128 etiketini yazdırabilir veya indirebilirsiniz. İsterseniz **Kategori** menüsünden seçim yapın veya **Yeni kategori ekle** seçeneğiyle bir ad girin. Ürün kaydedildiğinde yeni kategori aynı firmanın **Tüm kategoriler** menüsünde görünür. Tekrar aynı ürünü kaydetmek için stok satırını açıp **Barkod ekle** düğmesini kullanın. Aynı modeli yeniden fotoğraflamanız gerekmez. Model detayında fotoğrafa dokunarak büyütebilirsiniz.
5. Giriş ekranındaki **Barkod tara** seçeneği, kayıtlı bir ortak ürün barkodunu okutunca adedi 1 artırır. Yeni barkod için mevcut modeli seçebilir, fotoğraf çekebilir veya bilgileri elle yazabilirsiniz.

**Tedarikçi** alanı isteğe bağlıdır. Ürün eklerken listeden bir firma seçebilir veya **Yeni tedarikçi ekle** ile adını yazabilirsiniz. Ad, o girişteki tüm barkodların hareketlerine kaydedilir. Önceki alımları barkodun hareket geçmişinden görebilirsiniz. Hızlı girişte ve seçim yapılmadan tamamlanan seri taramada tedarikçi boş kalır.

**Seri tara** ile aynı modele ait en fazla 50 cihazı art arda okutabilirsiniz. Her kabul edilen kodda sayaç artar. Desteklenen cihazlarda ses ve titreşim de verilir. Ortak barkodu sabit tutmak tek adet sayar. Farklı bir barkodu doğrudan gösterebilirsiniz. Aynı barkodu yeniden saydırmak için kadrajdan çıkarın ve **Hazır** yazısını görünce tekrar gösterin. Kamera aynı kodu iki ayrı karede doğrular. Odak kaybında yalnızca zaman geçmesi sayacı yeniden etkinleştirmez. Barkodun bulunduğu bölge değişince tekrar okumaya geçilir. **Geri al** son okumayı kaldırır. **Bitir** ürün belli olduğunda listedeki barkodları birlikte kaydeder. Yeni ürünlerde önce marka ve modeli tamamlayın, ardından **Stoğa ekle** ile kaydedin.

**Sorgula** cihazın mevcut durumunu gösterir. **Stok çıkışı** onay ister. Geri gelen cihaz aynı kodla yeniden stoğa alınabilir. Stokta bulunan bir cihazın kategorisi, markası veya modeli cihaz detayından düzeltilebilir.

Örnek ekranında KAM-001 ve KAM-002 kodlarına dokunarak iki cihazın tek satırda sayıldığını görebilirsiniz. Bu ekran gerçek kayıt oluşturmaz.

## Veri ve erişim

- Uygulama Sekizde Sekiz ve Logos stoklarını aynı Logos Tech hesabında ayrı takip eder. İnternet bağlantısı gerekir. Açık sayfa diğer cihazlardan gelen kayıtları yaklaşık sekiz saniyede bir, ayrıca pencere etkinleştiğinde alır.
- Marka ve model eşleşmesinde büyük ve küçük harflerle fazladan boşluklar dikkate alınmaz. Barkodlar metin olarak saklanır. Büyük ve küçük harf farkı ile baştaki sıfırlar korunur.
- Giriş, çıkış ve düzeltme hareketleri kullanıcı bazında saklanır. Her kodun son hareketi stok durumunu belirler. Veritabanındaki benzersiz sürüm anahtarı eşzamanlı mükerrer kayıtları engeller.
- **Excel indir** seçeneği filtrelenmiş stok listesini veya hareketleri .xlsx dosyası olarak verir. Satır numaraları filtreleme ve sayfalama öncesindeki listeden alınır. Stok listesi ve Barkodlar sayfalarında ürün fotoğrafları, ürün adının yanındaki Görsel sütununa gömülür. Fotoğrafsız ürünlerde bu alan boş kalır. Barkodlardaki baştaki sıfırlar korunur.
- Barkodlar ZXing ile, kutu yazıları PaddleOCR PP-OCRv6 small, OpenCV.js ve ONNX Runtime Web ile tarayıcıda okunur. Ana motor yüklenemezse Türkçe ve İngilizce Tesseract.js devreye girer. İlk taramada yaklaşık 55 MB boyutundaki motor ve modeller sitenin kendi adresinden alınır ve tarayıcı bunları önbelleğe alabilir. OCR sonucu baskı tipi, netlik ve ışığa bağlıdır. Sunucuya yalnızca kaydettiğiniz bilgiler ve onaylanan ürün görselinin küçültülmüş JPEG kopyası gider. Görsel Supabase'deki özel depoda tutulur ve modeldeki cihazlar tarafından paylaşılır. Orijinal fotoğraf dosyası yüklenmez. Donanım okuyucusunda klavye modu ve Enter sonlandırması kullanın. F2 barkod alanına geçer.

### Geçici girişsiz erişim

Üretimde `RAF_PUBLIC_WAREHOUSE_ENABLED=true` ayarı giriş ekranını kapatır. Ziyaretçiler `RAF_PUBLIC_WAREHOUSE_OWNER_ID` ile belirlenen hesabın stoklarını okuyup değiştirebilir. Supabase sunucu anahtarı Vercel'de saklanır. E-posta ve parola ekranını geri getirmek için `RAF_PUBLIC_WAREHOUSE_ENABLED` değerini `false` yapıp üretim sürümünü yeniden yayımlayın.

## Yerel geliştirme

Node.js 24 ve npm ile çalışır. Supabase projesine `supabase/migrations/` dizinindeki uygulanmamış SQL dosyalarını tarih sırasıyla uygulayın. `NEXT_PUBLIC_SUPABASE_URL` ve `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` değerlerini yerel geliştirme ve Vercel ortamlarına ekleyin. Giriş için Supabase Auth'ta bir kullanıcı ve kullanıcının `app_metadata.raf_access` yetkisi gerekir.

```sh
npm ci
node --import tsx --test tests/*.test.mjs
npm run build
npm run dev -- --hostname 127.0.0.1
```

Telefon kamerasını denemek için Vercel'in HTTPS adresini açın ve tarayıcıdaki kamera iznini verin.
