import multer from 'multer';
import path from 'path';
import { v4 as uuidv4 } from 'uuid';
import { config } from '../config';
import { sanitizeFileName } from './security.middleware';

/**
 * Multer Storage Configuration — Güvenli Dosya Yükleme
 *
 * Güvenlik katmanları:
 *   1. UUID tabanlı dosya adları → çakışma ve path traversal önleme
 *   2. Dosya adı sanitizasyonu → orijinal adda tehlikeli karakter temizleme
 *   3. Dosya boyutu limiti → 20MB (DoS koruması)
 *   4. Dosya tipi filtresi → sadece izin verilen uzantılar
 *   5. Tek seferde max 5 dosya
 */
const storage = multer.diskStorage({
    destination: (_req, _file, cb) => {
        cb(null, config.uploadDir);
    },
    filename: (_req, file, cb) => {
        // Orijinal adı sanitize et (metadata için saklanır)
        file.originalname = sanitizeFileName(file.originalname);

        // Disk'te UUID ile sakla
        const ext = path.extname(file.originalname).toLowerCase();
        const uniqueName = `${uuidv4()}${ext}`;
        cb(null, uniqueName);
    },
});

/**
 * File filter — uzantı bazlı doğrulama.
 * İkinci katman olarak MIME type doğrulaması security middleware'da yapılır.
 */
const fileFilter = (_req: any, file: Express.Multer.File, cb: multer.FileFilterCallback) => {
    const ext = path.extname(file.originalname).toLowerCase();
    const allFormats = [
        ...config.supportedFormats.documents,
        ...config.supportedFormats.images,
        ...config.supportedFormats.audio,
        ...config.supportedFormats.video,
    ];

    if (allFormats.includes(ext)) {
        cb(null, true);
    } else {
        cb(new Error(`Nicht unterstütztes Dateiformat: ${ext}. Unterstützte Formate: ${allFormats.join(', ')}`));
    }
};

/**
 * Güvenli Multer instance
 *
 * Limitler:
 *   - fileSize: 20MB (config'den gelir)
 *   - files: tek istekte max 5 dosya
 *   - fieldSize: 1MB (form field değerleri)
 *   - fields: max 10 form field
 */
export const upload = multer({
    storage,
    fileFilter,
    limits: {
        fileSize: config.maxFileSize,   // 20MB
        files: 5,                        // Max 5 dosya / istek
        fieldSize: 1 * 1024 * 1024,     // 1MB max field boyutu
        fields: 10,                      // Max 10 form field
    },
});
