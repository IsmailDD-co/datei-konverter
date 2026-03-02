import {
    PDFDocument,
    StandardFonts,
    rgb,
    degrees,
    PageSizes,
} from 'pdf-lib';

/**
 * PdfService — Advanced PDF manipulation using pdf-lib.
 *
 * All operations are pure functions: Buffer in → Buffer out.
 * This ensures memory efficiency — no temp files on disk.
 *
 * pdf-lib advantages:
 *   - Pure JavaScript (no native binaries, no Ghostscript)
 *   - Works in Node.js AND browser (future: client-side processing)
 *   - Preserves fonts, images, annotations, metadata
 *   - Low memory footprint (doesn't render pages, works at PDF object level)
 *
 * @example
 * ```typescript
 * const service = new PdfService();
 * const merged = await service.mergePdfs([buffer1, buffer2]);
 * const watermarked = await service.addWatermark(buffer, 'CONFIDENTIAL');
 * ```
 */
export class PdfService {
    /**
     * Merges multiple PDF files into a single PDF.
     *
     * Algorithm:
     *   1. Create a new empty PDF document
     *   2. For each input PDF: load → copy all pages → append to output
     *   3. Return merged document as Buffer
     *
     * Memory efficiency:
     *   - Each source PDF is loaded and processed one at a time
     *   - Pages are copied by reference (not re-rendered)
     *   - Source documents can be garbage collected after page copy
     *
     * @param files - Array of PDF file Buffers to merge (minimum 2)
     * @returns Promise resolving to the merged PDF as Buffer
     * @throws Error if fewer than 2 files provided or any file is not a valid PDF
     *
     * @example
     * ```typescript
     * const merged = await pdfService.mergePdfs([invoice1, invoice2, invoice3]);
     * // Result: single PDF with all pages from all inputs
     * ```
     */
    async mergePdfs(files: Buffer[]): Promise<Buffer> {
        if (files.length < 2) {
            throw this.createError(
                'Mindestens 2 PDF-Dateien zum Zusammenführen erforderlich.',
                400,
                'MIN_FILES_REQUIRED',
            );
        }

        console.log(`[PdfService] Merging ${files.length} PDFs...`);
        const mergedPdf = await PDFDocument.create();
        let totalPages = 0;

        for (let i = 0; i < files.length; i++) {
            const sourcePdf = await this.loadPdf(files[i], `Datei ${i + 1}`);
            const pageCount = sourcePdf.getPageCount();
            const copiedPages = await mergedPdf.copyPages(sourcePdf, sourcePdf.getPageIndices());

            for (const page of copiedPages) {
                mergedPdf.addPage(page);
            }

            totalPages += pageCount;
            console.log(`[PdfService]   → Datei ${i + 1}: ${pageCount} Seiten kopiert`);
        }

        const result = Buffer.from(await mergedPdf.save());
        console.log(`[PdfService] ✅ Merge abgeschlossen: ${totalPages} Seiten, ${this.formatSize(result.length)}`);
        return result;
    }

    /**
     * Removes a specific page from a PDF document.
     *
     * @param file - Source PDF as Buffer
     * @param pageIndex - Zero-based index of the page to remove (0 = first page)
     * @returns Promise resolving to the PDF without the specified page
     * @throws Error if pageIndex is out of bounds or PDF has only 1 page
     *
     * @example
     * ```typescript
     * // Remove the 3rd page (index 2)
     * const result = await pdfService.removePage(pdfBuffer, 2);
     * ```
     */
    async removePage(file: Buffer, pageIndex: number): Promise<Buffer> {
        const pdfDoc = await this.loadPdf(file);
        const pageCount = pdfDoc.getPageCount();

        // Validation
        if (pageCount <= 1) {
            throw this.createError(
                'PDF hat nur eine Seite. Kann die einzige Seite nicht entfernen.',
                400,
                'SINGLE_PAGE_PDF',
            );
        }

        if (pageIndex < 0 || pageIndex >= pageCount) {
            throw this.createError(
                `Ungültiger Seitenindex: ${pageIndex}. Gültig: 0-${pageCount - 1} (PDF hat ${pageCount} Seiten).`,
                400,
                'INVALID_PAGE_INDEX',
            );
        }

        console.log(`[PdfService] Removing page ${pageIndex + 1}/${pageCount}`);
        pdfDoc.removePage(pageIndex);

        const result = Buffer.from(await pdfDoc.save());
        console.log(`[PdfService] ✅ Seite entfernt. Verbleibend: ${pageCount - 1} Seiten`);
        return result;
    }

