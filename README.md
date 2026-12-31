# AT Hesaplayıcı (IEC 61869-2)

Sıfır bağımlılıklı, çevrimdışı çalışabilen (PWA), `file://` ve GitHub Pages uyumlu **Akım Trafosu (AT) Mühendislik Hesaplayıcısı**.

**Canlı Demo:** https://ademtgzl46.github.io/AT_Hesaplayici/

## Özellikler

- **Üç Çekirdek Modu**
  - **Koruma (5P / 10P):** Efektif doğruluk sınır katsayısı (`ALF'`), doyma akımı (`Idoyma`), doğruluk sınırı EMK (`Eal`), tahmini diz noktası (`Vk`) ve bileşik hata ayrımı (%5 vs %10).
  - **Sınıf PX / PR / TPY:** Doğrudan diz noktası gerilimi (`Ek`), mıknatıslanma akımı (`Iex`) ve diferansiyel (87) / mesafe (21) doğrulaması.
  - **Ölçü Çekirdeği (FS5 / FS10):** Efektif güvenlik katsayısı (`FS'`), sayaç kısa devre koruması ve IEC 61869-2 yük bandı kontrolü (`%25–%100 Sn`).
- **İleri IEC 61869-2 Hesapları**
  - **Vektörel Empedans Modu (`cosφ = 0.8`):** `Sn ≥ 5 VA` için nominal yükü endüktif, kablo/kontak ve `Rct` değerlerini omik toplayarak `R + jX` hesabı.
  - **`Rct` Sıcaklık Düzeltmesi:** 20°C fabrika rutin test direncini 75°C çalışma sıcaklığına dönüştürme (`(234.5 + 75) / (234.5 + 20) ≈ 1.2161`).
  - **Geçici Hal Analizi:** Şebeke frekansı (`50/60 Hz`), zaman sabiti (`Tp`), `Ktd(tal)`, `Ktd(∞)` ve kalıcı mıknatıslanma (`Krem`).
  - **Termal & Dinamik Kısa Devre Kontrolü:** `Ith·√(tth/tk)` ve IEC 60909 darbe akımı `Ip = κ·√2·Ik ≤ 2.5·Ith`.
- **İnteraktif Görselleştirme ve Saha Araçları**
  - **Kablo Mesafesi & `Lmax` Eğrisi:** Analitik maksimum güvenli kablo mesafesi işaretçisi, standart kesitler (`1.5–16 mm²`) için `Lmax` tablosu, fare ve mobil dokunma desteği.
  - **Fiziksel Akı-Entegralli Dalga Şekli:** Backward-Euler çekirdek doyma simülasyonu (`DC + AC` / `AC`), doyma süresi (`t_sat`, ms) ve `% RMS` sapması.
  - **Çoklu Yük Oluşturucu (Burden Builder):** Popüler koruma röleleri ve ölçü aletleri kütüphanesi (Siemens, ABB, Schneider, GE/SEL, elektromekanik röle, sayaç, ampermetre).
  - **Tek Tıkla Çözüm Önerileri ("Nasıl Düzeltilir?"):** Doyma veya yük hatasında kesit artırımı, 5P20/5P30 geçişi, `Sn` artırımı veya `1 A` sekonder önerileri.
  - **A vs B Senaryo Karşılaştırması:** İki yapılandırmayı yan yana kıyaslama ve avantajlı değerleri vurgulama.
  - **Proje & Fider Yönetimi:** `localStorage` kalıcılığı, **CSV (Excel uyumlu UTF-8 BOM + `;`)** ve **JSON** yedekleme/içe aktarma.
  - **PDF / Yazdırılabilir Mühendislik Raporu:** A4 çıktısı için yüksek kontrastlı `@media print` düzeni ve imza bloğu.
  - **Bağlantı ile Paylaşım & Çevrimdışı PWA:** URL sorgu parametresi paylaşımı ve Service Worker (`sw.js`) ile çevrimdışı kullanım.

## Temel Formüller (IEC 61869-2)

| Parametre | Formül |
| --- | --- |
| Kablo Direnci | $R_{\text{kablo}} = \frac{k \cdot \rho \cdot L}{A}$ |
| Sıcaklık Düzeltmeli $R_{ct}$ | $R_{ct,75} = R_{ct,20} \cdot \frac{234.5 + 75}{234.5 + 20}$ |
| Nominal Toplam Empedans (Vektörel) | $Z_{\text{top,nom}} = \sqrt{(R_{ct} + Z_{bn}\cos\varphi_n)^2 + (Z_{bn}\sin\varphi_n)^2}$ |
| Efektif ALF / FS | $ALF' = ALF \cdot \frac{Z_{\text{top,nom}}}{Z_{\text{top,gerçek}}}$ |
| Doğruluk Sınırı EMK | $E_{al} = ALF \cdot I_{sn} \cdot Z_{\text{top,nom}}$, $V_k \approx 0.85 \cdot E_{al}$ |
| Geçici Hal Faktörü | $K_{td}(t_{al}) = 1 + \frac{X}{R}\left(1 - e^{-t_{al}/T_p}\right)$, $T_p = \frac{X/R}{2\pi f}$ |
| Kalıcı Akı Çarpanı | $E_{\text{req,tr}} = E_{\text{req,ss}} \cdot \frac{K_{td}(t_{al})}{1 - K_{\text{rem}}}$ |
| Termal / Dinamik Kontrol | $I_k \le I_{th}\sqrt{t_{th}/t_k}$, $I_p = \kappa\sqrt{2}I_k \le 2.5 I_{th}$ |

## Dosya Yapısı

```text
AT_Hesaplayici/
├── index.html          # Ana HTML5 iskeleti ve baskı raporu düzeni
├── styles.css          # Koyu/Açık tema stilleri ve @media print
├── icon.svg            # Vektörel uygulama / PWA ikonu
├── manifest.json       # PWA manifesti
├── sw.js               # Çevrimdışı Service Worker
├── package.json        # Test betiği (harici bağımlılık yok)
├── src/
│   ├── calc.js         # Saf IEC 61869-2 hesaplama motoru (UMD)
│   ├── charts.js       # İnteraktif SVG grafik & yük çubuğu modülü (UMD)
│   └── app.js          # Durum, arayüz, A/B, proje ve PWA yönetimi
└── tests/
    └── calc.test.js    # Node 22 yerleşik node:test birim testleri
```

## Kullanım ve Testler

Herhangi bir derleme (build) adımı gerekmez:

- **Doğrudan açma:** `index.html` dosyasını tarayıcıda açabilirsiniz (`file://` uyumlu klasik script yapısı kullanılır).
- **PWA / Service Worker ile çalıştırma:** `http://` veya `https://` üzerinden yayınlayın (ör. `python3 -m http.server 8080` veya **GitHub Pages**).
- **Birim testleri:**

```bash
npm test
```

## GitHub Pages ile Yayınlama

Depo ayarlarında **Settings → Pages → Branch: `main` / `/ (root)`** seçildiğinde uygulama doğrudan canlı olarak yayınlanır.

> **Not:** Bu araç ön tasarım ve mühendislik doğrulama amaçlıdır. Nihai uygulama ve koruma koordinasyonu onayında üretici fabrika test raporları (rutin/tip test) esas alınmalıdır.