import dotenv from 'dotenv';
import path from 'path';

dotenv.config();

export const config = {
    port: parseInt(process.env.PORT || '3000', 10),
    nodeEnv: process.env.NODE_ENV || 'development',
    uploadDir: process.env.UPLOAD_DIR || path.join(__dirname, '..', '..', 'uploads'),
    maxFileSize: parseInt(process.env.MAX_FILE_SIZE || '20971520', 10), // 20MB default
    allowedOrigins: ['http://localhost:8100', 'http://localhost:4200', 'http://localhost:3000'] as string[],
    supportedFormats: {
        documents: ['.pdf', '.docx', '.doc', '.txt', '.rtf', '.odt', '.xlsx', '.csv', '.pptx'],
        images: ['.jpg', '.jpeg', '.png', '.gif', '.bmp', '.webp', '.svg', '.tiff'],
        audio: ['.mp3', '.wav', '.ogg', '.flac', '.aac', '.m4a'],
        video: ['.mp4', '.avi', '.mkv', '.mov', '.webm', '.flv'],
    },
};

export type Config = typeof config;
