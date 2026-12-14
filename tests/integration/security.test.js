import { describe, it, expect, vi, afterAll, beforeAll } from 'vitest';
import request from 'supertest';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { Op } from 'sequelize';
import { materiValid } from '../fixtures/materi.js';
import { loginAgent } from '../fixtures/auth.js';

const nodeRequire = createRequire(import.meta.url);
const app = nodeRequire('../../app');
const Materi = nodeRequire('../../models/materiModel');

// "Browser" tiruan yang sudah login sebagai mahasiswa (id 1) lewat alur login sungguhan.
let api;
beforeAll(async () => { api = await loginAgent('mahasiswa'); });

const samplePdf = path.join(__dirname, '../fixtures/sample.pdf');
const uploadDir = path.join(__dirname, '../../public/uploads/docs');

// Folder upload dipakai bersama oleh test lain (mis. api-materi.test.js) yang bisa berjalan
// bersamaan, jadi test ini TIDAK membandingkan seluruh isi folder. Setiap file uji diberi
// penanda unik di dalam isinya, lalu diperiksa apakah ada file di disk yang memuat penanda itu.
const MARK = 'MARK-SECURITY-TEST';
const uniqueMarker = () => `${MARK}-${Date.now()}-${Math.random().toString(36).slice(2)}`;
const filesWith = (marker) => fs.readdirSync(uploadDir).filter((name) => {
    try { return fs.readFileSync(path.join(uploadDir, name)).includes(marker); } catch (_) { return false; }
});
const wait = (ms) => new Promise(r => setTimeout(r, ms));

// Hapus hanya file milik test ini (berpenanda), bukan file test lain.
afterAll(() => {
    fs.readdirSync(uploadDir).forEach((name) => {
        const file = path.join(uploadDir, name);
        try { if (fs.readFileSync(file).includes(MARK)) fs.rmSync(file, { force: true }); } catch (_) { /* abaikan */ }
    });
});

// ------------------------------------------------------------------
// 1. Validasi input server-side
// ------------------------------------------------------------------
describe('Validasi server-side: POST /api/materi', () => {
    const post = (body) => api.post('/api/materi').send(body);

    it('angka sangat besar -> 400 (bukan 500 error database) dan tidak disimpan', async () => {
        const create = vi.spyOn(Materi, 'create').mockResolvedValue({});
        const res = await post({ ...materiValid, pertemuan: '99999999999999999999' });
        expect(res.status).toBe(400);
        expect(res.body.errors[0].field).toBe('pertemuan');
        expect(JSON.stringify(res.body)).not.toMatch(/out of range|integer|postgres|sequelize/i);
        expect(create).not.toHaveBeenCalled();
    });

    it('satu field tidak diisi -> 400', async () => {
        const create = vi.spyOn(Materi, 'create').mockResolvedValue({});
        const { judul, ...tanpaJudul } = materiValid;
        const res = await post(tanpaJudul);
        expect(res.status).toBe(400);
        expect(res.body.errors).toEqual([{ field: 'judul', message: 'Judul wajib diisi.' }]);
        expect(create).not.toHaveBeenCalled();
    });

    it('tipe data salah (pertemuan = abc) -> 400', async () => {
        const create = vi.spyOn(Materi, 'create').mockResolvedValue({});
        const res = await post({ ...materiValid, pertemuan: 'abc' });
        expect(res.status).toBe(400);
        expect(res.body.errors[0].message).toBe('Pertemuan harus berupa bilangan bulat.');
        expect(create).not.toHaveBeenCalled();
    });

    it('body kosong -> 400 dengan tiga pesan kesalahan', async () => {
        const create = vi.spyOn(Materi, 'create').mockResolvedValue({});
        const res = await post({});
        expect(res.status).toBe(400);
        expect(res.body.errors).toHaveLength(3);
        expect(create).not.toHaveBeenCalled();
    });

    it('string kosong / spasi saja -> 400 (sebelumnya tersimpan ke database)', async () => {
        const create = vi.spyOn(Materi, 'create').mockResolvedValue({});
        const res = await post({ ...materiValid, judul: '', mata_kuliah: '   ' });
        expect(res.status).toBe(400);
        expect(create).not.toHaveBeenCalled();
    });

    it('status di luar daftar -> 400', async () => {
        const res = await post({ ...materiValid, status: 'Hacked' });
        expect(res.status).toBe(400);
        expect(res.body.errors[0].field).toBe('status');
    });

    it('JSON rusak -> 400 pesan umum (tanpa stack trace)', async () => {
        const res = await api.post('/api/materi').set('Content-Type', 'application/json').send('{"judul": ');
        expect(res.status).toBe(400);
        expect(res.body).toEqual({ success: false, message: 'Format JSON tidak valid.' });
        expect(JSON.stringify(res.body)).not.toMatch(/\\n\s+at |node_modules|SyntaxError/);
    });

    it('PUT juga divalidasi (pertemuan 0 -> 400, update tidak dipanggil)', async () => {
        const update = vi.spyOn(Materi, 'update').mockResolvedValue([1]);
        const res = await api.put('/api/materi/1').send({ pertemuan: 0 });
        expect(res.status).toBe(400);
        expect(update).not.toHaveBeenCalled();
    });
});

