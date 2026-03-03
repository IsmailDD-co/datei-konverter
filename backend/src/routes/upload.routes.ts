import { Router, Request, Response, NextFunction } from 'express';
import path from 'path';
import { upload } from '../middleware/upload.middleware';
import { validateMimeType } from '../middleware/security.middleware';
import { config } from '../config';

export const uploadRouter = Router();

/**
 * POST /api/upload
 *
 * Güvenlik katmanları:
 *   1. Rate limiting (server.ts'de)
 *   2. Multer dosya boyutu + uzantı kontrolü
 *   3. MIME type doğrulama
 *   4. Dosya adı sanitizasyonu (upload middleware'da)
 */
uploadRouter.post(
    '/',
    (req: Request, res: Response, next: NextFunction) => {
        upload.single('file')(req, res, (err: any) => {
            if (err) return next(err);
            next();
        });
    },
    validateMimeType, // MIME type doğrulama
    async (req: Request, res: Response) => {
        if (!req.file) {
            return res.status(400).json({
                success: false,
                error: 'Keine Datei hochgeladen',
                message: 'Bitte wählen Sie eine Datei zum Hochladen aus.',
                code: 'NO_FILE',
            });
        }

        const file = req.file;
        const ext = path.extname(file.originalname).toLowerCase();

        // Detect file category
        const category = detectCategory(ext);

        // File metadata response
        const fileInfo = {
            id: path.parse(file.filename).name, // UUID without extension
            originalName: file.originalname,
            storedName: file.filename,
            size: file.size,
            sizeFormatted: formatFileSize(file.size),
            mimeType: file.mimetype,
            extension: ext,
            category,
            uploadedAt: new Date().toISOString(),
            // Future: conversionStatus, targetFormat, downloadUrl
        };

        console.log(`[UPLOAD] ${file.originalname} (${fileInfo.sizeFormatted}) → ${file.filename}`);

        res.status(201).json({
            success: true,
            message: `Datei "${file.originalname}" erfolgreich hochgeladen.`,
            file: fileInfo,
        });
    },
);

/**
 * Detects file category based on extension.
 * Used to determine which ConversionStrategy to apply.
 */
function detectCategory(ext: string): string {
    const { supportedFormats } = config;

    if (supportedFormats.documents.includes(ext)) return 'document';
    if (supportedFormats.images.includes(ext)) return 'image';
    if (supportedFormats.audio.includes(ext)) return 'audio';
    if (supportedFormats.video.includes(ext)) return 'video';
    return 'unknown';
}

/**
 * Formats file size to human-readable string.
 */
function formatFileSize(bytes: number): string {
    if (bytes === 0) return '0 Bytes';
    const k = 1024;
    const sizes = ['Bytes', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return `${parseFloat((bytes / Math.pow(k, i)).toFixed(2))} ${sizes[i]}`;
}
