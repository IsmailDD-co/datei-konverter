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
import { generalLimiter, uploadLimiter, convertLimiter } from './middleware/rate-limit.middleware';
import { startCleanupCron, stopCleanupCron } from './cron/cleanup.cron';

// Upload dizini yoksa oluştur
if (!fs.existsSync(config.uploadDir)) {
    fs.mkdirSync(config.uploadDir, { recursive: true });
}

const app = express();

// ═══════════════════════════════════════════════════════════════
//  GÜVENLİK KATMANLARI
// ═══════════════════════════════════════════════════════════════

// 1. Helmet — HTTP güvenlik header'ları
app.use(
    helmet({
        // Content Security Policy
        contentSecurityPolicy: {
            directives: {
                defaultSrc: ["'self'"],
                scriptSrc: ["'self'"],
                styleSrc: ["'self'", "'unsafe-inline'"],
                imgSrc: ["'self'", 'data:', 'blob:'],
                connectSrc: ["'self'"],
                fontSrc: ["'self'"],
                objectSrc: ["'none'"],
                mediaSrc: ["'self'"],
                frameSrc: ["'none'"],
            },
        },
        // Cross-Origin güvenliği
        crossOriginResourcePolicy: { policy: 'cross-origin' },
        // HSTS — HTTPS zorlama (production)
        hsts: {
            maxAge: 31536000, // 1 yıl
            includeSubDomains: true,
            preload: true,
        },
        // X-Content-Type-Options: nosniff
        noSniff: true,
        // X-Frame-Options: DENY
        frameguard: { action: 'deny' },
        // Referrer-Policy
        referrerPolicy: { policy: 'strict-origin-when-cross-origin' },
        // X-DNS-Prefetch-Control
        dnsPrefetchControl: { allow: false },
        // X-Download-Options: noopen
        ieNoOpen: true,
        // X-Permitted-Cross-Domain-Policies: none
        permittedCrossDomainPolicies: { permittedPolicies: 'none' },
    }),
);

// 2. CORS — Sadece izin verilen origin'ler
app.use(cors({ origin: config.allowedOrigins, credentials: true }));

// 3. Genel Rate Limiting — tüm API endpoint'leri için
app.use('/api', generalLimiter);

// 4. Morgan — İstek loglama
app.use(morgan(config.nodeEnv === 'production' ? 'combined' : 'dev'));

// 5. Body Parser — JSON ve URL-encoded limitleri
app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: true, limit: '1mb' }));

// ═══════════════════════════════════════════════════════════════
//  API ROUTE'LARI
// ═══════════════════════════════════════════════════════════════
app.use('/api/health', healthRouter);
app.use('/api/upload', uploadLimiter, uploadRouter);
app.use('/api/convert', convertLimiter, convertRouter);
app.use('/api/pdf', convertLimiter, pdfRouter);

// ─── Statik uploads (sadece development) ────────────────────
if (config.nodeEnv === 'development') {
    app.use('/uploads', express.static(config.uploadDir));
}

// ─── Global Error Handler ───────────────────────────────────
app.use(errorHandler);

// ═══════════════════════════════════════════════════════════════
//  SUNUCU BAŞLATMA
// ═══════════════════════════════════════════════════════════════
const server = app.listen(config.port, () => {
    console.log(`
╔══════════════════════════════════════════════════╗
║   🚀 DateiKonverter Ultimate — Backend API       ║
║   📡 Port: ${String(config.port).padEnd(37)}║
║   🌍 Env:  ${config.nodeEnv.padEnd(37)}║
║   📁 Upload Dir: ${config.uploadDir.slice(-30).padEnd(31)}║
║   🛡️  Güvenlik: Helmet + Rate Limit + CORS       ║
║   🗑️  Cron: Eski dosyalar 30 dk sonra silinir    ║
╚══════════════════════════════════════════════════╝
  `);

    // Cron job başlat
    startCleanupCron();
});

// ─── Graceful Shutdown ──────────────────────────────────────
process.on('SIGTERM', () => {
    console.log('[SERVER] SIGTERM alındı, kapatılıyor...');
    stopCleanupCron();
    server.close(() => {
        console.log('[SERVER] Sunucu kapatıldı.');
        process.exit(0);
    });
});

process.on('SIGINT', () => {
    console.log('[SERVER] SIGINT alındı, kapatılıyor...');
    stopCleanupCron();
    server.close(() => {
        console.log('[SERVER] Sunucu kapatıldı.');
        process.exit(0);
    });
});

export default app;