// ------------------------------------------------------------------
// 2. Sanitasi input & mass assignment
// ------------------------------------------------------------------
describe('Sanitasi input', () => {
    it('trim spasi awal/akhir dan membuang markup HTML sebelum disimpan', async () => {
        const create = vi.spyOn(Materi, 'create').mockResolvedValue({});
        const res = await api.post('/api/materi').send({
            ...materiValid, judul: '  Rizki Ramadan  ', mata_kuliah: '<b>tes</b>'
        });
        expect(res.status).toBe(201);
        expect(create).toHaveBeenCalledWith(expect.objectContaining({ judul: 'Rizki Ramadan', mata_kuliah: 'tes' }));
    });

    it('<script> dibuang beserta isinya', async () => {
        const create = vi.spyOn(Materi, 'create').mockResolvedValue({});
        await api.post('/api/materi').send({
            ...materiValid, judul: "<script>alert('XSS dari ' + document.cookie)</script>Judul Aman"
        });
        expect(create.mock.calls[0][0].judul).toBe('Judul Aman');
    });

    it('field di luar whitelist (id, ringkasan, file_dokumen) diabaikan (mass assignment)', async () => {
        const create = vi.spyOn(Materi, 'create').mockResolvedValue({});
        await api.post('/api/materi').send({
            ...materiValid,
            id: 9999,
            ringkasan: '<img src=x onerror=alert(2)>',
            file_dokumen: 'javascript:alert(1)',
            nama_file_asli: 'klik-saya.pdf'
        });
        const saved = create.mock.calls[0][0];
        expect(saved).not.toHaveProperty('id');
        expect(saved).not.toHaveProperty('ringkasan');
        expect(saved).not.toHaveProperty('file_dokumen');
        expect(saved).not.toHaveProperty('nama_file_asli');
    });
});

