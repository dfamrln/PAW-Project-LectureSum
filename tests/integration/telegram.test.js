import { describe, it, expect, vi, beforeAll, beforeEach, afterEach, afterAll } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import request from 'supertest';
import { createRequire } from 'node:module';
import { materiValid } from '../fixtures/materi.js';
import { loginAgent, ambilToken } from '../fixtures/auth.js';

const nodeRequire = createRequire(import.meta.url);
const app = nodeRequire('../../app');
const Materi = nodeRequire('../../models/materiModel');
const User = nodeRequire('../../models/userModel');
const geminiService = nodeRequire('../../services/gemini.service');
const telegram = nodeRequire('../../services/telegram.service');

const samplePdf = path.join(__dirname, '../fixtures/sample.pdf');
const uploadDir = path.join(__dirname, '../../public/uploads/docs');

let api;
beforeAll(async () => { api = await loginAgent('mahasiswa'); });

let sebelum = [];
beforeAll(() => { sebelum = fs.readdirSync(uploadDir); });
afterAll(() => {
    fs.readdirSync(uploadDir).filter((f) => !sebelum.includes(f)).forEach((f) => fs.rmSync(path.join(uploadDir, f), { force: true }));
});

const jawabOk = { ok: true, status: 200, json: async () => ({ ok: true, result: { message_id: 1 } }) };
let kirim; // fetch palsu: semua pemanggilan ke Telegram tertangkap di sini

beforeEach(() => {
    process.env.TELEGRAM_BOT_TOKEN = '123:token-tes';
    process.env.TELEGRAM_CHAT_ID = '555';
    kirim = vi.fn().mockResolvedValue(jawabOk);
    vi.stubGlobal('fetch', (url, ...sisa) => kirim(url, ...sisa));
});
afterEach(() => {
    vi.unstubAllGlobals();
    delete process.env.TELEGRAM_BOT_TOKEN;
    delete process.env.TELEGRAM_CHAT_ID;
});

// Notifikasi dikirim tanpa ditunggu, jadi tes menunggu sampai fetch palsu terpanggil.
const teksTerkirim = async (indeks = 0) => {
    await vi.waitFor(() => expect(kirim.mock.calls.length).toBeGreaterThan(indeks));
    return JSON.parse(kirim.mock.calls[indeks][1].body).text;
};

const kirimMateri = () => api.post('/api/materi').send(materiValid);

describe('Notifikasi: materi baru', () => {
    it('materi tersimpan: admin menerima notifikasi yang memuat data materi dan pengguna', async () => {
        vi.spyOn(Materi, 'create').mockResolvedValue({ id: 1 });

        const res = await kirimMateri();

        expect(res.status).toBe(201);
        const teks = await teksTerkirim();
        expect(teks).toMatch(/^MATERI BARU/);
        expect(teks).toContain('Pengguna: Mahasiswa Satu (satu@kampus.test)');
        expect(teks).toContain(`Judul: ${materiValid.judul}`);
        expect(teks).toContain(`Mata kuliah: ${materiValid.mata_kuliah}`);
        expect(teks).toContain('Status: Berhasil disimpan');
        expect(JSON.parse(kirim.mock.calls[0][1].body).chat_id).toBe('555');
        expect(kirim.mock.calls[0][0]).toContain('/bot123:token-tes/sendMessage');
    });

    it('PDF dengan ringkasan AI: notifikasi menyebut dokumen PDF dan ringkasan ada', async () => {
        vi.spyOn(geminiService, 'summarizeDocument').mockResolvedValue('### Ringkasan');
        vi.spyOn(Materi, 'create').mockResolvedValue({ id: 1 });

        const res = await api.post('/api/materi')
            .field('judul', materiValid.judul).field('mata_kuliah', materiValid.mata_kuliah).field('pertemuan', '3')
            .attach('dokumen', samplePdf);

        expect(res.status).toBe(201);
        const teks = await teksTerkirim();
        expect(teks).toContain('Dokumen: PDF');
        expect(teks).toContain('Ringkasan AI: Ada');
    });

    it('Telegram error (400): materi TETAP tersimpan dan pengguna tetap menerima 201', async () => {
        kirim.mockResolvedValue({ ok: false, status: 400, json: async () => ({ ok: false, error_code: 400, description: 'chat not found' }) });
        const create = vi.spyOn(Materi, 'create').mockResolvedValue({ id: 1 });

        const res = await kirimMateri();

        expect(res.status).toBe(201);
        expect(res.body).toEqual({ message: 'Materi ditambahkan!' });
        expect(create).toHaveBeenCalledTimes(1);
        await vi.waitFor(() => expect(console.error.mock.calls.flat().join(' ')).toContain('Notifikasi gagal dikirim (TELEGRAM_API)'));
    });

    it('jaringan ke Telegram putus: tetap 201', async () => {
        kirim.mockRejectedValue(new Error('ECONNREFUSED'));
        vi.spyOn(Materi, 'create').mockResolvedValue({ id: 1 });
        const res = await kirimMateri();
        expect(res.status).toBe(201);
    });

    it('Telegram menggantung (tidak pernah menjawab): permintaan pengguna tidak ikut menunggu', async () => {
        kirim.mockImplementation(() => new Promise(() => {}));
        vi.spyOn(Materi, 'create').mockResolvedValue({ id: 1 });
        const res = await kirimMateri();
        expect(res.status).toBe(201);
    });

    it('Telegram belum dikonfigurasi: aplikasi berjalan normal tanpa memanggil Telegram', async () => {
        delete process.env.TELEGRAM_BOT_TOKEN;
        delete process.env.TELEGRAM_CHAT_ID;
        vi.spyOn(Materi, 'create').mockResolvedValue({ id: 1 });
        const res = await kirimMateri();
        expect(res.status).toBe(201);
        expect(kirim).not.toHaveBeenCalled();
    });

    it('simpan ke database gagal (500): TIDAK ada notifikasi karena proses belum berhasil', async () => {
        vi.spyOn(Materi, 'create').mockRejectedValue(new Error('DB down'));
        const res = await kirimMateri();
        expect(res.status).toBe(500);
        await new Promise((r) => setTimeout(r, 30));
        expect(kirim).not.toHaveBeenCalled();
    });

    it('validasi gagal (400): TIDAK ada notifikasi', async () => {
        const res = await api.post('/api/materi').send({ judul: '' });
        expect(res.status).toBe(400);
        await new Promise((r) => setTimeout(r, 30));
        expect(kirim).not.toHaveBeenCalled();
    });

    it('ringkasan AI gagal (kuota): materi tidak disimpan dan TIDAK ada notifikasi', async () => {
        const { AiError } = geminiService;
        vi.spyOn(geminiService, 'summarizeDocument').mockRejectedValue(new AiError('AI_QUOTA', 'Kuota habis.', 429));
        const create = vi.spyOn(Materi, 'create');

        const res = await api.post('/api/materi')
            .field('judul', materiValid.judul).field('mata_kuliah', materiValid.mata_kuliah).field('pertemuan', '3')
            .attach('dokumen', samplePdf);

        expect(res.status).toBe(429);
        expect(create).not.toHaveBeenCalled();
        await new Promise((r) => setTimeout(r, 30));
        expect(kirim).not.toHaveBeenCalled();
    });

    it('judul berisi markup tidak diproses sebagai format Telegram (teks polos)', async () => {
        vi.spyOn(Materi, 'create').mockResolvedValue({ id: 1 });
        await api.post('/api/materi').send({ ...materiValid, judul: '*tebal* <b>x</b>' });
        await teksTerkirim();
        expect(JSON.parse(kirim.mock.calls[0][1].body).parse_mode).toBeUndefined();
    });
});

