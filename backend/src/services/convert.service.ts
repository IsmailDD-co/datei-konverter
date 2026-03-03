import { IConverterStrategy, ConversionResult, ConversionPair } from '../strategies/converter.strategy';
import { WordToPdfStrategy } from '../strategies/word-to-pdf.strategy';
import { ImageConverterStrategy } from '../strategies/image-converter.strategy';
import { PdfToImageStrategy } from '../strategies/pdf-to-image.strategy';
import { ImageToPdfStrategy } from '../strategies/image-to-pdf.strategy';
import { LibreOfficeStrategy } from '../strategies/libreoffice.strategy';

/**
 * ConvertService — Orchestrates file conversion using the Strategy Pattern.
 *
 * This service is the "Context" in the Strategy Pattern:
 *   - Holds a registry of conversion strategies
 *   - Automatically selects the correct strategy for a given conversion
 *   - Returns 400 error if no strategy supports the requested conversion
 *
 * ## Open/Closed Principle (OCP)
 *
 * This class is:
 *   ✅ OPEN for extension   → New strategies can be registered via `registerStrategy()`
 *   ✅ CLOSED for modification → Adding new conversions never requires changes to this class
 *
 * ### How OCP Works Here:
 *
 * ```
 * WITHOUT Strategy Pattern (violates OCP):
 * ─────────────────────────────────────────
 * if (from === 'docx' && to === 'pdf') { ... }
 * else if (from === 'png' && to === 'webp') { ... }
 * else if (from === 'pdf' && to === 'jpg') { ... }
 * // 🔴 Every new format = modify this file = risk of breaking existing conversions
 *
 * WITH Strategy Pattern (follows OCP):
 * ─────────────────────────────────────────
 * const strategy = strategies.find(s => s.canHandle(from, to));
 * return strategy.convert(file, from, to);
 * // 🟢 New format = new Strategy class only = zero changes to ConvertService
 * ```
 *
 * @example
 * ```typescript
 * const service = new ConvertService();
 * const result = await service.convert(fileBuffer, 'docx', 'pdf');
 * // Automatically selects WordToPdfStrategy
 * ```
 */
export class ConvertService {
    /** Registry of all available conversion strategies */
    private strategies: IConverterStrategy[] = [];

    /**
     * Initializes with all built-in strategies.
     * New strategies can be added via registerStrategy().
     */
    constructor() {
        // Register built-in strategies (order matters — first match wins)
        this.registerStrategy(new WordToPdfStrategy());
        this.registerStrategy(new ImageConverterStrategy());
        this.registerStrategy(new ImageToPdfStrategy());   // PNG/JPG/WEBP → PDF
        this.registerStrategy(new PdfToImageStrategy());
        this.registerStrategy(new LibreOfficeStrategy());


        console.log(`[ConvertService] Initialized with ${this.strategies.length} strategies:`);
        this.strategies.forEach((s) => {
            const conversions = s.getSupportedConversions();
            console.log(`  → ${s.name}: ${conversions.length} conversion paths`);
        });
    }

    /**
     * Registers a new conversion strategy.
     * This is the extension point for OCP — add new conversions without modifying existing code.
     *
     * @param strategy - A strategy implementing IConverterStrategy
     */
    registerStrategy(strategy: IConverterStrategy): void {
        this.strategies.push(strategy);
        console.log(`[ConvertService] Registered strategy: ${strategy.name}`);
    }

    /**
     * Converts a file from one format to another.
     * Automatically selects the correct strategy based on from/to formats.
     *
     * @param file - Source file as Buffer
     * @param from - Source format (e.g. 'docx', 'png')
     * @param to - Target format (e.g. 'pdf', 'webp')
     * @returns Promise<ConversionResult> with the converted file
     * @throws Error with status 400 if no strategy supports the conversion
     */
    async convert(file: Buffer, from: string, to: string): Promise<ConversionResult> {
        const normalizedFrom = from.toLowerCase().replace('.', '');
        const normalizedTo = to.toLowerCase().replace('.', '');

        console.log(`[ConvertService] Requested: ${normalizedFrom} → ${normalizedTo}`);

        // Find a matching strategy
        const strategy = this.strategies.find((s) => s.canHandle(normalizedFrom, normalizedTo));

        if (!strategy) {
            const error = new Error(
                `Konvertierung von "${normalizedFrom}" nach "${normalizedTo}" wird nicht unterstützt. ` +
                `Verfügbare Konvertierungen: ${this.getSupportedConversionsText()}`,
            ) as Error & { status: number; code: string };
            error.status = 400;
            error.code = 'UNSUPPORTED_CONVERSION';
            throw error;
        }

        console.log(`[ConvertService] Selected strategy: ${strategy.name}`);

        const startTime = Date.now();
        const result = await strategy.convert(file, normalizedFrom, normalizedTo);
        const duration = Date.now() - startTime;

        console.log(`[ConvertService] ✅ Conversion complete in ${duration}ms`);

        return {
            ...result,
            metadata: {
                ...result.metadata,
                strategy: strategy.name,
                duration: `${duration}ms`,
            },
        };
    }

    /**
     * Returns all supported conversion pairs across all strategies.
     * Used for API documentation and validation.
     */
    getAllSupportedConversions(): ConversionPair[] {
        const allPairs: ConversionPair[] = [];
        for (const strategy of this.strategies) {
            allPairs.push(...strategy.getSupportedConversions());
        }
        return allPairs;
    }

    /**
     * Returns a human-readable list of supported conversions.
     */
    private getSupportedConversionsText(): string {
        return this.getAllSupportedConversions()
            .map((p) => `${p.from}→${p.to}`)
            .join(', ');
    }
}
