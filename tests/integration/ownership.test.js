import { describe, it, expect, vi, beforeAll } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { daftarMateri, materiValid } from '../fixtures/materi.js';
import { loginAgent } from '../fixtures/auth.js';

const nodeRequire = createRequire(import.meta.url);
const Materi = nodeRequire('../../models/materiModel');
const warnaService = nodeRequire('../../services/warna.service');

// Dua mahasiswa dan satu admin, masing-masing login lewat alur sungguhan.
// Mahasiswa 1 (id 1) adalah pemilik semua materi di fixtures.
let pemilik; let orangLain; let admin;
beforeAll(async () => {
    pemilik = await loginAgent('mahasiswa');
    orangLain = await loginAgent('lain');
    admin = await loginAgent('admin');
});

const materiMilik1 = { ...daftarMateri[0], user_id: 1 };
const dibatasi = (spy, indeks = 0) => spy.mock.calls[indeks][0].where.user_id;

describe('Materi hanya terlihat oleh pemiliknya', () => {
    it('daftar materi dibatasi pada user_id pengguna yang login (API)', async () => {
        const spy = vi.spyOn(Materi, 'findAll').mockResolvedValue([]);
        await orangLain.get('/api/materi');
        expect(dibatasi(spy)).toBe(2);
        await pemilik.get('/api/materi');
        expect(dibatasi(spy, 1)).toBe(1);
    });

    it('pencarian tetap dibatasi pemilik: kondisi user_id dan Op.or berjalan bersamaan', async () => {
        const spy = vi.spyOn(Materi, 'findAll').mockResolvedValue([]);
        await orangLain.get('/api/materi').query({ q: 'routing' });
        const { where } = spy.mock.calls[0][0];
        expect(where.user_id).toBe(2);
        expect(Object.getOwnPropertySymbols(where)).toHaveLength(1);
    });

    it('dashboard dibatasi pada pemilik', async () => {
        const spy = vi.spyOn(Materi, 'findAll').mockResolvedValue([]);
        await orangLain.get('/');
        expect(dibatasi(spy)).toBe(2);
    });

    it('GET /api/materi/:id milik orang lain dijawab 404, bukan 403 dan bukan datanya', async () => {
        vi.spyOn(Materi, 'findByPk').mockResolvedValue(materiMilik1);
        const res = await orangLain.get('/api/materi/1');
        expect(res.status).toBe(404);
        expect(JSON.stringify(res.body)).not.toContain('Routing');
        expect((await pemilik.get('/api/materi/1')).status).toBe(200);
    });

    it('materi lama tanpa pemilik (user_id null) tidak terlihat oleh mahasiswa mana pun', async () => {
        vi.spyOn(Materi, 'findByPk').mockResolvedValue({ ...materiMilik1, user_id: null });
        expect((await pemilik.get('/api/materi/1')).status).toBe(404);
        expect((await pemilik.get('/materi/1')).status).toBe(404);
    });

    it('halaman detail dan form edit milik orang lain: 404', async () => {
        vi.spyOn(Materi, 'findByPk').mockResolvedValue(materiMilik1);
        expect((await orangLain.get('/materi/1')).status).toBe(404);
        expect((await orangLain.get('/form').query({ id: '1' })).status).toBe(404);
        expect((await pemilik.get('/materi/1')).status).toBe(200);
        expect((await pemilik.get('/form').query({ id: '1' })).status).toBe(200);
    });

    it('admin juga tidak melihat materi lewat halaman biasa (memakai /admin/materi)', async () => {
        vi.spyOn(Materi, 'findByPk').mockResolvedValue(materiMilik1);
        expect((await admin.get('/api/materi/1')).status).toBe(404);
        expect((await admin.get('/materi/1')).status).toBe(404);
    });
});

