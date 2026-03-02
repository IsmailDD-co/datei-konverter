import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';
import multer from 'multer';
import { v4 as uuidv4 } from 'uuid';
import { execSync } from 'child_process';
import path from 'path';
import fs from 'fs';

// ─── Configuration ──────────────────────────────────────────
const PORT = parseInt(process.env.PORT || '3001', 10);
const WORK_DIR = process.env.WORK_DIR || '/tmp/converter';
const MAX_FILE_SIZE = 50 * 1024 * 1024; // 50MB for documents

// Ensure work directory
if (!fs.existsSync(WORK_DIR)) {
    fs.mkdirSync(WORK_DIR, { recursive: true });
}

// ─── Multer Setup ───────────────────────────────────────────
const storage = multer.diskStorage({
    destination: (_req, _file, cb) => cb(null, WORK_DIR),
    filename: (_req, file, cb) => {
        const ext = path.extname(file.originalname).toLowerCase();
        cb(null, `${uuidv4()}${ext}`);
    },
});

const upload = multer({ storage, limits: { fileSize: MAX_FILE_SIZE } });

// ─── Supported Conversions ──────────────────────────────────

/**
 * Format mapping: source extension → LibreOffice output filter.
 *
 * LibreOffice uses "filters" to determine output format.
 * These are the most reliable filter names for each conversion.
 */
const CONVERSION_MAP: Record<string, Record<string, string>> = {
    // Documents → PDF
    odt: { pdf: 'pdf', docx: 'MS Word 2007 XML', txt: 'Text' },
    rtf: { pdf: 'pdf', docx: 'MS Word 2007 XML', txt: 'Text', odt: 'writer8' },
    doc: { pdf: 'pdf', docx: 'MS Word 2007 XML', txt: 'Text', odt: 'writer8' },
    docx: { pdf: 'pdf', odt: 'writer8', txt: 'Text', rtf: 'Rich Text Format' },
    txt: { pdf: 'pdf', docx: 'MS Word 2007 XML', odt: 'writer8' },

    // Spreadsheets
    xls: { pdf: 'pdf', xlsx: 'Calc MS Excel 2007 XML', csv: 'Text - txt - csv (StarCalc)', ods: 'calc8' },
    xlsx: { pdf: 'pdf', csv: 'Text - txt - csv (StarCalc)', ods: 'calc8' },
    ods: { pdf: 'pdf', xlsx: 'Calc MS Excel 2007 XML', csv: 'Text - txt - csv (StarCalc)' },
    csv: { pdf: 'pdf', xlsx: 'Calc MS Excel 2007 XML', ods: 'calc8' },

    // Presentations
    ppt: { pdf: 'pdf', pptx: 'Impress MS PowerPoint 2007 XML', odp: 'impress8' },
    pptx: { pdf: 'pdf', odp: 'impress8' },
    odp: { pdf: 'pdf', pptx: 'Impress MS PowerPoint 2007 XML' },
};

// ─── Express App ────────────────────────────────────────────
const app = express();
app.use(helmet());
app.use(cors());
app.use(morgan('dev'));
app.use(express.json());

// ─── Health Check ───────────────────────────────────────────

/**
 * GET /health
 * Returns service status and LibreOffice version.
 */
app.get('/health', (_req, res) => {
    let libreOfficeVersion = 'unknown';
    try {
        libreOfficeVersion = execSync('libreoffice --version 2>/dev/null || soffice --version 2>/dev/null')
            .toString()
            .trim();
    } catch {
        libreOfficeVersion = 'not installed (dev mode)';
    }

    res.json({
        status: 'healthy',
        service: 'DateiKonverter Converter Microservice',
        version: '1.0.0',
        libreOffice: libreOfficeVersion,
        supportedFormats: Object.keys(CONVERSION_MAP),
        workDir: WORK_DIR,
        uptime: `${Math.floor(process.uptime())}s`,
    });
});

/**
 * GET /formats
 * Returns all supported conversion paths.
 */
app.get('/formats', (_req, res) => {
    const formats: Record<string, string[]> = {};
    for (const [from, targets] of Object.entries(CONVERSION_MAP)) {
        formats[from] = Object.keys(targets);
    }
    res.json({ success: true, formats });
});

// ─── Convert Endpoint ───────────────────────────────────────

/**
 * POST /convert
 *
 * Accepts a file and converts it using LibreOffice headless.
 *
 * Request: multipart/form-data
 *   - Field "file": the document to convert
 *   - Field "to": target format (e.g. "pdf", "docx")
 *
 * Response: converted file as download
 *
 * How it works:
 *   1. File is uploaded to WORK_DIR
 *   2. LibreOffice CLI is invoked with --headless --convert-to
 *   3. Output file is read and sent as response
 *   4. Both input and output files are cleaned up
 *
 * @example
 * curl -X POST http://converter:3001/convert \
 *   -F "file=@document.odt" \
 *   -F "to=pdf"
 */
