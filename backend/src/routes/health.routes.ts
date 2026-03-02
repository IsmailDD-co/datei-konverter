import { Router, Request, Response } from 'express';
import os from 'os';
import { config } from '../config';

export const healthRouter = Router();

/**
 * GET /api/health
 * System health check endpoint — returns server status, uptime, memory usage.
 * Used by Docker health checks and monitoring tools.
 */
healthRouter.get('/', (_req: Request, res: Response) => {
    const memUsage = process.memoryUsage();

    res.status(200).json({
        status: 'healthy',
        service: 'DateiKonverter Ultimate API',
        version: '1.0.0',
        environment: config.nodeEnv,
        timestamp: new Date().toISOString(),
        uptime: `${Math.floor(process.uptime())}s`,
        system: {
            platform: os.platform(),
            arch: os.arch(),
            nodeVersion: process.version,
            totalMemory: `${Math.round(os.totalmem() / 1024 / 1024)}MB`,
            freeMemory: `${Math.round(os.freemem() / 1024 / 1024)}MB`,
            heapUsed: `${Math.round(memUsage.heapUsed / 1024 / 1024)}MB`,
        },
        supportedFormats: config.supportedFormats,
    });
});