    /**
     * Adds a diagonal watermark text to every page of a PDF.
     *
     * The watermark is rendered as semi-transparent text rotated 45°,
     * centered on each page. Uses Helvetica-Bold for consistency.
     *
     * @param file - Source PDF as Buffer
     * @param text - Watermark text (e.g. "CONFIDENTIAL", "ENTWURF", "KOPIE")
     * @returns Promise resolving to the watermarked PDF as Buffer
     * @throws Error if text is empty or PDF is invalid
     *
     * @example
     * ```typescript
     * const result = await pdfService.addWatermark(pdfBuffer, 'VERTRAULICH');
     * ```
     */
    async addWatermark(file: Buffer, text: string): Promise<Buffer> {
        if (!text || text.trim().length === 0) {
            throw this.createError(
                'Wasserzeichen-Text darf nicht leer sein.',
                400,
                'EMPTY_WATERMARK',
            );
        }

        const pdfDoc = await this.loadPdf(file);
        const pages = pdfDoc.getPages();
        const font = await pdfDoc.embedFont(StandardFonts.HelveticaBold);
        const watermarkText = text.trim().toUpperCase();

        console.log(`[PdfService] Adding watermark "${watermarkText}" to ${pages.length} pages`);

        for (const page of pages) {
            const { width, height } = page.getSize();

            // Calculate font size relative to page — fills ~60% of diagonal
            const diagonal = Math.sqrt(width * width + height * height);
            const fontSize = Math.min(diagonal / (watermarkText.length * 0.8), 72);
            const textWidth = font.widthOfTextAtSize(watermarkText, fontSize);

            // Center the watermark on the page, rotated 45°
            const x = (width - textWidth * Math.cos(Math.PI / 4)) / 2;
            const y = (height - textWidth * Math.sin(Math.PI / 4)) / 2;

            page.drawText(watermarkText, {
                x,
                y,
                size: fontSize,
                font,
                color: rgb(0.75, 0.75, 0.75), // Light gray
                opacity: 0.3,
                rotate: degrees(45),
            });
        }

        const result = Buffer.from(await pdfDoc.save());
        console.log(`[PdfService] ✅ Wasserzeichen auf ${pages.length} Seiten angewendet`);
        return result;
    }

    /**
     * Reorders pages of a PDF according to the specified order.
     *
     * Algorithm:
     *   1. Load source PDF
     *   2. Create a new empty PDF
     *   3. Copy pages in the specified order
     *   4. Return reordered document
     *
     * @param file - Source PDF as Buffer
     * @param newOrder - Array of zero-based page indices in desired order.
     *                   Must contain each page index exactly once.
     * @returns Promise resolving to the reordered PDF as Buffer
     * @throws Error if newOrder is invalid (missing pages, duplicates, out of bounds)
     *
     * @example
     * ```typescript
     * // Reverse a 3-page PDF: page 3, page 2, page 1
     * const result = await pdfService.reorderPages(pdfBuffer, [2, 1, 0]);
     *
     * // Move last page to front (4-page PDF)
     * const result = await pdfService.reorderPages(pdfBuffer, [3, 0, 1, 2]);
     * ```
     */
    async reorderPages(file: Buffer, newOrder: number[]): Promise<Buffer> {
        const sourcePdf = await this.loadPdf(file);
        const pageCount = sourcePdf.getPageCount();

        // Validate newOrder
        if (!Array.isArray(newOrder) || newOrder.length === 0) {
            throw this.createError(
                'Seitenreihenfolge muss ein nicht-leeres Array sein.',
                400,
                'INVALID_ORDER',
            );
        }

        if (newOrder.length !== pageCount) {
            throw this.createError(
                `Reihenfolge hat ${newOrder.length} Einträge, aber das PDF hat ${pageCount} Seiten. Alle Seiten müssen enthalten sein.`,
                400,
                'ORDER_LENGTH_MISMATCH',
            );
        }

        // Check for out-of-bounds indices
        for (const idx of newOrder) {
            if (typeof idx !== 'number' || idx < 0 || idx >= pageCount || !Number.isInteger(idx)) {
                throw this.createError(
                    `Ungültiger Seitenindex: ${idx}. Gültig: 0-${pageCount - 1}.`,
                    400,
                    'INVALID_PAGE_INDEX',
                );
            }
        }

        // Check for duplicates
        const uniqueIndices = new Set(newOrder);
        if (uniqueIndices.size !== pageCount) {
            throw this.createError(
                'Jede Seite muss genau einmal in der Reihenfolge vorkommen (keine Duplikate).',
                400,
                'DUPLICATE_PAGES',
            );
        }

        console.log(`[PdfService] Reordering ${pageCount} pages: [${newOrder.join(', ')}]`);

        // Create new PDF with pages in the new order
        const newPdf = await PDFDocument.create();
        const copiedPages = await newPdf.copyPages(sourcePdf, newOrder);

        for (const page of copiedPages) {
            newPdf.addPage(page);
        }

        const result = Buffer.from(await newPdf.save());
        console.log(`[PdfService] ✅ ${pageCount} Seiten neu geordnet`);
        return result;
    }

    /**
     * Loads and validates a PDF from a Buffer.
     * @throws Error with status 400 if the buffer is not a valid PDF
     */
    private async loadPdf(buffer: Buffer, label: string = 'PDF'): Promise<PDFDocument> {
        try {
            return await PDFDocument.load(buffer, { ignoreEncryption: true });
        } catch (error: any) {
            throw this.createError(
                `${label} ist keine gültige PDF-Datei: ${error.message}`,
                400,
                'INVALID_PDF',
            );
        }
    }

    /**
     * Creates a structured error with HTTP status and error code.
     */
    private createError(message: string, status: number, code: string): Error & { status: number; code: string } {
        const error = new Error(message) as Error & { status: number; code: string };
        error.status = status;
        error.code = code;
        return error;
    }

    /**
     * Formats byte size to human-readable string.
     */
    private formatSize(bytes: number): string {
        if (bytes === 0) return '0 B';
        const k = 1024;
        const sizes = ['B', 'KB', 'MB', 'GB'];
        const i = Math.floor(Math.log(bytes) / Math.log(k));
        return `${(bytes / Math.pow(k, i)).toFixed(1)} ${sizes[i]}`;
    }
}