// ------------------------------------------------------------------
// 3. Upload aman
// ------------------------------------------------------------------
describe('Keamanan upload file', () => {
    const upload = (buffer, filename, contentType) => api
        .post('/api/materi')
        .field('judul', 'Upload').field('mata_kuliah', 'MK').field('pertemuan', '1')
        .attach('dokumen', buffer, { filename, contentType });

    it('file HTML yang menyamar sebagai text/plain ditolak dan tidak tersimpan', async () => {
        const create = vi.spyOn(Materi, 'create').mockResolvedValue({});
        const marker = uniqueMarker();
        const res = await upload(Buffer.from(`<script>alert(document.cookie)</script>${marker}`), 'evil.html', 'text/plain');
        expect(res.status).toBe(400);
        expect(create).not.toHaveBeenCalled();
        await wait(150);
        expect(filesWith(marker)).toEqual([]);
    });

    it('HTML dengan mimetype application/pdf ditolak (ekstensi tidak cocok)', async () => {
        const marker = uniqueMarker();
        const res = await upload(Buffer.from(`<h1>x</h1>${marker}`), 'evil.html', 'application/pdf');
        expect(res.status).toBe(400);
        await wait(150);
        expect(filesWith(marker)).toEqual([]);
    });

    it('SVG ditolak', async () => {
        const res = await upload(Buffer.from('<svg onload=alert(1)/>'), 'x.svg', 'image/svg+xml');
        expect(res.status).toBe(400);
    });

    it('file ber-ekstensi .pdf tetapi isinya bukan PDF ditolak dan file dihapus dari disk', async () => {
        const create = vi.spyOn(Materi, 'create').mockResolvedValue({});
        const marker = uniqueMarker();
        const res = await upload(Buffer.from(`<html><script>alert(1)</script></html>${marker}`), 'palsu.pdf', 'application/pdf');
        expect(res.status).toBe(400);
        expect(res.body.errors[0].field).toBe('dokumen');
        expect(create).not.toHaveBeenCalled();
        await wait(150);
        expect(filesWith(marker)).toEqual([]);
    });

    it('data form tidak valid + file valid: file yang sudah diunggah dibersihkan dari disk', async () => {
        // PDF valid (sample.pdf) + penanda unik di akhir file agar bisa dilacak di disk.
        const marker = uniqueMarker();
        const pdf = Buffer.concat([fs.readFileSync(samplePdf), Buffer.from(`\n%${marker}\n`)]);
        const res = await api.post('/api/materi')
            .field('judul', 'x').field('mata_kuliah', 'MK').field('pertemuan', '999')
            .attach('dokumen', pdf, { filename: 'materi.pdf', contentType: 'application/pdf' });
        expect(res.status).toBe(400);
        await wait(150);
        expect(filesWith(marker)).toEqual([]);
    });

    it('file lebih dari 10 MB ditolak dengan 400', async () => {
        const big = Buffer.alloc(10 * 1024 * 1024 + 1024, 'a');
        const res = await upload(big, 'besar.txt', 'text/plain');
        expect(res.status).toBe(400);
        expect(res.body.message).toContain('10 MB');
    });

    it('nama file tersimpan memakai ekstensi dari whitelist, bukan dari klien', async () => {
        const create = vi.spyOn(Materi, 'create').mockResolvedValue({});
        const marker = uniqueMarker();
        const res = await upload(Buffer.from(`catatan ${marker}`), 'catatan.TXT', 'text/plain');
        expect(res.status).toBe(201);
        expect(create.mock.calls[0][0].file_dokumen).toMatch(/^\/uploads\/docs\/dokumen-[\d-]+\.txt$/);
        // Kontrol positif: file yang diterima memang ditemukan lewat penanda (membuktikan pengecekan tidak kosong).
        expect(filesWith(marker)).toHaveLength(1);
    });

    it('sisa file berekstensi lain (mis. .html) di folder upload tidak pernah disajikan', async () => {
        const legacy = path.join(uploadDir, 'legacy-uji-keamanan.html');
        fs.writeFileSync(legacy, '<script>alert(1)</script>');
        try {
            const res = await api.get('/uploads/docs/legacy-uji-keamanan.html');
            expect(res.status).toBe(404);
            expect(res.text).not.toContain('<script>');
            expect(res.headers['x-content-type-options']).toBe('nosniff');
        } finally {
            fs.rmSync(legacy, { force: true });
        }
    });
});

