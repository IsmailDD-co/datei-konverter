import {
    IConverterStrategy,
    ConversionResult,
    ConversionPair,
} from './converter.strategy';

/**
 * LibreOfficeStrategy — Delegates heavy document conversions to the
 * LibreOffice Converter Microservice.
 *
 * This strategy does NOT run LibreOffice locally. Instead, it sends
 * the file to a separate Docker container running LibreOffice headless.
 *
 * ## Inter-Service Communication
 *
 * ```
 *   Client                Backend (this)           Converter Service
 *     │                      │                           │
 *     │── POST /api/convert ─▶│                           │
 *     │    file + to=pdf      │                           │
 *     │                      │── POST /convert ──────────▶│
 *     │                      │    file + to=pdf           │
 *     │                      │                           │── libreoffice --headless
 *     │                      │                           │   --convert-to pdf
 *     │                      │◀── converted file ────────│
 *     │◀── converted file ───│                           │
 * ```
 *
 * ## Scalability Benefits
 *
 * 1. **Independent Scaling**: `docker-compose scale converter=5`
 *    Five LibreOffice instances handle 5 conversions simultaneously
 *
 * 2. **Resource Isolation**: LibreOffice gets dedicated CPU/RAM limits
 *    A 100MB PPTX conversion won't starve the API of resources
 *
 * 3. **Failure Isolation**: If LibreOffice crashes/OOMs,
 *    the main API continues serving health checks, uploads, and image conversions
 *
 * 4. **Image Size**: Main backend container stays at ~50MB
 *    LibreOffice container is ~600MB — only deployed where needed
 *
 * @implements {IConverterStrategy}
 */
export class LibreOfficeStrategy implements IConverterStrategy {
    readonly name = 'LibreOfficeStrategy';

    /** URL of the converter microservice (set via env in Docker) */
    private readonly serviceUrl: string;

    /** Formats that should be routed to LibreOffice */
    private readonly heavyFormats: Record<string, string[]> = {
        odt: ['pdf', 'docx', 'txt'],
        rtf: ['pdf', 'docx', 'txt', 'odt'],
        doc: ['pdf', 'odt', 'txt'],
        txt: ['pdf', 'docx', 'odt'],
        xls: ['pdf', 'xlsx', 'csv', 'ods'],
        xlsx: ['pdf', 'csv', 'ods'],
        ods: ['pdf', 'xlsx', 'csv'],
        csv: ['pdf', 'xlsx', 'ods'],
        ppt: ['pdf', 'pptx', 'odp'],
        pptx: ['pdf', 'odp'],
        odp: ['pdf', 'pptx'],
    };

    constructor() {
        this.serviceUrl = process.env.CONVERTER_SERVICE_URL || 'http://localhost:3001';
        console.log(`[${this.name}] Service URL: ${this.serviceUrl}`);
    }

    /**
     * Handles heavy document formats that require LibreOffice.
     */
    canHandle(from: string, to: string): boolean {
        const f = from.toLowerCase();
        const t = to.toLowerCase();
        return !!(this.heavyFormats[f] && this.heavyFormats[f].includes(t));
    }

    /**
     * Sends the file to the LibreOffice converter microservice.
     *
     * Uses multipart/form-data to POST the file, same as the client would.
     * The microservice returns the converted file as a binary response.
     */
    async convert(file: Buffer, from: string, to: string): Promise<ConversionResult> {
        console.log(`[${this.name}] Forwarding ${from} → ${to} to microservice at ${this.serviceUrl}`);

        // Build multipart form data manually (no external dependency needed)
        const boundary = `----FormBoundary${Date.now()}`;
        const filename = `input.${from}`;

        const bodyParts = [
            `--${boundary}\r\n`,
            `Content-Disposition: form-data; name="file"; filename="${filename}"\r\n`,
            `Content-Type: application/octet-stream\r\n\r\n`,
        ];

        const header = Buffer.from(bodyParts.join(''));
        const fieldPart = Buffer.from(
            `\r\n--${boundary}\r\n` +
            `Content-Disposition: form-data; name="to"\r\n\r\n` +
            `${to}\r\n` +
            `--${boundary}--\r\n`,
        );

        const body = Buffer.concat([header, file, fieldPart]);

        const startTime = Date.now();
        const response = await fetch(`${this.serviceUrl}/convert`, {
            method: 'POST',
            headers: {
                'Content-Type': `multipart/form-data; boundary=${boundary}`,
                'Content-Length': body.length.toString(),
            },
            body,
        });

        if (!response.ok) {
            const errorData = await response.json().catch(() => ({}));
            throw new Error(
                `Converter-Service Fehler (${response.status}): ${(errorData as any).error || response.statusText}`,
            );
        }

        const resultBuffer = Buffer.from(await response.arrayBuffer());
        const duration = Date.now() - startTime;

        console.log(
            `[${this.name}] ✅ Microservice returned ${(resultBuffer.length / 1024).toFixed(1)}KB in ${duration}ms`,
        );

        // MIME type mapping
        const mimeTypes: Record<string, string> = {
            pdf: 'application/pdf',
            docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
            xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
            pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
            odt: 'application/vnd.oasis.opendocument.text',
            ods: 'application/vnd.oasis.opendocument.spreadsheet',
            odp: 'application/vnd.oasis.opendocument.presentation',
            csv: 'text/csv',
            txt: 'text/plain',
            rtf: 'application/rtf',
        };

        return {
            buffer: resultBuffer,
            mimeType: mimeTypes[to] || 'application/octet-stream',
            extension: `.${to}`,
            metadata: {
                originalFormat: from,
                convertedVia: 'LibreOffice Microservice',
                serviceUrl: this.serviceUrl,
                duration: `${duration}ms`,
            },
        };
    }

    getSupportedConversions(): ConversionPair[] {
        const pairs: ConversionPair[] = [];
        for (const [from, targets] of Object.entries(this.heavyFormats)) {
            for (const to of targets) {
                pairs.push({ from, to });
            }
        }
        return pairs;
    }
}
