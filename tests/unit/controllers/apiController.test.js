import { describe, it, expect, vi, beforeEach } from 'vitest';
import { createRequire } from 'node:module';
import { createMockRes, daftarMateri, materiValid } from '../../fixtures/materi.js';
const nodeRequire = createRequire(import.meta.url);
const Materi = nodeRequire('../../../models/materiModel');
const geminiService = nodeRequire('../../../services/gemini.service');
const api = nodeRequire('../../../controllers/apiController');

let res;
beforeEach(() => { res = createMockRes(); });

describe('apiController.getStatus', () => {
    it('mengembalikan status success', () => {
        api.getStatus({}, res);
        expect(res.json).toHaveBeenCalledWith({ status: 'success', message: 'API berjalan baik.' });
    });
});

describe('apiController.getMateri', () => {
    it('mengembalikan semua materi (urut createdAt DESC)', async () => {
        const spy = vi.spyOn(Materi, 'findAll').mockResolvedValue(daftarMateri);
        await api.getMateri({}, res);
        expect(spy).toHaveBeenCalledWith({ order: [['createdAt', 'DESC']] });
        expect(res.json).toHaveBeenCalledWith(daftarMateri);
    });

    it('mengembalikan 500 saat database error', async () => {
        vi.spyOn(Materi, 'findAll').mockRejectedValue(new Error('DB down'));
        await api.getMateri({}, res);
        expect(res.status).toHaveBeenCalledWith(500);
        // Pesan error database tidak boleh bocor ke klien.
        expect(res.json).toHaveBeenCalledWith({ error: 'Terjadi kesalahan pada server.' });
    });
});

describe('apiController.getMateriById', () => {
    it('mengembalikan materi jika ditemukan', async () => {
        vi.spyOn(Materi, 'findByPk').mockResolvedValue(daftarMateri[0]);
        await api.getMateriById({ params: { id: '1' } }, res);
        expect(res.json).toHaveBeenCalledWith(daftarMateri[0]);
    });

    it('mengembalikan 404 jika tidak ditemukan', async () => {
        vi.spyOn(Materi, 'findByPk').mockResolvedValue(null);
        await api.getMateriById({ params: { id: '99' } }, res);
        expect(res.status).toHaveBeenCalledWith(404);
        expect(res.json).toHaveBeenCalledWith({ message: 'Materi tidak ditemukan!' });
    });

    it('mengembalikan 500 saat database error', async () => {
        vi.spyOn(Materi, 'findByPk').mockRejectedValue(new Error('boom'));
        await api.getMateriById({ params: { id: '1' } }, res);
        expect(res.status).toHaveBeenCalledWith(500);
    });
});

describe('apiController.createMateri', () => {
    it('menyimpan materi tanpa file dan membalas 201', async () => {
        const create = vi.spyOn(Materi, 'create').mockResolvedValue({});
        await api.createMateri({ body: materiValid }, res);
        expect(create).toHaveBeenCalledWith(materiValid);
        expect(res.status).toHaveBeenCalledWith(201);
        expect(res.json).toHaveBeenCalledWith({ message: 'Materi ditambahkan!' });
    });

    it('menyimpan path & nama asli file TXT tanpa memanggil AI', async () => {
        const create = vi.spyOn(Materi, 'create').mockResolvedValue({});
        const summarize = vi.spyOn(geminiService, 'summarizeDocument');
        const file = { filename: 'dokumen-1.txt', originalname: 'catatan.txt', mimetype: 'text/plain', path: '/tmp/x' };
        await api.createMateri({ body: materiValid, file }, res);
        expect(summarize).not.toHaveBeenCalled();
        expect(create).toHaveBeenCalledWith({
            ...materiValid,
            file_dokumen: '/uploads/docs/dokumen-1.txt',
            nama_file_asli: 'catatan.txt'
        });
        expect(res.status).toHaveBeenCalledWith(201);
    });

    it('mengembalikan 500 jika Materi.create gagal', async () => {
        vi.spyOn(Materi, 'create').mockRejectedValue(new Error('validation error'));
        await api.createMateri({ body: materiValid }, res);
        expect(res.status).toHaveBeenCalledWith(500);
        expect(res.json).toHaveBeenCalledWith({ error: 'Terjadi kesalahan pada server.' });
    });
});

describe('apiController.updateMateri', () => {
    it('membalas "Materi diperbarui!" jika ada baris yang terupdate', async () => {
        const update = vi.spyOn(Materi, 'update').mockResolvedValue([1]);
        await api.updateMateri({ params: { id: '1' }, body: { judul: 'Baru' } }, res);
        expect(update).toHaveBeenCalledWith({ judul: 'Baru' }, { where: { id: '1' } });
        expect(res.json).toHaveBeenCalledWith({ message: 'Materi diperbarui!' });
    });

    it('mengembalikan 404 jika tidak ada baris yang terupdate', async () => {
        vi.spyOn(Materi, 'update').mockResolvedValue([0]);
        await api.updateMateri({ params: { id: '99' }, body: {} }, res);
        expect(res.status).toHaveBeenCalledWith(404);
    });

    it('mengembalikan 500 saat error', async () => {
        vi.spyOn(Materi, 'update').mockRejectedValue(new Error('x'));
        await api.updateMateri({ params: { id: '1' }, body: {} }, res);
        expect(res.status).toHaveBeenCalledWith(500);
    });
});

describe('apiController.deleteMateri', () => {
    it('membalas "Materi dihapus!" jika berhasil', async () => {
        const destroy = vi.spyOn(Materi, 'destroy').mockResolvedValue(1);
        await api.deleteMateri({ params: { id: '1' } }, res);
        expect(destroy).toHaveBeenCalledWith({ where: { id: '1' } });
        expect(res.json).toHaveBeenCalledWith({ message: 'Materi dihapus!' });
    });

    it('mengembalikan 404 jika id tidak ada', async () => {
        vi.spyOn(Materi, 'destroy').mockResolvedValue(0);
        await api.deleteMateri({ params: { id: '99' } }, res);
        expect(res.status).toHaveBeenCalledWith(404);
    });

    it('mengembalikan 500 saat error', async () => {
        vi.spyOn(Materi, 'destroy').mockRejectedValue(new Error('x'));
        await api.deleteMateri({ params: { id: '1' } }, res);
        expect(res.status).toHaveBeenCalledWith(500);
    });
});
