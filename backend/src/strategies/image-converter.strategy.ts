import sharp from 'sharp';
import {
    IConverterStrategy,
    ConversionResult,
    ConversionPair,
} from './converter.strategy';

/**
 * ImageConverterStrategy — Converts between image formats.
 *
 * Powered by Sharp (libvips):
 *   - Fastest image processing library for Node.js
 *   - 4-5x faster than ImageMagick/GraphicsMagick
 *   - Low memory usage (streams, not full image in memory)
 *   - Supports: JPEG, PNG, WebP, AVIF, TIFF, GIF, SVG
 *
 * Use cases:
 *   - PNG → WebP (85% smaller files for web)
 *   - TIFF → JPEG (compatibility)
 *   - Any → PNG (lossless preservation)
 *
 * @implements {IConverterStrategy}
 */
export class ImageConverterStrategy implements IConverterStrategy {
    readonly name = 'ImageConverterStrategy';

    /** All formats Sharp can read/write */
    private readonly supportedFormats = ['jpg', 'jpeg', 'png', 'webp', 'avif', 'tiff', 'gif'];

    /**
     * Handles any image → image conversion between supported formats.
     */
    canHandle(from: string, to: string): boolean {
        const f = from.toLowerCase();
        const t = to.toLowerCase();
        // Normalize jpg/jpeg
        const normalizedFrom = f === 'jpg' ? 'jpeg' : f;
        const normalizedTo = t === 'jpg' ? 'jpeg' : t;
        return (
            this.supportedFormats.includes(f) &&
            this.supportedFormats.includes(t) &&
            normalizedFrom !== normalizedTo
        );
    }

    /**
     * Converts an image from one format to another using Sharp.
     *
     * @param file - Source image as Buffer
     * @param from - Source format (e.g. 'png')
     * @param to - Target format (e.g. 'webp')
     * @returns Converted image as ConversionResult
     * @throws Error if Sharp cannot process the image
     */
    async convert(file: Buffer, from: string, to: string): Promise<ConversionResult> {
        console.log(`[${this.name}] Converting ${from.toUpperCase()} → ${to.toUpperCase()}`);

        const targetFormat = to.toLowerCase() === 'jpg' ? 'jpeg' : to.toLowerCase();

        // Get source image metadata
        const metadata = await sharp(file).metadata();
        console.log(`[${this.name}] Source: ${metadata.width}x${metadata.height}, ${metadata.format}`);

        // Configure output quality based on format
        let pipeline = sharp(file);

        switch (targetFormat) {
            case 'jpeg':
                pipeline = pipeline.jpeg({ quality: 85, mozjpeg: true });
                break;
            case 'png':
                pipeline = pipeline.png({ compressionLevel: 9, palette: true });
                break;
            case 'webp':
                pipeline = pipeline.webp({ quality: 80, effort: 6 });
                break;
            case 'avif':
                pipeline = pipeline.avif({ quality: 65, effort: 6 });
                break;
            case 'tiff':
                pipeline = pipeline.tiff({ compression: 'lzw' });
                break;
            case 'gif':
                pipeline = pipeline.gif();
                break;
            default:
                pipeline = pipeline.toFormat(targetFormat as keyof sharp.FormatEnum);
        }

        const outputBuffer = await pipeline.toBuffer();

        const compressionRatio = ((1 - outputBuffer.length / file.length) * 100).toFixed(1);
        console.log(
            `[${this.name}] ✅ ${(file.length / 1024).toFixed(1)}KB → ${(outputBuffer.length / 1024).toFixed(1)}KB (${compressionRatio}% ${Number(compressionRatio) > 0 ? 'smaller' : 'larger'})`,
        );

        // MIME type mapping
        const mimeTypes: Record<string, string> = {
            jpeg: 'image/jpeg',
            jpg: 'image/jpeg',
            png: 'image/png',
            webp: 'image/webp',
            avif: 'image/avif',
            tiff: 'image/tiff',
            gif: 'image/gif',
        };

        return {
            buffer: outputBuffer,
            mimeType: mimeTypes[targetFormat] || `image/${targetFormat}`,
            extension: `.${to.toLowerCase() === 'jpeg' ? 'jpg' : to.toLowerCase()}`,
            metadata: {
                originalFormat: from,
                originalSize: file.length,
                convertedSize: outputBuffer.length,
                dimensions: { width: metadata.width, height: metadata.height },
                compressionRatio: `${compressionRatio}%`,
            },
        };
    }

    getSupportedConversions(): ConversionPair[] {
        const pairs: ConversionPair[] = [];
        for (const from of this.supportedFormats) {
            for (const to of this.supportedFormats) {
                const nFrom = from === 'jpg' ? 'jpeg' : from;
                const nTo = to === 'jpg' ? 'jpeg' : to;
                if (nFrom !== nTo) {
                    pairs.push({ from, to });
                }
            }
        }
        return pairs;
    }
}
