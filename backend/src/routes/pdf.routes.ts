import { Router, Request, Response, NextFunction } from 'express';
import { upload } from '../middleware/upload.middleware';
import { PdfService } from '../services/pdf.service';
import fs from 'fs';

export const pdfRouter = Router();

/** Singleton PdfService instance */
const pdfService = new PdfService();

// ─────────────────────────────────────────────────────────────
// Helper: Read uploaded file as Buffer and clean up
// ─────────────────────────────────────────────────────────────

/**
 * Reads an uploaded file into a Buffer and deletes the temp file.
 * Ensures no temp files are left on disk after processing.
 */
function readAndCleanup(file: Express.Multer.File): Buffer {
    const buffer = fs.readFileSync(file.path);
    fs.unlinkSync(file.path);
    return buffer;
}

/**
 * Sends a PDF buffer as a downloadable response.
 */
function sendPdf(res: Response, buffer: Buffer, filename: string): void {
    res.set({
        'Content-Type': 'application/pdf',
        'Content-Disposition': `attachment; filename="${filename}"`,
        'Content-Length': buffer.length.toString(),
    });
    res.status(200).send(buffer);
}

// ─────────────────────────────────────────────────────────────
// POST /api/pdf/merge
// ─────────────────────────────────────────────────────────────

/**
 * POST /api/pdf/merge
 *
 * Merges multiple PDF files into one.
 *
 * Request: multipart/form-data
 *   - Field "files": 2-10 PDF files
 *
 * Response: 200 — merged PDF as download
 *
 * @example
 * curl -X POST http://localhost:3000/api/pdf/merge \
 *   -F "files=@invoice1.pdf" \
 *   -F "files=@invoice2.pdf" \
 *   -F "files=@invoice3.pdf"
 */
pdfRouter.post(
    '/merge',
    (req: Request, res: Response, next: NextFunction) => {
        upload.array('files', 10)(req, res, (err: any) => {
            if (err) return next(err);
            next();
        });
    },
    async (req: Request, res: Response, next: NextFunction) => {
        const files = req.files as Express.Multer.File[] | undefined;

        try {
            if (!files || files.length < 2) {
                // Clean up any uploaded files
                files?.forEach((f) => fs.existsSync(f.path) && fs.unlinkSync(f.path));
                return res.status(400).json({
                    success: false,
                    error: 'Mindestens 2 PDF-Dateien erforderlich',
                    message: 'Laden Sie mindestens 2 PDF-Dateien im Feld "files" hoch.',
                    code: 'MIN_FILES_REQUIRED',
                });
            }

            console.log(`[PDF/merge] Merging ${files.length} files`);

            const buffers = files.map((f) => readAndCleanup(f));
            const merged = await pdfService.mergePdfs(buffers);

            sendPdf(res, merged, 'merged.pdf');
        } catch (error: any) {
            files?.forEach((f) => fs.existsSync(f.path) && fs.unlinkSync(f.path));
            next(error);
        }
    },
);

// ─────────────────────────────────────────────────────────────
// POST /api/pdf/remove-page
// ─────────────────────────────────────────────────────────────

/**
 * POST /api/pdf/remove-page
 *
 * Removes a specific page from a PDF.
 *
 * Request: multipart/form-data
 *   - Field "file": PDF file
 *   - Field "pageIndex": zero-based page index to remove (0 = first page)
 *
 * Response: 200 — PDF without the removed page
 *
 * @example
 * curl -X POST http://localhost:3000/api/pdf/remove-page \
 *   -F "file=@document.pdf" \
 *   -F "pageIndex=2"
 */
pdfRouter.post(
    '/remove-page',
    (req: Request, res: Response, next: NextFunction) => {
        upload.single('file')(req, res, (err: any) => {
            if (err) return next(err);
            next();
        });
    },
    async (req: Request, res: Response, next: NextFunction) => {
        try {
            if (!req.file) {
                return res.status(400).json({
                    success: false,
                    error: 'Keine Datei hochgeladen',
                    code: 'NO_FILE',
                });
            }

            const pageIndex = parseInt(req.body.pageIndex, 10);
            if (isNaN(pageIndex)) {
                fs.unlinkSync(req.file.path);
                return res.status(400).json({
                    success: false,
                    error: 'pageIndex ist erforderlich und muss eine Zahl sein',
                    message: 'Geben Sie den Index der zu entfernenden Seite an (0 = erste Seite).',
                    code: 'INVALID_PAGE_INDEX',
                });
            }

            console.log(`[PDF/remove-page] Removing page ${pageIndex}`);

            const buffer = readAndCleanup(req.file);
            const result = await pdfService.removePage(buffer, pageIndex);

            sendPdf(res, result, `${req.file.originalname.replace('.pdf', '')}_page-removed.pdf`);
        } catch (error: any) {
            if (req.file?.path && fs.existsSync(req.file.path)) fs.unlinkSync(req.file.path);
            next(error);
        }
    },
);

