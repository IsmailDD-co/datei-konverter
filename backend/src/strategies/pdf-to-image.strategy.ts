import puppeteer from 'puppeteer';
import {
    IConverterStrategy,
    ConversionResult,
    ConversionPair,
} from './converter.strategy';

/**
 * PdfToImageStrategy — Converts PDF pages to image formats.
 *
 * Algorithm:
 *   1. Puppeteer opens PDF in headless Chrome
 *   2. Each page is rendered at high DPI (2x for retina quality)
 *   3. Page screenshots are captured as PNG/JPEG/WebP
 *   4. For multi-page PDFs: first page is returned (configurable)
 *
 * Why Puppeteer instead of pdf-poppler?
 *   - No external binary dependencies (poppler-utils)
 *   - Consistent rendering across platforms
 *   - Chrome's PDF renderer is the gold standard
 *   - Already a dependency (shared with WordToPdf)
 *
 * @implements {IConverterStrategy}
 */
export class PdfToImageStrategy implements IConverterStrategy {
    readonly name = 'PdfToImageStrategy';

    private readonly outputFormats = ['png', 'jpg', 'jpeg', 'webp'];

    /**
     * Handles PDF → image format conversions.
     */
    canHandle(from: string, to: string): boolean {
        return from.toLowerCase() === 'pdf' && this.outputFormats.includes(to.toLowerCase());
    }

    /**
     * Converts the first page of a PDF to an image.
     *
     * @param file - PDF file as Buffer
     * @param from - Source format ('pdf')
     * @param to - Target image format ('png', 'jpg', 'webp')
     * @returns First page as image in ConversionResult
     * @throws Error if PDF cannot be loaded or rendered
     */
    async convert(file: Buffer, from: string, to: string): Promise<ConversionResult> {
        console.log(`[${this.name}] Converting PDF → ${to.toUpperCase()}`);

        const targetFormat = to.toLowerCase() === 'jpg' ? 'jpeg' : to.toLowerCase();

        // Create a data URL from the PDF buffer
        const pdfBase64 = file.toString('base64');
        const pdfDataUrl = `data:application/pdf;base64,${pdfBase64}`;

        const browser = await puppeteer.launch({
            headless: true,
            args: ['--no-sandbox', '--disable-setuid-sandbox'],
        });

        try {
            const page = await browser.newPage();

            // Set viewport for high-quality rendering (A4 at 150 DPI)
            await page.setViewport({
                width: 1240, // A4 width at 150 DPI
                height: 1754, // A4 height at 150 DPI
                deviceScaleFactor: 2, // 2x for retina quality
            });

            // Navigate to PDF (Chrome's built-in PDF viewer)
            await page.goto(pdfDataUrl, { waitUntil: 'networkidle0', timeout: 30000 });

            // Wait for PDF to render
            await new Promise((resolve) => setTimeout(resolve, 2000));

            // Capture screenshot
            const screenshotOptions: any = {
                type: targetFormat === 'webp' ? 'webp' : targetFormat === 'jpeg' ? 'jpeg' : 'png',
                fullPage: false,
            };

            if (targetFormat === 'jpeg') {
                screenshotOptions.quality = 90;
            } else if (targetFormat === 'webp') {
                screenshotOptions.quality = 85;
            }

            const imageBuffer = await page.screenshot(screenshotOptions);

            console.log(
                `[${this.name}] ✅ PDF (${(file.length / 1024).toFixed(1)}KB) → ${to.toUpperCase()} (${(Buffer.from(imageBuffer).length / 1024).toFixed(1)}KB)`,
            );

            const mimeTypes: Record<string, string> = {
                png: 'image/png',
                jpeg: 'image/jpeg',
                jpg: 'image/jpeg',
                webp: 'image/webp',
            };

            return {
                buffer: Buffer.from(imageBuffer),
                mimeType: mimeTypes[to.toLowerCase()] || 'image/png',
                extension: `.${to.toLowerCase() === 'jpeg' ? 'jpg' : to.toLowerCase()}`,
                metadata: {
                    originalFormat: 'pdf',
                    originalSize: file.length,
                    pageRendered: 1,
                    renderDPI: 300,
                },
            };
        } finally {
            await browser.close();
        }
    }

    getSupportedConversions(): ConversionPair[] {
        return this.outputFormats.map((to) => ({ from: 'pdf', to }));
    }
}
