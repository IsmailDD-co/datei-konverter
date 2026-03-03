import rateLimit from 'express-rate-limit';

/**
 * Rate Limiting Middleware'ları
 *
 * DDoS ve brute-force saldırılarına karşı koruma sağlar.
 * Her endpoint grubu için farklı limitler tanımlanmıştır:
 *   - Genel API: 100 istek / 15 dk
 *   - Upload: 20 istek / 15 dk (dosya yükleme pahalı işlem)
 *   - Convert: 30 istek / 15 dk (CPU-yoğun işlem)
 *
 * Limit aşıldığında 429 Too Many Requests döndürülür.
 */

/** Genel API rate limiter — tüm route'lar için */
export const generalLimiter = rateLimit({
    windowMs: 15 * 60 * 1000, // 15 dakika
    max: 100,                  // Pencere başına max istek
    standardHeaders: true,     // RateLimit-* header'ları ekle
    legacyHeaders: false,      // X-RateLimit-* header'ları kaldır
    message: {
        success: false,
        error: 'Çok fazla istek',
        message: 'Çok fazla istek gönderildi. Lütfen 15 dakika sonra tekrar deneyin.',
        code: 'RATE_LIMIT_EXCEEDED',
    },
});

/** Upload rate limiter — dosya yükleme için daha sıkı limit */
export const uploadLimiter = rateLimit({
    windowMs: 15 * 60 * 1000, // 15 dakika
    max: 20,                   // Max 20 upload / 15 dk
    standardHeaders: true,
    legacyHeaders: false,
    message: {
        success: false,
        error: 'Upload limiti aşıldı',
        message: 'Çok fazla dosya yüklendi. Lütfen 15 dakika sonra tekrar deneyin.',
        code: 'UPLOAD_RATE_LIMIT',
    },
});

/** Convert rate limiter — dönüştürme işlemi için limit */
export const convertLimiter = rateLimit({
    windowMs: 15 * 60 * 1000, // 15 dakika
    max: 30,                   // Max 30 conversion / 15 dk
    standardHeaders: true,
    legacyHeaders: false,
    message: {
        success: false,
        error: 'Dönüştürme limiti aşıldı',
        message: 'Çok fazla dönüştürme isteği. Lütfen 15 dakika sonra tekrar deneyin.',
        code: 'CONVERT_RATE_LIMIT',
    },
});
