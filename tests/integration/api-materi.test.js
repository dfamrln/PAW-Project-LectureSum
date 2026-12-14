import { describe, it, expect, vi, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { daftarMateri, materiValid } from '../fixtures/materi.js';
import { loginAgent } from '../fixtures/auth.js';

const nodeRequire = createRequire(import.meta.url);
const app = nodeRequire('../../app');
const Materi = nodeRequire('../../models/materiModel');

// "Browser" tiruan yang sudah login sebagai mahasiswa (id 1) lewat alur login sungguhan.
let api;
beforeAll(async () => { api = await loginAgent('mahasiswa'); });
const geminiService = nodeRequire('../../services/gemini.service');

const samplePdf = path.join(__dirname, '../fixtures/sample.pdf');
const uploadDir = path.join(__dirname, '../../public/uploads/docs');

// multer menulis file sungguhan ke public/uploads/docs.
// Catat isi folder sebelum test, lalu hapus file baru setelah selesai.
let filesBefore = [];
beforeAll(() => { filesBefore = fs.readdirSync(uploadDir); });
afterAll(() => {
    fs.readdirSync(uploadDir)
        .filter(f => !filesBefore.includes(f))
        .forEach(f => fs.rmSync(path.join(uploadDir, f), { force: true }));
});

describe('GET /api/status', () => {
    it('200 dan pesan API berjalan', async () => {
        const res = await api.get('/api/status');
        expect(res.status).toBe(200);
        expect(res.body).toEqual({ status: 'success', message: 'API berjalan baik.' });
    });
});

describe('GET /api/materi', () => {
    it('200 dan mengembalikan daftar materi', async () => {
        vi.spyOn(Materi, 'findAll').mockResolvedValue(daftarMateri);
        const res = await api.get('/api/materi');
        expect(res.status).toBe(200);
        expect(res.body).toHaveLength(3);
        expect(res.body[0].judul).toBe('Routing');
    });

    it('500 jika database error', async () => {
        vi.spyOn(Materi, 'findAll').mockRejectedValue(new Error('DB down'));
        const res = await api.get('/api/materi');
        expect(res.status).toBe(500);
        // Pesan internal ('DB down') tidak boleh sampai ke klien.
        expect(res.body).toEqual({ error: 'Terjadi kesalahan pada server.' });
    });
});

describe('GET /api/materi/:id', () => {
    it('200 jika materi ditemukan', async () => {
        const spy = vi.spyOn(Materi, 'findByPk').mockResolvedValue(daftarMateri[0]);
        const res = await api.get('/api/materi/1');
        expect(spy).toHaveBeenCalledWith('1');
        expect(res.status).toBe(200);
        expect(res.body.judul).toBe('Routing');
    });

    it('404 jika materi tidak ditemukan', async () => {
        vi.spyOn(Materi, 'findByPk').mockResolvedValue(null);
        const res = await api.get('/api/materi/999');
        expect(res.status).toBe(404);
        expect(res.body).toEqual({ message: 'Materi tidak ditemukan!' });
    });
});

describe('POST /api/materi', () => {
    it('201 saat membuat materi tanpa file (JSON)', async () => {
        const create = vi.spyOn(Materi, 'create').mockResolvedValue({});
        const res = await api.post('/api/materi').send(materiValid);
        expect(res.status).toBe(201);
        expect(res.body).toEqual({ message: 'Materi ditambahkan!' });
        expect(create).toHaveBeenCalledWith(expect.objectContaining({ judul: materiValid.judul }));
    });

    it('201 saat upload TXT (multipart) dan AI tidak dipanggil', async () => {
        const create = vi.spyOn(Materi, 'create').mockResolvedValue({});
        const summarize = vi.spyOn(geminiService, 'summarizeDocument');
        const res = await api
            .post('/api/materi')
            .field('judul', 'Catatan')
            .field('mata_kuliah', 'PAW')
            .field('pertemuan', '2')
            .attach('dokumen', Buffer.from('isi catatan'), { filename: 'catatan.txt', contentType: 'text/plain' });

        expect(res.status).toBe(201);
        expect(summarize).not.toHaveBeenCalled();
        const saved = create.mock.calls[0][0];
        expect(saved.nama_file_asli).toBe('catatan.txt');
        expect(saved.file_dokumen).toMatch(/^\/uploads\/docs\/dokumen-.+\.txt$/);
    });

    it('201 saat upload PDF: teks diekstrak lalu diringkas oleh service AI', async () => {
        const create = vi.spyOn(Materi, 'create').mockResolvedValue({});
        const summarize = vi.spyOn(geminiService, 'summarizeDocument').mockResolvedValue('### Ringkasan palsu');
        const res = await api
            .post('/api/materi')
            .field('judul', 'Slide Express')
            .field('mata_kuliah', 'PAW')
            .field('pertemuan', '3')
            .attach('dokumen', samplePdf, { contentType: 'application/pdf' });

        expect(res.status).toBe(201);
        expect(summarize).toHaveBeenCalledOnce();
        expect(summarize.mock.calls[0][0]).toContain('Materi uji');
        expect(create.mock.calls[0][0].ringkasan).toBe('### Ringkasan palsu');
    });

    it('500 jika layanan AI gagal saat upload PDF dan materi tidak disimpan', async () => {
        const create = vi.spyOn(Materi, 'create').mockResolvedValue({});
        vi.spyOn(geminiService, 'summarizeDocument').mockRejectedValue(new Error('AI timeout'));
        const res = await api
            .post('/api/materi')
            .field('judul', 'Slide')
            .field('mata_kuliah', 'PAW')
            .field('pertemuan', '3')
            .attach('dokumen', samplePdf, { contentType: 'application/pdf' });

        expect(res.status).toBe(500);
        expect(res.body).toEqual({ error: 'Terjadi kesalahan pada server.' });
        expect(create).not.toHaveBeenCalled();
    });

    it('menolak format file selain PDF/TXT (middleware upload)', async () => {
        const create = vi.spyOn(Materi, 'create').mockResolvedValue({});
        const res = await api
            .post('/api/materi')
            .field('judul', 'Gambar')
            .field('mata_kuliah', 'PAW')
            .field('pertemuan', '1')
            .attach('dokumen', Buffer.from('fake'), { filename: 'foto.png', contentType: 'image/png' });

        expect(res.status).toBe(400);
        expect(res.body.message).toBe('Format tidak didukung. Harap unggah dokumen PDF atau TXT!');
        expect(create).not.toHaveBeenCalled();
    });

    it('400 jika data tidak valid ditolak validasi server-side (database tidak disentuh)', async () => {
        const create = vi.spyOn(Materi, 'create').mockResolvedValue({});
        const res = await api.post('/api/materi').send({ ...materiValid, pertemuan: 0 });
        expect(res.status).toBe(400);
        expect(res.body.errors).toEqual([{ field: 'pertemuan', message: 'Pertemuan harus antara 1 dan 100.' }]);
        expect(create).not.toHaveBeenCalled();
    });
});

describe('PUT /api/materi/:id', () => {
    it('200 jika materi diperbarui', async () => {
        const update = vi.spyOn(Materi, 'update').mockResolvedValue([1]);
        const res = await api.put('/api/materi/1').send({ status: 'Sudah Dipelajari' });
        expect(res.status).toBe(200);
        expect(res.body).toEqual({ message: 'Materi diperbarui!' });
        // Kondisi where selalu memuat pemilik (user_id), jadi materi orang lain tidak bisa diubah.
        expect(update).toHaveBeenCalledWith({ status: 'Sudah Dipelajari' }, { where: { id: '1', user_id: 1 } });
    });

    it('404 jika id tidak ditemukan', async () => {
        vi.spyOn(Materi, 'update').mockResolvedValue([0]);
        const res = await api.put('/api/materi/999').send({ judul: 'x' });
        expect(res.status).toBe(404);
        expect(res.body).toEqual({ message: 'Materi tidak ditemukan!' });
    });

    it('200 saat edit dengan PDF baru: teks diekstrak lalu ringkasan diperbarui', async () => {
        const update = vi.spyOn(Materi, 'update').mockResolvedValue([1]);
        const summarize = vi.spyOn(geminiService, 'summarizeDocument').mockResolvedValue('### Ringkasan baru');
        const res = await api
            .put('/api/materi/1')
            .field('judul', 'Judul Baru')
            .attach('dokumen', samplePdf, { contentType: 'application/pdf' });

        expect(res.status).toBe(200);
        expect(summarize).toHaveBeenCalledOnce();
        expect(summarize.mock.calls[0][0]).toContain('Materi uji');
        const data = update.mock.calls[0][0];
        expect(data.ringkasan).toBe('### Ringkasan baru');
        expect(data.file_dokumen).toMatch(/^\/uploads\/docs\/dokumen-.+\.pdf$/);
    });

    it('200 saat edit dengan file TXT: AI tidak dipanggil', async () => {
        const update = vi.spyOn(Materi, 'update').mockResolvedValue([1]);
        const summarize = vi.spyOn(geminiService, 'summarizeDocument');
        const res = await api
            .put('/api/materi/1')
            .attach('dokumen', Buffer.from('catatan'), { filename: 'baru.txt', contentType: 'text/plain' });

        expect(res.status).toBe(200);
        expect(summarize).not.toHaveBeenCalled();
        expect(update.mock.calls[0][0].nama_file_asli).toBe('baru.txt');
    });

    it('500 jika AI gagal saat edit dengan PDF', async () => {
        vi.spyOn(Materi, 'update').mockResolvedValue([1]);
        vi.spyOn(geminiService, 'summarizeDocument').mockRejectedValue(new Error('AI timeout'));
        const res = await api
            .put('/api/materi/1')
            .attach('dokumen', samplePdf, { contentType: 'application/pdf' });

        expect(res.status).toBe(500);
        expect(res.body).toEqual({ error: 'Terjadi kesalahan pada server.' });
    });
});

describe('DELETE /api/materi/:id', () => {
    it('200 jika materi dihapus', async () => {
        vi.spyOn(Materi, 'destroy').mockResolvedValue(1);
        const res = await api.delete('/api/materi/1');
        expect(res.status).toBe(200);
        expect(res.body).toEqual({ message: 'Materi dihapus!' });
    });

    it('404 jika id tidak ditemukan', async () => {
        vi.spyOn(Materi, 'destroy').mockResolvedValue(0);
        const res = await api.delete('/api/materi/999');
        expect(res.status).toBe(404);
    });
});

describe('warna kartu lewat API', () => {
    it('POST 201 dengan warna valid (disimpan lewat transaksi)', async () => {
        const create = vi.spyOn(Materi, 'create').mockResolvedValue({});
        const res = await api.post('/api/materi').send({ ...materiValid, warna: 'arang' });
        expect(res.status).toBe(201);
        expect(create.mock.calls[0][0].warna).toBe('arang');
    });

    it('POST 400 untuk warna di luar daftar dan database tidak disentuh', async () => {
        const create = vi.spyOn(Materi, 'create').mockResolvedValue({});
        const res = await api.post('/api/materi').send({ ...materiValid, warna: 'merah-api' });
        expect(res.status).toBe(400);
        expect(res.body.errors.map(e => e.field)).toContain('warna');
        expect(create).not.toHaveBeenCalled();
    });

    it('PUT 200 saat hanya mengganti warna', async () => {
        vi.spyOn(Materi, 'update').mockResolvedValue([1]);
        vi.spyOn(Materi, 'findByPk').mockResolvedValue({ mata_kuliah: 'Basis Data', user_id: 1 });
        const res = await api.put('/api/materi/3').send({ warna: 'ungu' });
        expect(res.status).toBe(200);
    });

    it('PUT 400 untuk warna tidak valid', async () => {
        const update = vi.spyOn(Materi, 'update').mockResolvedValue([1]);
        const res = await api.put('/api/materi/3').send({ warna: 'x' });
        expect(res.status).toBe(400);
        expect(update).not.toHaveBeenCalled();
    });
});
