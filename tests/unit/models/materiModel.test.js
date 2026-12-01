import { describe, it, expect } from 'vitest';
import { createRequire } from 'node:module';
import { materiValid } from '../../fixtures/materi.js';
const nodeRequire = createRequire(import.meta.url);
const Materi = nodeRequire('../../../models/materiModel');

// validate() hanya menjalankan validasi Sequelize, tidak menyentuh database.
describe('Model Materi (validasi)', () => {
    it('lolos untuk data valid dan memakai status default', async () => {
        const m = Materi.build({ judul: 'A', mata_kuliah: 'B', pertemuan: 1 });
        await expect(m.validate()).resolves.toBeDefined();
        expect(m.status).toBe('Belum dipelajari');
    });

    it('menolak judul kosong (null)', async () => {
        await expect(Materi.build({ ...materiValid, judul: null }).validate()).rejects.toThrow();
    });

    it('menolak mata_kuliah kosong (null)', async () => {
        await expect(Materi.build({ ...materiValid, mata_kuliah: null }).validate()).rejects.toThrow();
    });

    it('menolak pertemuan kurang dari 1 dengan pesan yang sesuai', async () => {
        const err = await Materi.build({ ...materiValid, pertemuan: 0 }).validate().catch(e => e);
        expect(err.errors[0].message).toBe('Nilai pertemuan minimal adalah 1');
    });

    it('menolak status di luar daftar yang diizinkan', async () => {
        await expect(Materi.build({ ...materiValid, status: 'Selesai' }).validate()).rejects.toThrow();
    });

    it.each(['Belum dipelajari', 'Sedang dipelajari', 'Sudah Dipelajari'])('menerima status "%s"', async (status) => {
        await expect(Materi.build({ ...materiValid, status }).validate()).resolves.toBeDefined();
    });
});
