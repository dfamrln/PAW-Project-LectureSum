import { beforeEach, vi } from 'vitest';
import { createRequire } from 'node:module';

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

// Controller materi memanggil service warna & transaksi Sequelize. Di test, keduanya dipalsukan
// agar tidak ada koneksi database nyata. Test khusus warna boleh menimpa spy ini.
const nodeRequire = createRequire(import.meta.url);
beforeEach(() => {
    const warnaService = nodeRequire('../../services/warna.service');
    const sequelize = nodeRequire('../../config/appConfig');
    vi.spyOn(warnaService, 'warnaKursus').mockResolvedValue(null);
    vi.spyOn(warnaService, 'setWarnaKursus').mockResolvedValue(undefined);
    vi.spyOn(sequelize, 'transaction').mockImplementation(async (fn) => fn({ id: 'trx-palsu' }));
});
