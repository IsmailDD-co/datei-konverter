import fs from 'fs';
import path from 'path';
import { config } from '../config';

/**
 * Dosya Temizleme Cron Job'ı
 *
 * Güvenlik ve disk yönetimi için yüklenen dosyaları belirli bir süre sonra siler.
 *
 * Neden gerekli:
 *   - Disk alanı dolmasını önler
 *   - Kullanıcı verilerinin gereksiz yere saklanmasını engeller (KVKK/GDPR)
 *   - Bir saldırgan çok sayıda dosya yüklerse diski dolduramaz
 *
 * Varsayılan ayarlar:
 *   - Temizleme aralığı: her 10 dakikada bir kontrol
 *   - Dosya ömrü: 30 dakika (MAX_FILE_AGE_MS)
 */

/** Dosya ömrü — 30 dakika (milisaniye) */
const MAX_FILE_AGE_MS = 30 * 60 * 1000;

/** Temizleme aralığı — 10 dakikada bir çalışır */
const CLEANUP_INTERVAL_MS = 10 * 60 * 1000;

/** Temizleme interval referansı */
let cleanupInterval: NodeJS.Timeout | null = null;

/**
 * Eski dosyaları temizler.
 *
 * Algoritma:
 *   1. Upload dizinindeki tüm dosyaları listele
 *   2. Her dosyanın son değiştirilme zamanını kontrol et
 *   3. MAX_FILE_AGE_MS'den eski dosyaları sil
 *   4. Silinen dosya sayısını logla
 */
export function cleanupOldFiles(): void {
    const uploadDir = config.uploadDir;

    if (!fs.existsSync(uploadDir)) {
        return;
    }

    const now = Date.now();
    let deletedCount = 0;
    let errorCount = 0;

    try {
        const files = fs.readdirSync(uploadDir);

        for (const file of files) {
            // .gitkeep gibi dosyaları atla
            if (file.startsWith('.')) continue;

            const filePath = path.join(uploadDir, file);

            try {
                const stat = fs.statSync(filePath);

                // Dizinleri atla
                if (stat.isDirectory()) continue;

                const fileAge = now - stat.mtimeMs;

                if (fileAge > MAX_FILE_AGE_MS) {
                    fs.unlinkSync(filePath);
                    deletedCount++;
                }
            } catch (err) {
                errorCount++;
                // Dosya başka bir işlem tarafından kullanılıyor olabilir
                console.warn(`[CLEANUP] ⚠️ Dosya silinemedi: ${file}`, (err as Error).message);
            }
        }

        if (deletedCount > 0) {
            console.log(
                `[CLEANUP] 🗑️ ${deletedCount} eski dosya silindi (${MAX_FILE_AGE_MS / 60000} dk'dan eski)`,
            );
        }

        if (errorCount > 0) {
            console.warn(`[CLEANUP] ⚠️ ${errorCount} dosya silinemedi`);
        }
    } catch (err) {
        console.error('[CLEANUP] ❌ Temizleme hatası:', (err as Error).message);
    }
}

/**
 * Cron job'ı başlatır.
 * Server başlatıldığında çağrılır.
 */
export function startCleanupCron(): void {
    // İlk çalıştırma — sunucu başladığında hemen temizle
    cleanupOldFiles();

    // Periyodik temizleme başlat
    cleanupInterval = setInterval(cleanupOldFiles, CLEANUP_INTERVAL_MS);

    console.log(
        `[CLEANUP] ⏰ Cron job başlatıldı: her ${CLEANUP_INTERVAL_MS / 60000} dk'da bir, ` +
        `${MAX_FILE_AGE_MS / 60000} dk'dan eski dosyalar silinecek`,
    );
}

/**
 * Cron job'ı durdurur.
 * Graceful shutdown sırasında çağrılır.
 */
export function stopCleanupCron(): void {
    if (cleanupInterval) {
        clearInterval(cleanupInterval);
        cleanupInterval = null;
        console.log('[CLEANUP] ⏹️ Cron job durduruldu');
    }
}
