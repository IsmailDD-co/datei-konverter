# 🛡️ DateiKonverter — Güvenlik Dokümantasyonu

Bu doküman, DateiKonverter uygulamasının güvenlik mimarisini, potansiyel saldırı vektörlerini ve alınan önlemleri açıklar.

---

## 📋 İçindekiler

1. [Saldırı Vektörleri](#-saldırı-vektörleri)
2. [Dosya Yükleme Riskleri](#-dosya-yükleme-riskleri)
3. [Azaltma Stratejisi](#-azaltma-stratejisi-mitigation)
4. [Uygulanan Güvenlik Katmanları](#-uygulanan-güvenlik-katmanları)
5. [Yapılandırma Referansı](#-yapılandırma-referansı)

---

## ⚔️ Saldırı Vektörleri

### 1. Path Traversal (Dizin Geçişi)
| Öğe | Detay |
|---|---|
| **Risk** | Saldırgan `../../etc/passwd` gibi dosya adları ile sunucudaki hassas dosyalara erişebilir |
| **Etki** | Kritik — sunucu dosyaları okunabilir veya üzerine yazılabilir |
| **Önlem** | UUID tabanlı dosya adları, `path.basename()` ile sanitizasyon, `../` karakter dizisi filtreleme |

### 2. MIME Type Spoofing
| Öğe | Detay |
|---|---|
| **Risk** | Saldırgan `.exe` dosyasını `.jpg` uzantısı ile yükleyebilir |
| **Etki** | Yüksek — zararlı kod sunucuda çalıştırılabilir |
| **Önlem** | Uzantı + MIME type çapraz doğrulaması, tehlikeli uzantı listesi kontrolü |

### 3. Double Extension Attack
| Öğe | Detay |
|---|---|
| **Risk** | `shell.php.jpg` gibi çift uzantılı dosyalar yüklenir |
| **Etki** | Yüksek — bazı sunucular ilk uzantıyı çalıştırabilir |
| **Önlem** | Çift uzantı algılama ve engelleme (`security.middleware.ts`) |

### 4. Denial of Service (DoS)
| Öğe | Detay |
|---|---|
| **Risk** | Çok sayıda büyük dosya yükleyerek: disk doldurma, bellek tüketme, CPU yükü |
| **Etki** | Yüksek — sunucu erişilemez hale gelir |
| **Önlem** | 20MB dosya limiti, rate limiting (20 upload/15dk), 30 dk sonra otomatik dosya silme |

### 5. Cross-Site Scripting (XSS)
| Öğe | Detay |
|---|---|
| **Risk** | SVG dosyalarına gömülü JavaScript, dosya adlarında script injection |
| **Etki** | Orta — kullanıcı tarayıcısında zararlı kod çalışabilir |
| **Önlem** | Helmet CSP header'ları, dosya adı sanitizasyonu, `Content-Type: nosniff` |

### 6. Null Byte Injection
| Öğe | Detay |
|---|---|
| **Risk** | `file.jpg%00.php` — null byte sonrası uzantı gizlenir |
| **Etki** | Yüksek — dosya türü kontrolü atlatılabilir |
| **Önlem** | Null byte'lar (`\0`, `%00`) dosya adı sanitizasyonunda kaldırılır |

### 7. Brute Force / Abusive Usage
| Öğe | Detay |
|---|---|
| **Risk** | API endpoint'lerine aşırı istek gönderme |
| **Etki** | Orta — sunucu kaynakları tükenir |
| **Önlem** | IP bazlı rate limiting (100 genel, 20 upload, 30 convert / 15 dk) |

---

## 📁 Dosya Yükleme Riskleri

Dosya yükleme, web uygulamalarındaki **en tehlikeli saldırı yüzeylerinden** biridir çünkü:

### Neden tehlikeli?

```
Kullanıcı Dosyası → Sunucu Dosya Sistemi → İşleme (PDF, Resim) → Çıktı
       ↑                    ↑                    ↑                ↑
   Sahte dosya         Path traversal       Buffer overflow    XSS/Injection
```

1. **Doğrudan dosya sistemi erişimi**: Yüklenen dosya sunucuya yazılır
2. **İşleme kütüphaneleri**: Sharp, pdf-lib gibi kütüphaneler zararlı dosyalarla çökebilir
3. **Çıktı güveni**: Dönüştürülen dosya başka kullanıcılara iletilir
4. **Disk alanı**: Kontrolsüz yükleme diski doldurabilir

### Riskli Dosya Türleri

| Tür | Risk | Açıklama |
|-----|------|----------|
| `.exe`, `.bat`, `.cmd` | 🔴 Kritik | Doğrudan çalıştırılabilir kodlar |
| `.php`, `.py`, `.js` | 🔴 Kritik | Sunucu tarafı script'ler |
| `.svg` | 🟠 Yüksek | İçerisine JavaScript gömülebilir |
| `.html`, `.htm` | 🟠 Yüksek | XSS ve phishing |
| `.pdf` | 🟡 Orta | JavaScript içerebilir, buffer overflow riski |
| `.jpg`, `.png` | 🟢 Düşük | Metadata'da gizli veri olabilir |

---

## 🔒 Azaltma Stratejisi (Mitigation)

### Katmanlı Güvenlik Modeli (Defense in Depth)

```
İstek → [Rate Limit] → [Multer] → [MIME Check] → [İşleme] → [Temizleme]
           ↓               ↓           ↓              ↓           ↓
       IP bazlı         Boyut +      Uzantı-MIME     pdf-lib     Cron job
       throttle        uzantı        uyum kontrol   /Sharp      30 dk'da sil
```

Her katman bağımsız çalışır — bir katman başarısız olsa bile diğerleri korumaya devam eder.

### Strateji Detayları

#### Katman 1: Ağ Düzeyi
- **Rate Limiting**: IP bazlı istek kısıtlama
- **CORS**: Sadece izin verilen origin'lerden istek kabul etme
- **Helmet**: HTTP güvenlik header'ları (CSP, HSTS, X-Frame-Options vb.)

#### Katman 2: Dosya Yükleme
- **Boyut limiti**: 20MB (DoS koruması)
- **Uzantı filtresi**: Sadece izin verilen uzantılar
- **MIME doğrulama**: Uzantı-MIME uyumu kontrolü
- **Çift uzantı engelleme**: `file.php.jpg` tespiti
- **UUID dosya adları**: Path traversal önleme

#### Katman 3: Dosya Adı Güvenliği
- **Path traversal temizleme**: `../` kaldırma
- **Null byte temizleme**: `%00` kaldırma
- **Özel karakter temizleme**: `<>"|:*?` kaldırma
- **Uzunluk sınırı**: Max 255 karakter

#### Katman 4: Yaşam Döngüsü
- **Geçici depolama**: Dosyalar `uploads/` dizininde geçici saklanır
- **Otomatik temizleme**: 30 dakikadan eski dosyalar silinir (cron job)
- **Dönüşüm sonrası silme**: Başarılı dönüşümde kaynak dosya hemen silinir

---

## 🏗️ Uygulanan Güvenlik Katmanları

### Dosya Yapısı

```
backend/src/
├── middleware/
│   ├── security.middleware.ts   ← MIME doğrulama + dosya adı sanitizasyonu
│   ├── upload.middleware.ts     ← Multer (boyut + uzantı filtre)
│   ├── rate-limit.middleware.ts ← Rate limiting (genel, upload, convert)
│   └── error.middleware.ts      ← Hata yakalama + güvenli hata mesajları
├── cron/
│   └── cleanup.cron.ts          ← Otomatik dosya temizleme (30 dk)
└── server.ts                    ← Helmet + global middleware yapılandırması
```

### Middleware Zinciri

```
Request
  │
  ├─ Helmet (HTTP güvenlik header'ları)
  ├─ CORS (origin kontrolü)
  ├─ Rate Limiter (IP bazlı throttle)
  ├─ Body Parser (JSON/URL limitleri)
  │
  ├─ Route-specific:
  │   ├─ Multer (dosya boyutu + uzantı filtre)
  │   ├─ MIME Validator (uzantı-MIME uyumu)
  │   └─ Business Logic
  │
  └─ Error Handler (güvenli hata döndürme)
```

---

## ⚙️ Yapılandırma Referansı

| Ayar | Değer | Dosya |
|------|-------|-------|
| Max dosya boyutu | 20MB | `config/index.ts` |
| Rate limit (genel) | 100 istek / 15 dk | `rate-limit.middleware.ts` |
| Rate limit (upload) | 20 istek / 15 dk | `rate-limit.middleware.ts` |
| Rate limit (convert) | 30 istek / 15 dk | `rate-limit.middleware.ts` |
| Dosya ömrü | 30 dakika | `cleanup.cron.ts` |
| Temizleme aralığı | 10 dakika | `cleanup.cron.ts` |
| Max dosya sayısı/istek | 5 | `upload.middleware.ts` |
| Max field boyutu | 1MB | `upload.middleware.ts` |
| HSTS max-age | 1 yıl | `server.ts` |

### Tehlikeli Uzantı Listesi (Her zaman reddedilir)

```
.exe .bat .cmd .com .msi .scr .pif
.js  .vbs .wsf .wsh .ps1 .psm1
.php .py  .rb  .pl  .sh  .bash
.dll .sys .jar .class .war
.htm .html .asp .aspx .jsp
```

---

## 🚀 Gelecek İyileştirmeler

- [ ] Magic byte (dosya imzası) doğrulaması — dosyanın gerçek içeriğini kontrol etme
- [ ] Virus tarama entegrasyonu (ClamAV)
- [ ] JWT tabanlı kimlik doğrulama
- [ ] İstek loglama ve anomali tespiti
- [ ] Rate limiting için Redis backend (çoklu sunucu desteği)
- [ ] Dosya şifreleme (at-rest encryption)
