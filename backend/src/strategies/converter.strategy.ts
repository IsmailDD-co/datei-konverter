/**
 * @fileoverview Strategy Pattern Interface for File Conversion
 *
 * This interface defines the contract that ALL conversion strategies must follow.
 * It enables the Open/Closed Principle (OCP):
 *
 *   ✅ OPEN for extension   → Add new strategies without modifying existing code
 *   ✅ CLOSED for modification → ConvertService never changes when new formats are added
 *
 * How it works:
 *   1. Each strategy declares what conversions it supports (canHandle)
 *   2. ConvertService iterates through registered strategies
 *   3. The first strategy that canHandle the conversion is selected
 *   4. If no strategy matches → 400 error
 *
 * To add a new format (e.g. XLSX → CSV):
 *   1. Create XlsxToCsvStrategy implementing IConverterStrategy
 *   2. Register it in ConvertService constructor
 *   3. Done. No other files need modification.
 */

/**
 * Result of a successful file conversion.
 */
export interface ConversionResult {
    /** The converted file as a Buffer */
    buffer: Buffer;
    /** MIME type of the output file */
    mimeType: string;
    /** File extension of the output (e.g. '.pdf') */
    extension: string;
    /** Optional metadata about the conversion */
    metadata?: Record<string, unknown>;
}

/**
 * Strategy interface for file conversion.
 *
 * Each concrete strategy encapsulates a specific conversion algorithm
 * (e.g., DOCX→PDF via mammoth+puppeteer, PNG→WebP via sharp).
 *
 * @example
 * ```typescript
 * class MyStrategy implements IConverterStrategy {
 *   readonly name = 'MyStrategy';
 *   canHandle(from: string, to: string): boolean { ... }
 *   async convert(file: Buffer, from: string, to: string): Promise<ConversionResult> { ... }
 *   getSupportedConversions(): ConversionPair[] { ... }
 * }
 * ```
 */
export interface IConverterStrategy {
    /** Human-readable name for logging and debugging */
    readonly name: string;

    /**
     * Determines if this strategy can handle the given conversion.
     *
     * @param from - Source file extension (e.g. 'docx', 'png')
     * @param to - Target file extension (e.g. 'pdf', 'webp')
     * @returns true if this strategy supports the conversion
     */
    canHandle(from: string, to: string): boolean;

    /**
     * Performs the actual file conversion.
     *
     * @param file - Source file as a Buffer
     * @param from - Source format extension
     * @param to - Target format extension
     * @returns Promise resolving to the conversion result
     * @throws Error if conversion fails
     */
    convert(file: Buffer, from: string, to: string): Promise<ConversionResult>;

    /**
     * Returns all supported conversion pairs for documentation/API responses.
     *
     * @returns Array of supported from→to pairs
     */
    getSupportedConversions(): ConversionPair[];
}

/**
 * Represents a single supported conversion path.
 */
export interface ConversionPair {
    from: string;
    to: string;
}
