import sharp from 'sharp';
import { PDFDocument, PageSizes } from 'pdf-lib';
import {
    IConverterStrategy,
    ConversionResult,
    ConversionPair,
} from './converter.strategy';

/**
 * ImageToPdfStrategy — Resimleri PDF'e dönüştürür.
 *
 * İşlem akışı:
 *   1. Sharp ile resmi PNG formatına normalize et (pdf-lib PNG/JPG kabul eder)
 *   2. Resim boyutlarını oku (width, height)
 *   3. pdf-lib ile yeni PDF oluştur
 *   4. Sayfa boyutunu resme göre ayarla (A4'e sığdır)
 *   5. Resmi sayfaya göm
 *
 * Desteklenen formatlar:
 *   png → pdf, jpg → pdf, jpeg → pdf, webp → pdf,
 *   gif → pdf, bmp → pdf, tiff → pdf, avif → pdf, svg → pdf
 *
 * @implements {IConverterStrategy}
 */
export class ImageToPdfStrategy implements IConverterStrategy {
    readonly name = 'ImageToPdfStrategy';

    /** Sharp tarafından okunabilen tüm resim formatları */
    private readonly supportedImageFormats = [
        'jpg', 'jpeg', 'png', 'webp', 'avif', 'tiff', 'gif', 'bmp', 'svg',
    ];

    /**
     * Sadece resim → pdf dönüşümlerini ele alır.
     */
    canHandle(from: string, to: string): boolean {
        return (
            this.supportedImageFormats.includes(from.toLowerCase()) &&
            to.toLowerCase() === 'pdf'
        );
    }

    /**
     * Resmi PDF'e dönüştürür.
     *
     * Algoritma:
     *   1. Resmi Sharp ile PNG olarak çıkart (pdf-lib uyumluluğu için)
     *   2. Boyutları oku
     *   3. A4 sayfasına orantılı olarak sığdır (aspect ratio korur)
     *   4. Resmi ortala ve PDF'e göm
     */
    async convert(file: Buffer, from: string, to: string): Promise<ConversionResult> {
        console.log(`[${this.name}] Converting ${from.toUpperCase()} → PDF`);

        // ─ 1. Resmi PNG olarak çıkart (pdf-lib PNG ve JPG destekler) ─
        const metadata = await sharp(file).metadata();
        const imgWidth = metadata.width || 800;
        const imgHeight = metadata.height || 600;

        console.log(`[${this.name}] Source: ${imgWidth}x${imgHeight}, format: ${metadata.format}`);

        // PNG olarak dönüştür (lossless, pdf-lib ile uyumlu)
        const pngBuffer = await sharp(file).png().toBuffer();

        // ─ 2. PDF oluştur ─
        const pdfDoc = await PDFDocument.create();

        // ─ 3. Resmi PDF'e göm ─
        const pngImage = await pdfDoc.embedPng(pngBuffer);

        // ─ 4. Sayfa boyutunu hesapla (A4 veya resim boyutu) ─
        // A4 boyutları: 595.28 x 841.89 pt
        const [a4Width, a4Height] = PageSizes.A4;

        // Resmi A4 sayfasına sığdır — oranı koru
        const margin = 40; // 40pt kenarlık
        const availableWidth = a4Width - margin * 2;
        const availableHeight = a4Height - margin * 2;

        const scale = Math.min(
            availableWidth / imgWidth,
            availableHeight / imgHeight,
            1, // Resim A4'ten küçükse büyütme
        );

        const displayWidth = imgWidth * scale;
        const displayHeight = imgHeight * scale;

        // Resmi sayfada ortala
        const x = (a4Width - displayWidth) / 2;
        const y = (a4Height - displayHeight) / 2;

        // ─ 5. Sayfaya ekle ─
        const page = pdfDoc.addPage(PageSizes.A4);
        page.drawImage(pngImage, {
            x,
            y,
            width: displayWidth,
            height: displayHeight,
        });

        // ─ 6. PDF'i kaydet ─
        const pdfBuffer = Buffer.from(await pdfDoc.save());

        console.log(
            `[${this.name}] ✅ ${(file.length / 1024).toFixed(1)}KB → ${(pdfBuffer.length / 1024).toFixed(1)}KB PDF`,
        );

        return {
            buffer: pdfBuffer,
            mimeType: 'application/pdf',
            extension: '.pdf',
            metadata: {
                originalFormat: from,
                originalSize: file.length,
                convertedSize: pdfBuffer.length,
                dimensions: { width: imgWidth, height: imgHeight },
                pageSize: 'A4',
            },
        };
    }

    getSupportedConversions(): ConversionPair[] {
        return this.supportedImageFormats.map((format) => ({
            from: format,
            to: 'pdf',
        }));
    }
}
