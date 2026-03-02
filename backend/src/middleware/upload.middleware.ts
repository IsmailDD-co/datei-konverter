import multer from 'multer';
import path from 'path';
import { v4 as uuidv4 } from 'uuid';
import { config } from '../config';

/**
 * Multer Storage Configuration
 * 
 * Strategy: UUID-based filenames to prevent collisions.
 * Original filename is preserved in metadata, not on disk.
 * This prevents path traversal attacks and encoding issues.
 */
const storage = multer.diskStorage({
    destination: (_req, _file, cb) => {
        cb(null, config.uploadDir);
    },
    filename: (_req, file, cb) => {
        const ext = path.extname(file.originalname).toLowerCase();
        const uniqueName = `${uuidv4()}${ext}`;
        cb(null, uniqueName);
    },
});

/**
 * File filter — validates file type against supported formats.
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
 * Configured Multer instance
 * - Max file size: 20MB (configurable via env)
 * - UUID filenames for security
 * - File type validation
 */
export const upload = multer({
    storage,
    fileFilter,
    limits: {
        fileSize: config.maxFileSize, // 20MB
        files: 5, // Max 5 files per request
    },
});
