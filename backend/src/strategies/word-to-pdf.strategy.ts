import mammoth from 'mammoth';
import puppeteer from 'puppeteer';
import {
    IConverterStrategy,
    ConversionResult,
    ConversionPair,
} from './converter.strategy';

/**
 * WordToPdfStrategy — Converts DOCX/DOC files to PDF.
 *
 * Algorithm:
 *   1. mammoth extracts HTML from DOCX (preserves formatting, images, tables)
 *   2. puppeteer launches headless Chrome
 *   3. HTML is rendered in Chrome and printed to PDF
 *   4. Result: High-quality PDF with proper layout
 *
 * Why mammoth + puppeteer?
 *   - mammoth: Best open-source DOCX parser, semantic HTML output
 *   - puppeteer: Chrome's PDF renderer = pixel-perfect output
 *   - Alternative: LibreOffice CLI (heavier, but supports more formats)
 *
 * @implements {IConverterStrategy}
 */
export class WordToPdfStrategy implements IConverterStrategy {
    readonly name = 'WordToPdfStrategy';

    /**
     * Handles DOCX → PDF and DOC → PDF conversions.
     */
    canHandle(from: string, to: string): boolean {
        const supportedFrom = ['docx', 'doc'];
        return supportedFrom.includes(from.toLowerCase()) && to.toLowerCase() === 'pdf';
    }

    /**
     * Converts a Word document buffer to PDF.
     *
     * @param file - DOCX/DOC file as Buffer
     * @param from - Source format ('docx' or 'doc')
     * @param to - Target format ('pdf')
     * @returns PDF as ConversionResult
     * @throws Error if mammoth parsing or puppeteer rendering fails
     */
    async convert(file: Buffer, from: string, to: string): Promise<ConversionResult> {
        console.log(`[${this.name}] Converting ${from.toUpperCase()} → ${to.toUpperCase()}`);

        // Step 1: Extract HTML from DOCX using mammoth
        const result = await mammoth.convertToHtml({ buffer: file });

        if (result.messages.length > 0) {
            console.log(`[${this.name}] Mammoth warnings:`, result.messages);
        }

        // Step 2: Wrap HTML in a styled document
        const styledHtml = `
      <!DOCTYPE html>
      <html>
      <head>
        <meta charset="UTF-8">
        <style>
          body {
            font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif;
            line-height: 1.6;
            margin: 40px;
            color: #333;
            max-width: 800px;
          }
          h1, h2, h3 { color: #1a1a2e; }
          table { border-collapse: collapse; width: 100%; margin: 16px 0; }
          td, th { border: 1px solid #ddd; padding: 8px 12px; }
          th { background-color: #f2f2f2; }
          img { max-width: 100%; height: auto; }
          code { background: #f4f4f4; padding: 2px 6px; border-radius: 3px; }
          blockquote { border-left: 3px solid #3498db; margin: 16px 0; padding: 8px 16px; background: #f9f9f9; }
        </style>
      </head>
      <body>${result.value}</body>
      </html>
    `;

        // Step 3: Render HTML to PDF with Puppeteer
        const browser = await puppeteer.launch({
            headless: true,
            args: ['--no-sandbox', '--disable-setuid-sandbox'],
        });

        try {
            const page = await browser.newPage();
            await page.setContent(styledHtml, { waitUntil: 'networkidle0' });

            const pdfBuffer = await page.pdf({
                format: 'A4',
                printBackground: true,
                margin: { top: '20mm', right: '15mm', bottom: '20mm', left: '15mm' },
            });

            console.log(`[${this.name}] ✅ Conversion complete (${(pdfBuffer.length / 1024).toFixed(1)} KB)`);

            return {
                buffer: Buffer.from(pdfBuffer),
                mimeType: 'application/pdf',
                extension: '.pdf',
                metadata: {
                    originalFormat: from,
                    htmlLength: result.value.length,
                    warnings: result.messages.length,
                },
            };
        } finally {
            await browser.close();
        }
    }

    getSupportedConversions(): ConversionPair[] {
        return [
            { from: 'docx', to: 'pdf' },
            { from: 'doc', to: 'pdf' },
        ];
    }
}
