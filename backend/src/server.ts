import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';
import path from 'path';
import fs from 'fs';

import { config } from './config';
import { healthRouter } from './routes/health.routes';
import { uploadRouter } from './routes/upload.routes';
import { convertRouter } from './routes/convert.routes';
import { pdfRouter } from './routes/pdf.routes';
import { errorHandler } from './middleware/error.middleware';

// Ensure upload directory exists
if (!fs.existsSync(config.uploadDir)) {
    fs.mkdirSync(config.uploadDir, { recursive: true });
}

const app = express();

// ─── Security & Parsing ─────────────────────────────────────
app.use(helmet());
app.use(cors({ origin: config.allowedOrigins, credentials: true }));
app.use(morgan(config.nodeEnv === 'production' ? 'combined' : 'dev'));
app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: true }));

// ─── API Routes ─────────────────────────────────────────────
app.use('/api/health', healthRouter);
app.use('/api/upload', uploadRouter);
app.use('/api/convert', convertRouter);
app.use('/api/pdf', pdfRouter);

// ─── Static uploads (dev only) ──────────────────────────────
if (config.nodeEnv === 'development') {
    app.use('/uploads', express.static(config.uploadDir));
}

// ─── Global Error Handler ───────────────────────────────────
app.use(errorHandler);

// ─── Start Server ───────────────────────────────────────────
app.listen(config.port, () => {
    console.log(`
╔══════════════════════════════════════════════════╗
║   🚀 DateiKonverter Ultimate — Backend API       ║
║   📡 Port: ${String(config.port).padEnd(37)}║
║   🌍 Env:  ${config.nodeEnv.padEnd(37)}║
║   📁 Upload Dir: ${config.uploadDir.slice(-30).padEnd(31)}║
╚══════════════════════════════════════════════════╝
  `);
});

export default app;