// ------------------------------------------------------------------
// 4. SQL Injection
// ------------------------------------------------------------------
describe('SQL Injection', () => {
    const payload = "' OR '1'='1";

    it('API pencarian: payload dikirim sebagai nilai pola LIKE, bukan potongan SQL', async () => {
        const spy = vi.spyOn(Materi, 'findAll').mockResolvedValue([]);
        const res = await api.get('/api/materi').query({ q: payload });
        expect(res.status).toBe(200);
        expect(res.body).toEqual([]);
        const { where } = spy.mock.calls[0][0];
        expect(where[Op.or][0].judul[Op.iLike]).toBe(`%${payload}%`);
        expect(where[Op.or][1].mata_kuliah[Op.iLike]).toBe(`%${payload}%`);
    });

    it('dashboard pencarian: payload tidak mengubah kondisi query dan tidak menampilkan data', async () => {
        const spy = vi.spyOn(Materi, 'findAll').mockResolvedValue([]);
        const res = await api.get('/').query({ q: payload });
        expect(res.status).toBe(200);
        expect(res.text).toContain('Tidak ada materi yang cocok');
        expect(spy.mock.calls[0][0].where[Op.or][0].judul[Op.iLike]).toBe(`%${payload}%`);
    });

    it('parameter q berupa array/objek diabaikan (tidak jadi operator query)', async () => {
        const spy = vi.spyOn(Materi, 'findAll').mockResolvedValue([]);
        await api.get('/api/materi?q[$ne]=1&q[]=a');
        // Hanya kondisi pemilik yang tersisa: q berbentuk array/objek diabaikan, tidak menjadi operator query.
        expect(spy.mock.calls[0][0].where).toEqual({ user_id: 1 });
    });

    it.each([
        "/api/materi/1%27%20OR%20%271%27=%271",
        '/api/materi/1%20OR%201=1',
        '/api/materi/1;DROP%20TABLE%20materi'
    ])('id berisi SQL (%s) -> 400 sebelum menyentuh database', async (url) => {
        const find = vi.spyOn(Materi, 'findByPk').mockResolvedValue(null);
        const res = await api.get(url);
        expect(res.status).toBe(400);
        expect(res.body.message).toBe('ID materi tidak valid.');
        expect(find).not.toHaveBeenCalled();
    });

    it('halaman detail/form dengan id berisi SQL -> 404 tanpa query', async () => {
        const find = vi.spyOn(Materi, 'findByPk').mockResolvedValue(null);
        const a = await api.get('/materi/1%27%20OR%20%271%27=%271');
        const b = await api.get('/form').query({ id: payload });
        const c = await api.get('/form?id=1&id=2'); // id ganda -> array
        expect([a.status, b.status, c.status]).toEqual([404, 404, 404]);
        expect(find).not.toHaveBeenCalled();
    });
});

// ------------------------------------------------------------------
// 5. HTML escaping & XSS
// ------------------------------------------------------------------
describe('HTML escaping & XSS pada halaman', () => {
    const evil = {
        id: 1, user_id: 1, judul: "<script>alert('XSS dari ' + document.cookie)</script>",
        mata_kuliah: '<img src=x onerror=alert(1)>', pertemuan: 1, status: 'Belum dipelajari',
        file_dokumen: null, nama_file_asli: null,
        ringkasan: '### Hai <img src=x onerror=alert(2)>\n- **tebal** <script>alert(3)</script>',
        updatedAt: new Date()
    };

    it('dashboard: input pengguna di-escape (<%= %>), tidak menjadi elemen HTML', async () => {
        vi.spyOn(Materi, 'findAll').mockResolvedValue([evil]);
        const res = await api.get('/');
        expect(res.text).toContain('&lt;script&gt;alert(&#39;XSS dari &#39; + document.cookie)&lt;/script&gt;');
        expect(res.text).toContain('&lt;img src=x onerror=alert(1)&gt;');
        expect(res.text).not.toContain('<img src=x');
        expect(res.text).not.toContain("<script>alert('XSS");
    });

    it('kata kunci pencarian yang dipantulkan kembali di-escape', async () => {
        vi.spyOn(Materi, 'findAll').mockResolvedValue([]);
        const res = await api.get('/').query({ q: '<script>alert(1)</script>' });
        expect(res.text).toContain('&lt;script&gt;alert(1)&lt;/script&gt;');
        expect(res.text).not.toContain('<script>alert(1)</script>');
    });

    it('detail: ringkasan (termasuk keluaran AI) disimpan sebagai teks ter-escape, bukan HTML', async () => {
        vi.spyOn(Materi, 'findByPk').mockResolvedValue(evil);
        const res = await api.get('/materi/1');
        expect(res.status).toBe(200);
        expect(res.text).not.toContain('<img src=x');
        expect(res.text).not.toContain('<script>alert(3)');
        expect(res.text).toContain('&lt;img src=x onerror=alert(2)&gt;');
    });

    it('form edit: nilai di dalam atribut value ter-escape', async () => {
        vi.spyOn(Materi, 'findByPk').mockResolvedValue({ ...evil, judul: '"><script>alert(1)</script>' });
        const res = await api.get('/form').query({ id: '1' });
        expect(res.text).not.toContain('"><script>alert(1)</script>');
        expect(res.text).toContain('&#34;&gt;&lt;script&gt;');
    });
});