describe('Notifikasi: pendaftaran akun baru', () => {
    const daftar = async () => {
        const agent = request.agent(app);
        const halaman = await agent.get('/register');
        return agent.post('/register').type('form').send({
            nama: 'Dewi Amelia', email: 'dewi@kampus.id', password: 'rahasia-123', konfirmasi: 'rahasia-123', _csrf: ambilToken(halaman.text)
        });
    };

    it('akun dibuat: admin menerima notifikasi pendaftaran', async () => {
        vi.spyOn(User, 'findOne').mockResolvedValue(null);
        vi.spyOn(User, 'create').mockResolvedValue({ id: 5, nama: 'Dewi Amelia', email: 'dewi@kampus.id', role: 'mahasiswa' });

        const res = await daftar();

        expect(res.status).toBe(302);
        const teks = await teksTerkirim();
        expect(teks).toMatch(/^PENDAFTARAN BARU/);
        expect(teks).toContain('Nama: Dewi Amelia');
        expect(teks).toContain('Email: dewi@kampus.id');
    });

    it('Telegram gagal: pendaftaran tetap berhasil (diarahkan ke /login)', async () => {
        kirim.mockRejectedValue(new Error('offline'));
        vi.spyOn(User, 'findOne').mockResolvedValue(null);
        vi.spyOn(User, 'create').mockResolvedValue({ id: 5, nama: 'Dewi Amelia', email: 'dewi@kampus.id', role: 'mahasiswa' });
        const res = await daftar();
        expect(res.status).toBe(302);
        expect(res.headers.location).toBe('/login');
    });

    it('email sudah terpakai (409): TIDAK ada notifikasi', async () => {
        vi.spyOn(User, 'findOne').mockResolvedValue({ id: 3 });
        const create = vi.spyOn(User, 'create');
        const res = await daftar();
        expect(res.status).toBe(409);
        expect(create).not.toHaveBeenCalled();
        await new Promise((r) => setTimeout(r, 30));
        expect(kirim).not.toHaveBeenCalled();
    });
});

describe('Token tidak bocor', () => {
    it('token bot tidak muncul di respons ke pengguna maupun di log', async () => {
        kirim.mockRejectedValue(new Error('gagal https://api.telegram.org/bot123:token-tes/sendMessage'));
        vi.spyOn(Materi, 'create').mockResolvedValue({ id: 1 });
        const res = await kirimMateri();
        await vi.waitFor(() => expect(console.error).toHaveBeenCalled());
        expect(JSON.stringify(res.body) + JSON.stringify(res.headers)).not.toContain('token-tes');
        expect(console.error.mock.calls.flat().join(' ')).not.toContain('token-tes');
        expect(console.log.mock.calls.flat().join(' ')).not.toContain('token-tes');
    });

    it('sembunyikanToken tersedia untuk pesan error', () => {
        expect(telegram.sembunyikanToken('x123:token-tesy', '123:token-tes')).toBe('x[token]y');
    });
});