app.post(
    '/convert',
    upload.single('file'),
    async (req: any, res: express.Response) => {
        const jobId = uuidv4().slice(0, 8);
        let inputPath = '';
        let outputDir = '';

        try {
            if (!req.file) {
                return res.status(400).json({
                    success: false,
                    error: 'Keine Datei hochgeladen',
                    code: 'NO_FILE',
                });
            }

            const targetFormat = ((req.body.to || req.query.to || '') as string).toLowerCase();
            if (!targetFormat) {
                fs.unlinkSync(req.file.path);
                return res.status(400).json({
                    success: false,
                    error: 'Zielformat fehlt',
                    code: 'MISSING_FORMAT',
                });
            }

            const sourceExt = path.extname(req.file.originalname).slice(1).toLowerCase();
            inputPath = req.file.path;

            // Validate conversion is supported
            if (!CONVERSION_MAP[sourceExt]) {
                fs.unlinkSync(inputPath);
                return res.status(400).json({
                    success: false,
                    error: `Quellformat "${sourceExt}" wird nicht unterstützt`,
                    supportedFormats: Object.keys(CONVERSION_MAP),
                    code: 'UNSUPPORTED_SOURCE',
                });
            }

            if (!CONVERSION_MAP[sourceExt][targetFormat]) {
                fs.unlinkSync(inputPath);
                return res.status(400).json({
                    success: false,
                    error: `Konvertierung von "${sourceExt}" nach "${targetFormat}" nicht möglich`,
                    availableTargets: Object.keys(CONVERSION_MAP[sourceExt]),
                    code: 'UNSUPPORTED_TARGET',
                });
            }

            // Create isolated output directory for this job
            outputDir = path.join(WORK_DIR, `job-${jobId}`);
            fs.mkdirSync(outputDir, { recursive: true });

            console.log(`[Job ${jobId}] Converting ${sourceExt} → ${targetFormat}`);
            const startTime = Date.now();

            // ─── LibreOffice CLI Execution ────────────────────────
            //
            // Key flags:
            //   --headless: No GUI (server mode)
            //   --norestore: Don't try to recover crashed sessions
            //   --nofirststartwizard: Skip setup wizard
            //   --convert-to: Output format
            //   --outdir: Output directory (isolated per job)
            //
            const libreOfficeCmd = [
                'libreoffice',
                '--headless',
                '--norestore',
                '--nofirststartwizard',
                `--convert-to ${targetFormat}`,
                `--outdir "${outputDir}"`,
                `"${inputPath}"`,
            ].join(' ');

            try {
                execSync(libreOfficeCmd, {
                    timeout: 60000, // 60s timeout for large files
                    stdio: 'pipe',
                });
            } catch (cmdError: any) {
                console.error(`[Job ${jobId}] LibreOffice failed:`, cmdError.stderr?.toString());
                throw new Error(`LibreOffice Konvertierung fehlgeschlagen: ${cmdError.message}`);
            }

            // Find the output file
            const outputFiles = fs.readdirSync(outputDir);
            const outputFile = outputFiles.find((f) => f.endsWith(`.${targetFormat}`));

            if (!outputFile) {
                throw new Error(`LibreOffice hat keine Ausgabedatei erzeugt (erwartet: .${targetFormat})`);
            }

            const outputPath = path.join(outputDir, outputFile);
            const outputBuffer = fs.readFileSync(outputPath);
            const duration = Date.now() - startTime;

            console.log(
                `[Job ${jobId}] ✅ Done in ${duration}ms → ${(outputBuffer.length / 1024).toFixed(1)}KB`,
            );

            // Build output filename
            const baseName = path.parse(req.file.originalname).name;
            const outputFilename = `${baseName}.${targetFormat}`;

            // MIME types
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

            res.set({
                'Content-Type': mimeTypes[targetFormat] || 'application/octet-stream',
                'Content-Disposition': `attachment; filename="${outputFilename}"`,
                'Content-Length': outputBuffer.length.toString(),
                'X-Job-Id': jobId,
                'X-Conversion-Duration': `${duration}ms`,
            });

            res.status(200).send(outputBuffer);
        } catch (error: any) {
            console.error(`[Job ${jobId}] ERROR:`, error.message);
            res.status(500).json({
                success: false,
                error: 'Konvertierung fehlgeschlagen',
                message: error.message,
                jobId,
                code: 'CONVERSION_FAILED',
            });
        } finally {
            // Cleanup: always remove input file and output directory
            if (inputPath && fs.existsSync(inputPath)) fs.unlinkSync(inputPath);
            if (outputDir && fs.existsSync(outputDir)) {
                fs.rmSync(outputDir, { recursive: true, force: true });
            }
        }
    },
);

// ─── Start Server ───────────────────────────────────────────
app.listen(PORT, () => {
    console.log(`
╔══════════════════════════════════════════════════════╗
║  🔧 LibreOffice Converter Microservice               ║
║  📡 Port: ${String(PORT).padEnd(43)}║
║  📁 Work: ${WORK_DIR.padEnd(43)}║
║  📄 Formats: ${Object.keys(CONVERSION_MAP).length} source formats                       ║
╚══════════════════════════════════════════════════════╝
  `);
});