// ------------------------------------------------------------------
// 6. Header keamanan / CSP
// ------------------------------------------------------------------
describe('Content Security Policy & header keamanan', () => {
    it('halaman mengirim CSP berbasis nonce, nosniff, X-Frame-Options; tanpa X-Powered-By', async () => {
        vi.spyOn(Materi, 'findAll').mockResolvedValue([]);
        const res = await api.get('/');
        const csp = res.headers['content-security-policy'];
        expect(csp).toMatch(/script-src 'self' 'nonce-[\w+/=]+'/);
        expect(csp).not.toContain('unsafe-inline');
        expect(csp).not.toContain('unsafe-eval');
        expect(res.headers['x-content-type-options']).toBe('nosniff');
        expect(res.headers['x-frame-options']).toBe('DENY');
        expect(res.headers['x-powered-by']).toBeUndefined();
    });

    it('nonce pada header sama dengan nonce pada <script> inline dan berubah tiap request', async () => {
        vi.spyOn(Materi, 'findAll').mockResolvedValue([]);
        const r1 = await api.get('/');
        const r2 = await api.get('/');
        const nonce = (r) => /'nonce-([^']+)'/.exec(r.headers['content-security-policy'])[1];
        expect(r1.text).toContain(`<script nonce="${nonce(r1)}">`);
        expect(nonce(r1)).not.toBe(nonce(r2));
    });

    it('view tidak lagi memakai atribut event inline (onclick=, onerror=, dll.)', async () => {
        vi.spyOn(Materi, 'findAll').mockResolvedValue([
            { id: 1, judul: 'a', mata_kuliah: 'b', pertemuan: 1, status: 'Belum dipelajari', file_dokumen: '/uploads/docs/a.pdf', nama_file_asli: 'a.pdf', ringkasan: 'x' }
        ]);
        vi.spyOn(Materi, 'findByPk').mockResolvedValue({ id: 1, user_id: 1, judul: 'a', mata_kuliah: 'b', pertemuan: 1, status: 'Belum dipelajari', file_dokumen: '/uploads/docs/a.pdf', ringkasan: 'x', updatedAt: new Date() });
        const pages = [await api.get('/'), await api.get('/form'), await api.get('/materi/1')];
        pages.forEach(p => expect(p.text).not.toMatch(/\son[a-z]+\s*=/i));
    });
});

describe('Validasi input chat', () => {
    it('message non-string (angka/array/objek) -> 400, bukan error server', async () => {
        const express = nodeRequire('express');
        const chatRoutes = nodeRequire('../../routes/chatRoutes');
        const chatApp = express();
        chatApp.use(express.json());
        chatApp.use('/api', chatRoutes);
        for (const message of [123, ['a'], { a: 1 }, null]) {
            const res = await request(chatApp).post('/api/chat').send({ message });
            expect(res.status).toBe(400);
        }
    });
});