// ─────────────────────────────────────────────────────────────
// POST /api/pdf/watermark
// ─────────────────────────────────────────────────────────────

/**
 * POST /api/pdf/watermark
 *
 * Adds a diagonal watermark text to every page of a PDF.
 *
 * Request: multipart/form-data
 *   - Field "file": PDF file
 *   - Field "text": Watermark text (e.g. "CONFIDENTIAL", "ENTWURF")
 *
 * Response: 200 — watermarked PDF as download
 *
 * @example
 * curl -X POST http://localhost:3000/api/pdf/watermark \
 *   -F "file=@report.pdf" \
 *   -F "text=VERTRAULICH"
 */
pdfRouter.post(
    '/watermark',
    (req: Request, res: Response, next: NextFunction) => {
        upload.single('file')(req, res, (err: any) => {
            if (err) return next(err);
            next();
        });
    },
    async (req: Request, res: Response, next: NextFunction) => {
        try {
            if (!req.file) {
                return res.status(400).json({
                    success: false,
                    error: 'Keine Datei hochgeladen',
                    code: 'NO_FILE',
                });
            }

            const text = (req.body.text || '') as string;
            if (!text.trim()) {
                fs.unlinkSync(req.file.path);
                return res.status(400).json({
                    success: false,
                    error: 'Wasserzeichen-Text fehlt',
                    message: 'Geben Sie den Text für das Wasserzeichen im Feld "text" an.',
                    code: 'MISSING_WATERMARK_TEXT',
                });
            }

            console.log(`[PDF/watermark] Adding "${text}" watermark`);

            const buffer = readAndCleanup(req.file);
            const result = await pdfService.addWatermark(buffer, text);

            sendPdf(res, result, `${req.file.originalname.replace('.pdf', '')}_watermarked.pdf`);
        } catch (error: any) {
            if (req.file?.path && fs.existsSync(req.file.path)) fs.unlinkSync(req.file.path);
            next(error);
        }
    },
);

// ─────────────────────────────────────────────────────────────
// POST /api/pdf/reorder
// ─────────────────────────────────────────────────────────────

/**
 * POST /api/pdf/reorder
 *
 * Reorders pages of a PDF according to the specified order.
 *
 * Request: multipart/form-data
 *   - Field "file": PDF file
 *   - Field "order": JSON array of zero-based page indices (e.g. "[2,0,1]")
 *
 * Response: 200 — reordered PDF as download
 *
 * @example
 * # Reverse a 3-page PDF
 * curl -X POST http://localhost:3000/api/pdf/reorder \
 *   -F "file=@document.pdf" \
 *   -F "order=[2,1,0]"
 */
pdfRouter.post(
    '/reorder',
    (req: Request, res: Response, next: NextFunction) => {
        upload.single('file')(req, res, (err: any) => {
            if (err) return next(err);
            next();
        });
    },
    async (req: Request, res: Response, next: NextFunction) => {
        try {
            if (!req.file) {
                return res.status(400).json({
                    success: false,
                    error: 'Keine Datei hochgeladen',
                    code: 'NO_FILE',
                });
            }

            // Parse order — accepts JSON string or array
            let order: number[];
            try {
                const rawOrder = req.body.order;
                order = typeof rawOrder === 'string' ? JSON.parse(rawOrder) : rawOrder;
            } catch {
                fs.unlinkSync(req.file.path);
                return res.status(400).json({
                    success: false,
                    error: 'Ungültige Seitenreihenfolge',
                    message: 'Das Feld "order" muss ein JSON-Array von Seitenindizes sein, z.B. [2,0,1].',
                    code: 'INVALID_ORDER_FORMAT',
                });
            }

            if (!Array.isArray(order)) {
                fs.unlinkSync(req.file.path);
                return res.status(400).json({
                    success: false,
                    error: 'order muss ein Array sein',
                    code: 'INVALID_ORDER_TYPE',
                });
            }

            console.log(`[PDF/reorder] New order: [${order.join(', ')}]`);

            const buffer = readAndCleanup(req.file);
            const result = await pdfService.reorderPages(buffer, order);

            sendPdf(res, result, `${req.file.originalname.replace('.pdf', '')}_reordered.pdf`);
        } catch (error: any) {
            if (req.file?.path && fs.existsSync(req.file.path)) fs.unlinkSync(req.file.path);
            next(error);
        }
    },
);
