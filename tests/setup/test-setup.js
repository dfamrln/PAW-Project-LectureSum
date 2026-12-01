import { beforeEach, vi } from 'vitest';

// Env palsu: tidak ada koneksi nyata ke PostgreSQL maupun Groq.
// (dotenv tidak menimpa variabel yang sudah ada, jadi .env asli tidak terpakai.)
process.env.NODE_ENV = 'test';
process.env.DB_NAME = 'test_db';
process.env.DB_USER = 'test';
process.env.DB_PASS = 'test';
process.env.DB_HOST = 'localhost';
process.env.GROQ_API_KEY = 'test-key';

// Bungkam log logger.js & console.error controller agar output test bersih.
beforeEach(() => {
    vi.spyOn(console, 'log').mockImplementation(() => {});
    vi.spyOn(console, 'error').mockImplementation(() => {});
});
