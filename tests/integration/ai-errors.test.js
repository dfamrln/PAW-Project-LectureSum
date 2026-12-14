import { describe, it, expect, vi, beforeAll, afterAll } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { materiValid } from '../fixtures/materi.js';
import { loginAgent } from '../fixtures/auth.js';

const nodeRequire = createRequire(import.meta.url);
const Materi = nodeRequire('../../models/materiModel');
const geminiService = nodeRequire('../../services/gemini.service');
const { AiError } = geminiService;

const samplePdf = path.join(__dirname, '../fixtures/sample.pdf');
const uploadDir = path.join(__dirname, '../../public/uploads/docs');

let api;
beforeAll(async () => { api = await loginAgent('mahasiswa'); });

// File unggahan sungguhan ditulis multer; folder dibersihkan setelah semua tes.
let sebelum = [];
beforeAll(() => { sebelum = fs.readdirSync(uploadDir); });
afterAll(() => {
    fs.readdirSync(uploadDir).filter((f) => !sebelum.includes(f)).forEach((f) => fs.rmSync(path.join(uploadDir, f), { force: true }));
});
const fileBaru = () => fs.readdirSync(uploadDir).filter((f) => !sebelum.includes(f));

const kirimPdf = (metode = 'post', url = '/api/materi') =>
    api[metode](url)
        .field('judul', materiValid.judul)
        .field('mata_kuliah', materiValid.mata_kuliah)
        .field('pertemuan', String(materiValid.pertemuan))
        .attach('dokumen', samplePdf);

const galatAi = (code, pesan, status) => new AiError(code, pesan, status);

describe('Kegagalan layanan AI saat unggah PDF', () => {
    it.each([
        ['kunci API belum ada', 'AI_NOT_CONFIGURED', 'Fitur ringkasan AI belum dikonfigurasi di server. Hubungi admin untuk mengisi kunci API.', 503],
        ['kuota atau batas pemakaian habis', 'AI_QUOTA', 'Kuota atau batas penggunaan layanan AI sedang habis. Coba lagi beberapa saat lagi atau besok.', 429],
        ['kunci API ditolak penyedia', 'AI_AUTH', 'Layanan AI menolak akses dari server (kunci API tidak valid atau tidak berizin). Hubungi admin.', 503],
        ['waktu tunggu habis', 'AI_TIMEOUT', 'Layanan AI terlalu lama menjawab. Coba lagi beberapa saat lagi.', 504],
        ['dokumen bukan materi kuliah', 'AI_REJECTED_NOT_MATERIAL', 'Dokumen ini tampaknya bukan materi perkuliahan, jadi tidak diringkas.', 422]
    ])('%s: POST dijawab %s dengan pesan jelas, materi tidak disimpan, file dihapus', async (_nama, kode, pesan, status) => {
        vi.spyOn(geminiService, 'summarizeDocument').mockRejectedValue(galatAi(kode, pesan, status));
        const create = vi.spyOn(Materi, 'create');

        const res = await kirimPdf();

        expect(res.status).toBe(status);
        expect(res.body).toEqual({ success: false, message: pesan, code: kode });
        expect(create).not.toHaveBeenCalled();
        expect(fileBaru()).toEqual([]);
    });

    it('PUT (ganti dokumen) juga dijawab dengan pesan yang sama dan file baru dihapus', async () => {
        vi.spyOn(geminiService, 'summarizeDocument').mockRejectedValue(
            galatAi('AI_QUOTA', 'Kuota atau batas penggunaan layanan AI sedang habis. Coba lagi beberapa saat lagi atau besok.', 429)
        );
        const update = vi.spyOn(Materi, 'update');

        const res = await kirimPdf('put', '/api/materi/1');

        expect(res.status).toBe(429);
        expect(res.body.code).toBe('AI_QUOTA');
        expect(update).not.toHaveBeenCalled();
        expect(fileBaru()).toEqual([]);
    });

    it('tidak ada respons AI palsu: tidak pernah 201 dan tidak ada pesan sukses saat AI gagal', async () => {
        vi.spyOn(geminiService, 'summarizeDocument').mockRejectedValue(galatAi('AI_UNAVAILABLE', 'Layanan AI sedang tidak dapat dihubungi. Coba lagi beberapa saat lagi.', 502));
        const res = await kirimPdf();
        expect(res.status).toBe(502);
        expect(JSON.stringify(res.body)).not.toMatch(/ditambahkan|berhasil/i);
    });

    it('error biasa (bukan AI) tetap dijawab pesan umum 500 tanpa detail, dan file dihapus', async () => {
        vi.spyOn(geminiService, 'summarizeDocument').mockResolvedValue('### Ringkasan');
        vi.spyOn(Materi, 'create').mockRejectedValue(new Error('password authentication failed for user "postgres"'));
        const res = await kirimPdf();
        expect(res.status).toBe(500);
        expect(JSON.stringify(res.body)).not.toContain('postgres');
        expect(fileBaru()).toEqual([]);
    });
});

describe('Layanan sungguhan tanpa GROQ_API_KEY (tanpa mock service)', () => {
    const kunciAsli = process.env.GROQ_API_KEY;
    afterAll(() => { process.env.GROQ_API_KEY = kunciAsli; });

    it('unggah PDF dijawab 503 dengan pesan jelas, kunci tidak bocor, aplikasi tetap menjawab', async () => {
        process.env.GROQ_API_KEY = '';
        const create = vi.spyOn(Materi, 'create');

        const res = await kirimPdf();

        expect(res.status).toBe(503);
        expect(res.body).toEqual({
            success: false,
            message: 'Fitur ringkasan AI belum dikonfigurasi di server. Hubungi admin untuk mengisi kunci API.',
            code: 'AI_NOT_CONFIGURED'
        });
        expect(JSON.stringify(res.body)).not.toMatch(/gsk_|api[_ ]?key=|Bearer/i);
        expect(create).not.toHaveBeenCalled();
        expect(fileBaru()).toEqual([]);
        expect((await api.get('/api/status')).status).toBe(200);
    });

    it('materi tanpa dokumen tetap bisa disimpan walau kunci API kosong (AI tidak dibutuhkan)', async () => {
        process.env.GROQ_API_KEY = '';
        vi.spyOn(Materi, 'create').mockResolvedValue({});
        const res = await api.post('/api/materi').send(materiValid);
        expect(res.status).toBe(201);
    });
});
