import { Request, Response, NextFunction } from 'express';

/**
 * Global Error Handler Middleware
 * 
 * Catches all unhandled errors and returns a consistent JSON response.
 * In production, stack traces are hidden for security.
 */
export const errorHandler = (
    err: Error & { status?: number; code?: string },
    _req: Request,
    res: Response,
    _next: NextFunction,
) => {
    console.error(`[ERROR] ${err.message}`, err.stack);

    // Multer-specific errors
    if (err.message?.includes('File too large')) {
        return res.status(413).json({
            success: false,
            error: 'Datei zu groß',
            message: 'Die maximale Dateigröße beträgt 20MB.',
            code: 'FILE_TOO_LARGE',
        });
    }

    if (err.message?.includes('Nicht unterstütztes Dateiformat')) {
        return res.status(415).json({
            success: false,
            error: 'Nicht unterstütztes Format',
            message: err.message,
            code: 'UNSUPPORTED_FORMAT',
        });
    }

    const statusCode = err.status || 500;

    res.status(statusCode).json({
        success: false,
        error: statusCode === 500 ? 'Interner Serverfehler' : err.message,
        code: err.code || 'UNKNOWN_ERROR',
        ...(process.env.NODE_ENV === 'development' && { stack: err.stack }),
    });
};
