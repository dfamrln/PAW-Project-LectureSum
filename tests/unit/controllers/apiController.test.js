import { describe, it, expect, vi, beforeEach } from 'vitest';
import { createRequire } from 'node:module';
import { createMockRes, daftarMateri, materiValid } from '../../fixtures/materi.js';
const nodeRequire = createRequire(import.meta.url);
const Materi = nodeRequire('../../../models/materiModel');
const geminiService = nodeRequire('../../../services/gemini.service');
const api = nodeRequire('../../../controllers/apiController');
const warnaService = nodeRequire('../../../services/warna.service');
const sequelize = nodeRequire('../../../config/appConfig');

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
        await api.getMateri({ user: { id: 1, role: 'mahasiswa' } }, res);
        // Hanya materi milik pengguna yang login (user_id), diurutkan terbaru dulu.
        expect(spy).toHaveBeenCalledWith({ where: { user_id: 1 }, order: [['createdAt', 'DESC']] });
        expect(res.json).toHaveBeenCalledWith(daftarMateri);
    });

    it('mengembalikan 500 saat database error', async () => {
        vi.spyOn(Materi, 'findAll').mockRejectedValue(new Error('DB down'));
        await api.getMateri({ user: { id: 1, role: 'mahasiswa' } }, res);
        expect(res.status).toHaveBeenCalledWith(500);
        // Pesan error database tidak boleh bocor ke klien.
        expect(res.json).toHaveBeenCalledWith({ error: 'Terjadi kesalahan pada server.' });
    });
});

describe('apiController.getMateriById', () => {
    it('mengembalikan materi jika ditemukan', async () => {
        vi.spyOn(Materi, 'findByPk').mockResolvedValue(daftarMateri[0]);
        await api.getMateriById({ user: { id: 1, role: 'mahasiswa' }, params: { id: '1' } }, res);
        expect(res.json).toHaveBeenCalledWith(daftarMateri[0]);
    });

    it('mengembalikan 404 jika tidak ditemukan', async () => {
        vi.spyOn(Materi, 'findByPk').mockResolvedValue(null);
        await api.getMateriById({ user: { id: 1, role: 'mahasiswa' }, params: { id: '99' } }, res);
        expect(res.status).toHaveBeenCalledWith(404);
        expect(res.json).toHaveBeenCalledWith({ message: 'Materi tidak ditemukan!' });
    });

    it('mengembalikan 500 saat database error', async () => {
        vi.spyOn(Materi, 'findByPk').mockRejectedValue(new Error('boom'));
        await api.getMateriById({ user: { id: 1, role: 'mahasiswa' }, params: { id: '1' } }, res);
        expect(res.status).toHaveBeenCalledWith(500);
    });
});

describe('apiController.createMateri', () => {
    it('menyimpan materi tanpa file dan membalas 201', async () => {
        const create = vi.spyOn(Materi, 'create').mockResolvedValue({});
        await api.createMateri({ user: { id: 1, role: 'mahasiswa' }, body: materiValid }, res);
        expect(create).toHaveBeenCalledWith({ ...materiValid, user_id: 1 });
        expect(res.status).toHaveBeenCalledWith(201);
        expect(res.json).toHaveBeenCalledWith({ message: 'Materi ditambahkan!' });
    });

    it('menyimpan path & nama asli file TXT tanpa memanggil AI', async () => {
        const create = vi.spyOn(Materi, 'create').mockResolvedValue({});
        const summarize = vi.spyOn(geminiService, 'summarizeDocument');
        const file = { filename: 'dokumen-1.txt', originalname: 'catatan.txt', mimetype: 'text/plain', path: '/tmp/x' };
        await api.createMateri({ user: { id: 1, role: 'mahasiswa' }, body: materiValid, file }, res);
        expect(summarize).not.toHaveBeenCalled();
        expect(create).toHaveBeenCalledWith({
            ...materiValid,
            user_id: 1,
            file_dokumen: '/uploads/docs/dokumen-1.txt',
            nama_file_asli: 'catatan.txt'
        });
        expect(res.status).toHaveBeenCalledWith(201);
    });

    it('mengembalikan 500 jika Materi.create gagal', async () => {
        vi.spyOn(Materi, 'create').mockRejectedValue(new Error('validation error'));
        await api.createMateri({ user: { id: 1, role: 'mahasiswa' }, body: materiValid }, res);
        expect(res.status).toHaveBeenCalledWith(500);
        expect(res.json).toHaveBeenCalledWith({ error: 'Terjadi kesalahan pada server.' });
    });
});

