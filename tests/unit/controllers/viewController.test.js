import { describe, it, expect, vi } from 'vitest';
import { createRequire } from 'node:module';
import { createMockRes, daftarMateri } from '../../fixtures/materi.js';
const nodeRequire = createRequire(import.meta.url);
const Materi = nodeRequire('../../../models/materiModel');
const view = nodeRequire('../../../controllers/viewController');
const { warnaOtomatis } = nodeRequire('../../../utils/warna');

describe('viewController.renderDashboard', () => {
    it('mengelompokkan materi per mata kuliah tanpa membedakan kapital', async () => {
        vi.spyOn(Materi, 'findAll').mockResolvedValue(daftarMateri);
        const res = createMockRes();
        await view.renderDashboard({ user: { id: 1, role: 'mahasiswa' } }, res);

        const [viewName, data] = res.render.mock.calls[0];
        expect(viewName).toBe('index');
        expect(data.materi).toHaveLength(3);
        expect(data.kelompokMateri).toHaveLength(2); // "Pemrograman Web" & "pemrograman web" digabung
        const web = data.kelompokMateri.find(k => k.nama === 'Pemrograman Web');
        expect(web.items).toHaveLength(2);
    });

    it('memakai label "Tanpa Mata Kuliah" jika mata_kuliah kosong', async () => {
        vi.spyOn(Materi, 'findAll').mockResolvedValue([{ id: 9, mata_kuliah: null }]);
        const res = createMockRes();
        await view.renderDashboard({ user: { id: 1, role: 'mahasiswa' } }, res);
        expect(res.render.mock.calls[0][1].kelompokMateri[0].nama).toBe('Tanpa Mata Kuliah');
    });

    it('membalas 500 jika database error', async () => {
        vi.spyOn(Materi, 'findAll').mockRejectedValue(new Error('x'));
        const res = createMockRes();
        await view.renderDashboard({ user: { id: 1, role: 'mahasiswa' } }, res);
        expect(res.status).toHaveBeenCalledWith(500);
        expect(res.send).toHaveBeenCalledWith('Gagal memuat dashboard');
    });
});

describe('viewController.renderDashboard: warna kelompok', () => {
    it('memakai warna tersimpan milik mata kuliah, atau otomatis jika belum ada', async () => {
        vi.spyOn(Materi, 'findAll').mockResolvedValue([
            { id: 1, mata_kuliah: 'Basis Data', warna: null },
            { id: 2, mata_kuliah: 'basis data', warna: 'arang' },
            { id: 3, mata_kuliah: 'Jaringan Komputer', warna: null }
        ]);
        const res = createMockRes();
        await view.renderDashboard({ user: { id: 1, role: 'mahasiswa' } }, res);
        const kelompok = res.render.mock.calls[0][1].kelompokMateri;
        expect(kelompok.find(k => k.nama === 'Basis Data').warna).toBe('arang');
        const jaringan = kelompok.find(k => k.nama === 'Jaringan Komputer').warna;
        expect(['biru', 'kuning', 'jingga', 'hijau', 'merah-muda', 'ungu']).toContain(jaringan);
    });
});

describe('viewController.renderForm', () => {
    it('merender form tambah jika tidak ada id', async () => {
        const res = createMockRes();
        await view.renderForm({ user: { id: 1, role: 'mahasiswa' }, query: {} }, res);
        expect(res.render).toHaveBeenCalledWith('form', { title: 'Tambah Materi', materi: null });
    });

    it('merender form edit jika id ditemukan', async () => {
        vi.spyOn(Materi, 'findByPk').mockResolvedValue(daftarMateri[0]);
        const res = createMockRes();
        await view.renderForm({ user: { id: 1, role: 'mahasiswa' }, query: { id: '1' } }, res);
        expect(res.render).toHaveBeenCalledWith('form', { title: 'Edit Materi', materi: daftarMateri[0] });
    });

    it('membalas 500 jika database error', async () => {
        vi.spyOn(Materi, 'findByPk').mockRejectedValue(new Error('x'));
        const res = createMockRes();
        await view.renderForm({ user: { id: 1, role: 'mahasiswa' }, query: { id: '1' } }, res);
        expect(res.status).toHaveBeenCalledWith(500);
    });
});

describe('viewController.renderDetail', () => {
    it('merender detail jika materi ada', async () => {
        vi.spyOn(Materi, 'findByPk').mockResolvedValue(daftarMateri[1]);
        const res = createMockRes();
        await view.renderDetail({ user: { id: 1, role: 'mahasiswa' }, params: { id: '2' } }, res);
        expect(res.render).toHaveBeenCalledWith('detail', {
            title: 'Middleware - Ringkasan LectureSum',
            materi: daftarMateri[1],
            warna: warnaOtomatis('pemrograman web')
        });
    });

    it('membalas 404 jika materi tidak ada', async () => {
        vi.spyOn(Materi, 'findByPk').mockResolvedValue(null);
        const res = createMockRes();
        await view.renderDetail({ user: { id: 1, role: 'mahasiswa' }, params: { id: '99' } }, res);
        expect(res.status).toHaveBeenCalledWith(404);
        expect(res.send).toHaveBeenCalledWith('Materi tidak ditemukan');
    });

    it('membalas 500 jika database error', async () => {
        vi.spyOn(Materi, 'findByPk').mockRejectedValue(new Error('x'));
        const res = createMockRes();
        await view.renderDetail({ user: { id: 1, role: 'mahasiswa' }, params: { id: '2' } }, res);
        expect(res.status).toHaveBeenCalledWith(500);
    });
});