describe('Mengubah dan menghapus hanya milik sendiri', () => {
    it('PUT: kondisi where memuat user_id; materi orang lain tidak terupdate -> 404', async () => {
        const update = vi.spyOn(Materi, 'update').mockResolvedValue([0]);
        const res = await orangLain.put('/api/materi/1').send({ judul: 'Dibajak' });
        expect(res.status).toBe(404);
        expect(update.mock.calls[0][1].where).toEqual({ id: '1', user_id: 2 });
    });

    it('PUT dengan warna: transaksi tidak menyamakan warna jika materi bukan miliknya', async () => {
        vi.spyOn(Materi, 'update').mockResolvedValue([0]);
        const res = await orangLain.put('/api/materi/1').send({ warna: 'merah-muda' });
        expect(res.status).toBe(404);
        expect(warnaService.setWarnaKursus).not.toHaveBeenCalled();
    });

    it('DELETE: kondisi where memuat user_id; materi orang lain tidak terhapus -> 404', async () => {
        const destroy = vi.spyOn(Materi, 'destroy').mockResolvedValue(0);
        const res = await orangLain.delete('/api/materi/1');
        expect(res.status).toBe(404);
        expect(destroy).toHaveBeenCalledWith({ where: { id: '1', user_id: 2 } });
    });

    it('POST: pemilik selalu pengguna yang login, user_id kiriman klien diabaikan', async () => {
        const create = vi.spyOn(Materi, 'create').mockResolvedValue({});
        const res = await orangLain.post('/api/materi').send({ ...materiValid, user_id: 1 });
        expect(res.status).toBe(201);
        expect(create.mock.calls[0][0].user_id).toBe(2);
    });

    it('PUT: user_id di body tidak bisa memindahkan materi ke pengguna lain', async () => {
        const update = vi.spyOn(Materi, 'update').mockResolvedValue([1]);
        await pemilik.put('/api/materi/1').send({ judul: 'Baru', user_id: 2 });
        expect(update.mock.calls[0][0]).toEqual({ judul: 'Baru' });
    });

    it('warna pada create dan update dibatasi pada materi milik pengguna yang sama', async () => {
        vi.spyOn(Materi, 'create').mockResolvedValue({});
        await orangLain.post('/api/materi').send({ ...materiValid, warna: 'ungu' });
        expect(warnaService.setWarnaKursus).toHaveBeenCalledWith('Pemrograman Web', 'ungu', 2, expect.anything());
        vi.spyOn(Materi, 'update').mockResolvedValue([1]);
        vi.spyOn(Materi, 'findByPk').mockResolvedValue({ mata_kuliah: 'Basis Data', user_id: 2 });
        await orangLain.put('/api/materi/3').send({ warna: 'biru' });
        expect(warnaService.setWarnaKursus).toHaveBeenLastCalledWith('Basis Data', 'biru', 2, expect.anything());
    });
});

describe('Akses file unggahan', () => {
    const uploadDir = path.join(__dirname, '../../public/uploads/docs');
    const nama = `dokumen-uji-akses-${Date.now()}.txt`;
    const berkas = path.join(uploadDir, nama);
    const url = `/uploads/docs/${nama}`;

    const siapkan = () => { fs.mkdirSync(uploadDir, { recursive: true }); fs.writeFileSync(berkas, 'isi rahasia milik pengguna 1'); };
    const bersihkan = () => fs.rmSync(berkas, { force: true });

    it('pemilik boleh mengunduh, orang lain 404, admin boleh', async () => {
        siapkan();
        try {
            vi.spyOn(Materi, 'findOne').mockResolvedValue({ id: 1, user_id: 1 });
            const milik = await pemilik.get(url);
            expect(milik.status).toBe(200);
            expect(milik.text).toBe('isi rahasia milik pengguna 1');

            const lain = await orangLain.get(url);
            expect(lain.status).toBe(404);
            expect(lain.text).not.toContain('rahasia');

            expect((await admin.get(url)).status).toBe(200);
        } finally {
            bersihkan();
        }
    });

    it('file yang tidak terhubung ke materi mana pun tidak disajikan ke mahasiswa', async () => {
        siapkan();
        try {
            vi.spyOn(Materi, 'findOne').mockResolvedValue(null);
            expect((await pemilik.get(url)).status).toBe(404);
        } finally {
            bersihkan();
        }
    });
});