describe('apiController.updateMateri', () => {
    it('membalas "Materi diperbarui!" jika ada baris yang terupdate', async () => {
        const update = vi.spyOn(Materi, 'update').mockResolvedValue([1]);
        await api.updateMateri({ user: { id: 1, role: 'mahasiswa' }, params: { id: '1' }, body: { judul: 'Baru' } }, res);
        expect(update).toHaveBeenCalledWith({ judul: 'Baru' }, { where: { id: '1', user_id: 1 } });
        expect(res.json).toHaveBeenCalledWith({ message: 'Materi diperbarui!' });
    });

    it('mengembalikan 404 jika tidak ada baris yang terupdate', async () => {
        vi.spyOn(Materi, 'update').mockResolvedValue([0]);
        await api.updateMateri({ user: { id: 1, role: 'mahasiswa' }, params: { id: '99' }, body: {} }, res);
        expect(res.status).toHaveBeenCalledWith(404);
    });

    it('mengembalikan 500 saat error', async () => {
        vi.spyOn(Materi, 'update').mockRejectedValue(new Error('x'));
        await api.updateMateri({ user: { id: 1, role: 'mahasiswa' }, params: { id: '1' }, body: {} }, res);
        expect(res.status).toHaveBeenCalledWith(500);
    });
});

describe('apiController.deleteMateri', () => {
    it('membalas "Materi dihapus!" jika berhasil', async () => {
        const destroy = vi.spyOn(Materi, 'destroy').mockResolvedValue(1);
        await api.deleteMateri({ user: { id: 1, role: 'mahasiswa' }, params: { id: '1' } }, res);
        expect(destroy).toHaveBeenCalledWith({ where: { id: '1', user_id: 1 } });
        expect(res.json).toHaveBeenCalledWith({ message: 'Materi dihapus!' });
    });

    it('mengembalikan 404 jika id tidak ada', async () => {
        vi.spyOn(Materi, 'destroy').mockResolvedValue(0);
        await api.deleteMateri({ user: { id: 1, role: 'mahasiswa' }, params: { id: '99' } }, res);
        expect(res.status).toHaveBeenCalledWith(404);
    });

    it('mengembalikan 500 saat error', async () => {
        vi.spyOn(Materi, 'destroy').mockRejectedValue(new Error('x'));
        await api.deleteMateri({ user: { id: 1, role: 'mahasiswa' }, params: { id: '1' } }, res);
        expect(res.status).toHaveBeenCalledWith(500);
    });
});

