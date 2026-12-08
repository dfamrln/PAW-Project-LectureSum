import { describe, it, expect, vi, beforeEach } from 'vitest';
import { createRequire } from 'node:module';
const nodeRequire = createRequire(import.meta.url);
const Materi = nodeRequire('../../../models/materiModel');
const warnaService = nodeRequire('../../../services/warna.service');

// test-setup memalsukan service ini untuk test controller; di sini yang asli dipakai.
beforeEach(() => {
    warnaService.warnaKursus.mockRestore();
    warnaService.setWarnaKursus.mockRestore();
});

describe('warna.service.warnaKursus', () => {
    it('mengembalikan warna yang sudah dipakai mata kuliah itu', async () => {
        const spy = vi.spyOn(Materi, 'findOne').mockResolvedValue({ warna: 'ungu' });
        await expect(warnaService.warnaKursus('Basis Data')).resolves.toBe('ungu');
        expect(spy).toHaveBeenCalledOnce();
        expect(spy.mock.calls[0][0].attributes).toEqual(['warna']);
    });

    it('mengembalikan null jika belum ada materi berwarna', async () => {
        vi.spyOn(Materi, 'findOne').mockResolvedValue(null);
        await expect(warnaService.warnaKursus('Basis Data')).resolves.toBeNull();
    });

    it('mengabaikan nilai warna tidak valid di database', async () => {
        vi.spyOn(Materi, 'findOne').mockResolvedValue({ warna: 'merah-api' });
        await expect(warnaService.warnaKursus('Basis Data')).resolves.toBeNull();
    });

    it('tidak menyentuh database jika nama mata kuliah kosong', async () => {
        const spy = vi.spyOn(Materi, 'findOne');
        await expect(warnaService.warnaKursus('   ')).resolves.toBeNull();
        expect(spy).not.toHaveBeenCalled();
    });
});

describe('warna.service.setWarnaKursus', () => {
    it('mengubah warna semua materi pada mata kuliah itu dengan satu UPDATE', async () => {
        const spy = vi.spyOn(Materi, 'update').mockResolvedValue([3]);
        const trx = { id: 'trx' };
        await warnaService.setWarnaKursus('Basis Data', 'hijau', trx);
        expect(spy).toHaveBeenCalledOnce();
        const [values, options] = spy.mock.calls[0];
        expect(values).toEqual({ warna: 'hijau' });
        expect(options.transaction).toBe(trx);
        expect(options.where).toBeDefined();
    });

    it('warna kosong disimpan sebagai null (kembali ke otomatis)', async () => {
        const spy = vi.spyOn(Materi, 'update').mockResolvedValue([1]);
        await warnaService.setWarnaKursus('Basis Data', null);
        expect(spy.mock.calls[0][0]).toEqual({ warna: null });
    });

    it('tidak melakukan UPDATE jika nama mata kuliah kosong', async () => {
        const spy = vi.spyOn(Materi, 'update');
        await warnaService.setWarnaKursus('', 'biru');
        expect(spy).not.toHaveBeenCalled();
    });
});
