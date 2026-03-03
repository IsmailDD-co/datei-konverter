import { Router, Request, Response, NextFunction } from 'express';
import { upload } from '../middleware/upload.middleware';
import { validateMimeType } from '../middleware/security.middleware';
import { ConvertService } from '../services/convert.service';
import path from 'path';
import fs from 'fs';

export const convertRouter = Router();

/** Singleton ConvertService instance */
const convertService = new ConvertService();

/**
 * POST /api/convert
 *
 * Converts an uploaded file from one format to another.
 *
 * Request:
 *   - Body: multipart/form-data
 *   - Field "file": the file to convert
 *   - Field "to": target format (e.g. "pdf", "webp", "png")
 *
 * Response:
 *   - 200: Converted file as download
 *   - 400: Unsupported conversion or missing parameters
 *   - 500: Conversion failed
 *
 * @example
 * curl -X POST http://localhost:3000/api/convert \
 *   -F "file=@document.docx" \
 *   -F "to=pdf"
 */
convertRouter.post(
    '/',
    (req: Request, res: Response, next: NextFunction) => {
        upload.single('file')(req, res, (err: any) => {
            if (err) return next(err);
            next();
        });
    },
    validateMimeType,
    async (req: Request, res: Response, next: NextFunction) => {
        try {
            // Validate file
            if (!req.file) {
                return res.status(400).json({
                    success: false,
                    error: 'Keine Datei hochgeladen',
                    message: 'Bitte laden Sie eine Datei zum Konvertieren hoch.',
                    code: 'NO_FILE',
                });
            }

            // Get target format from body or query
            const targetFormat = (req.body.to || req.query.to || '') as string;
            if (!targetFormat) {
                return res.status(400).json({
                    success: false,
                    error: 'Zielformat fehlt',
                    message: 'Bitte geben Sie das Zielformat an (z.B. "pdf", "webp").',
                    code: 'MISSING_TARGET_FORMAT',
                    hint: 'Senden Sie das Feld "to" im Request Body oder als Query-Parameter.',
                });
            }

            // Determine source format from file extension
            const sourceFormat = path.extname(req.file.originalname).slice(1).toLowerCase();

            if (!sourceFormat) {
                return res.status(400).json({
                    success: false,
                    error: 'Quellformat nicht erkennbar',
                    message: 'Die hochgeladene Datei hat keine erkennbare Dateiendung.',
                    code: 'UNKNOWN_SOURCE_FORMAT',
                });
            }

            // Read the uploaded file
            const filePath = req.file.path;
            const fileBuffer = fs.readFileSync(filePath);

            console.log(
                `[CONVERT] ${req.file.originalname} (${sourceFormat}) → ${targetFormat} (${(fileBuffer.length / 1024).toFixed(1)} KB)`,
            );

            // Perform conversion
            const result = await convertService.convert(fileBuffer, sourceFormat, targetFormat);

            // Clean up uploaded file
            fs.unlinkSync(filePath);

            // Build output filename
            const baseName = path.parse(req.file.originalname).name;
            const outputFilename = `${baseName}${result.extension}`;

            // Send converted file as download
            res.set({
                'Content-Type': result.mimeType,
                'Content-Disposition': `attachment; filename="${outputFilename}"`,
                'Content-Length': result.buffer.length.toString(),
                'X-Conversion-Strategy': result.metadata?.strategy as string || 'unknown',
                'X-Conversion-Duration': result.metadata?.duration as string || 'unknown',
            });

            res.status(200).send(result.buffer);
        } catch (error: any) {
            // Clean up file on error
            if (req.file?.path && fs.existsSync(req.file.path)) {
                fs.unlinkSync(req.file.path);
            }
            next(error);
        }
    },
);

/**
 * GET /api/convert/formats
 *
 * Returns all supported conversion pairs.
 * Useful for frontend to show available conversion options.
 */
convertRouter.get('/formats', (_req: Request, res: Response) => {
    const conversions = convertService.getAllSupportedConversions();

    // Group by source format
    const grouped: Record<string, string[]> = {};
    for (const pair of conversions) {
        if (!grouped[pair.from]) grouped[pair.from] = [];
        if (!grouped[pair.from].includes(pair.to)) {
            grouped[pair.from].push(pair.to);
        }
    }

    res.status(200).json({
        success: true,
        totalConversions: conversions.length,
        formats: grouped,
    });
});