describe('apiController: warna kartu per mata kuliah', () => {
    it('create dengan warna: transaksi, Materi.create membawa transaction, lalu seluruh mata kuliah disamakan', async () => {
        const create = vi.spyOn(Materi, 'create').mockResolvedValue({});
        const data = { ...materiValid, warna: 'ungu' };
        const diharapkan = { ...data, user_id: 1 };
        await api.createMateri({ user: { id: 1, role: 'mahasiswa' }, body: data }, res);
        expect(sequelize.transaction).toHaveBeenCalledOnce();
        expect(create).toHaveBeenCalledWith(diharapkan, { transaction: { id: 'trx-palsu' } });
        expect(warnaService.setWarnaKursus).toHaveBeenCalledWith('Pemrograman Web', 'ungu', 1, { id: 'trx-palsu' });
        expect(res.status).toHaveBeenCalledWith(201);
    });

    it('create dengan "otomatis" (null) juga menyamakan mata kuliah ke otomatis', async () => {
        vi.spyOn(Materi, 'create').mockResolvedValue({});
        await api.createMateri({ user: { id: 1, role: 'mahasiswa' }, body: { ...materiValid, warna: null } }, res);
        expect(warnaService.setWarnaKursus).toHaveBeenCalledWith('Pemrograman Web', null, 1, { id: 'trx-palsu' });
    });

    it('create tanpa warna: mewarisi warna mata kuliah yang sudah ada', async () => {
        warnaService.warnaKursus.mockResolvedValue('hijau');
        const create = vi.spyOn(Materi, 'create').mockResolvedValue({});
        await api.createMateri({ user: { id: 1, role: 'mahasiswa' }, body: materiValid }, res);
        expect(warnaService.warnaKursus).toHaveBeenCalledWith('Pemrograman Web', 1);
        expect(create).toHaveBeenCalledWith({ ...materiValid, user_id: 1, warna: 'hijau' });
        expect(sequelize.transaction).not.toHaveBeenCalled();
    });

    it('create tanpa warna dan mata kuliah baru: warna dibiarkan kosong (otomatis)', async () => {
        const create = vi.spyOn(Materi, 'create').mockResolvedValue({});
        await api.createMateri({ user: { id: 1, role: 'mahasiswa' }, body: materiValid }, res);
        expect(create).toHaveBeenCalledWith({ ...materiValid, user_id: 1 });
    });

    it('create: kegagalan menyamakan warna membuat respons 500', async () => {
        vi.spyOn(Materi, 'create').mockResolvedValue({});
        warnaService.setWarnaKursus.mockRejectedValue(new Error('gagal'));
        await api.createMateri({ user: { id: 1, role: 'mahasiswa' }, body: { ...materiValid, warna: 'biru' } }, res);
        expect(res.status).toHaveBeenCalledWith(500);
    });

    it('update dengan warna dan mata_kuliah: pakai nama dari body, tanpa findByPk', async () => {
        const update = vi.spyOn(Materi, 'update').mockResolvedValue([1]);
        const find = vi.spyOn(Materi, 'findByPk');
        await api.updateMateri({ user: { id: 1, role: 'mahasiswa' }, params: { id: '4' }, body: { mata_kuliah: 'Basis Data', warna: 'kuning' } }, res);
        expect(update).toHaveBeenCalledWith({ mata_kuliah: 'Basis Data', warna: 'kuning' }, { where: { id: '4', user_id: 1 }, transaction: { id: 'trx-palsu' } });
        expect(find).not.toHaveBeenCalled();
        expect(warnaService.setWarnaKursus).toHaveBeenCalledWith('Basis Data', 'kuning', 1, { id: 'trx-palsu' });
        expect(res.json).toHaveBeenCalledWith({ message: 'Materi diperbarui!' });
    });

    it('update dengan warna saja: nama mata kuliah diambil dari materinya', async () => {
        vi.spyOn(Materi, 'update').mockResolvedValue([1]);
        vi.spyOn(Materi, 'findByPk').mockResolvedValue({ mata_kuliah: 'Jaringan Komputer' });
        await api.updateMateri({ user: { id: 1, role: 'mahasiswa' }, params: { id: '2' }, body: { warna: null } }, res);
        expect(warnaService.setWarnaKursus).toHaveBeenCalledWith('Jaringan Komputer', null, 1, { id: 'trx-palsu' });
    });

    it('update dengan warna untuk id yang tidak ada: 404 dan warna tidak disamakan', async () => {
        vi.spyOn(Materi, 'update').mockResolvedValue([0]);
        await api.updateMateri({ user: { id: 1, role: 'mahasiswa' }, params: { id: '99' }, body: { warna: 'biru' } }, res);
        expect(res.status).toHaveBeenCalledWith(404);
        expect(warnaService.setWarnaKursus).not.toHaveBeenCalled();
    });

    it('pindah mata kuliah tanpa memilih warna: ikut warna mata kuliah tujuan', async () => {
        warnaService.warnaKursus.mockResolvedValue('jingga');
        const update = vi.spyOn(Materi, 'update').mockResolvedValue([1]);
        await api.updateMateri({ user: { id: 1, role: 'mahasiswa' }, params: { id: '3' }, body: { mata_kuliah: 'Pemrograman Web' } }, res);
        expect(update).toHaveBeenCalledWith({ mata_kuliah: 'Pemrograman Web', warna: 'jingga' }, { where: { id: '3', user_id: 1 } });
    });

    it('update status saja tidak menyentuh warna sama sekali', async () => {
        const update = vi.spyOn(Materi, 'update').mockResolvedValue([1]);
        await api.updateMateri({ user: { id: 1, role: 'mahasiswa' }, params: { id: '3' }, body: { status: 'Sudah Dipelajari' } }, res);
        expect(update).toHaveBeenCalledWith({ status: 'Sudah Dipelajari' }, { where: { id: '3', user_id: 1 } });
        expect(warnaService.warnaKursus).not.toHaveBeenCalled();
        expect(sequelize.transaction).not.toHaveBeenCalled();
    });
});
