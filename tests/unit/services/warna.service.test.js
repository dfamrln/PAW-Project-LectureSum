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

// where berbentuk { [Op.and]: [ ... { user_id } ... ] } (bisa bersarang): kunci Symbol, jadi ditelusuri rekursif.
const memuatPemilik = (node, userId) => {
    if (!node || typeof node !== 'object') return false;
    if (node.user_id === userId) return true;
    const anak = [...Object.values(node), ...Object.getOwnPropertySymbols(node).map((k) => node[k])];
    return anak.some((n) => memuatPemilik(n, userId));
};

describe('warna.service.warnaKursus', () => {
    it('mengembalikan warna yang sudah dipakai mata kuliah itu', async () => {
        const spy = vi.spyOn(Materi, 'findOne').mockResolvedValue({ warna: 'ungu' });
        await expect(warnaService.warnaKursus('Basis Data', 1)).resolves.toBe('ungu');
        expect(spy).toHaveBeenCalledOnce();
        expect(spy.mock.calls[0][0].attributes).toEqual(['warna']);
    });

    it('kondisi pencarian memuat pemilik (user_id), jadi warna pengguna lain tidak ikut terbaca', async () => {
        const spy = vi.spyOn(Materi, 'findOne').mockResolvedValue(null);
        await warnaService.warnaKursus('Basis Data', 42);
        expect(memuatPemilik(spy.mock.calls[0][0].where, 42)).toBe(true);
    });

    it('mengembalikan null jika belum ada materi berwarna', async () => {
        vi.spyOn(Materi, 'findOne').mockResolvedValue(null);
        await expect(warnaService.warnaKursus('Basis Data', 1)).resolves.toBeNull();
    });

    it('mengabaikan nilai warna tidak valid di database', async () => {
        vi.spyOn(Materi, 'findOne').mockResolvedValue({ warna: 'merah-api' });
        await expect(warnaService.warnaKursus('Basis Data', 1)).resolves.toBeNull();
    });

    it('tidak menyentuh database jika nama mata kuliah kosong', async () => {
        const spy = vi.spyOn(Materi, 'findOne');
        await expect(warnaService.warnaKursus('   ', 1)).resolves.toBeNull();
        expect(spy).not.toHaveBeenCalled();
    });
});

describe('warna.service.setWarnaKursus', () => {
    it('mengubah warna semua materi pada mata kuliah itu dengan satu UPDATE', async () => {
        const spy = vi.spyOn(Materi, 'update').mockResolvedValue([3]);
        const trx = { id: 'trx' };
        await warnaService.setWarnaKursus('Basis Data', 'hijau', 1, trx);
        expect(spy).toHaveBeenCalledOnce();
        const [values, options] = spy.mock.calls[0];
        expect(values).toEqual({ warna: 'hijau' });
        expect(options.transaction).toBe(trx);
        expect(options.where).toBeDefined();
    });

    it('UPDATE dibatasi pada materi milik pengguna itu (user_id)', async () => {
        const spy = vi.spyOn(Materi, 'update').mockResolvedValue([1]);
        await warnaService.setWarnaKursus('Basis Data', 'hijau', 42);
        expect(memuatPemilik(spy.mock.calls[0][1].where, 42)).toBe(true);
    });

    it('warna kosong disimpan sebagai null (kembali ke otomatis)', async () => {
        const spy = vi.spyOn(Materi, 'update').mockResolvedValue([1]);
        await warnaService.setWarnaKursus('Basis Data', null, 1);
        expect(spy.mock.calls[0][0]).toEqual({ warna: null });
    });

    it('tidak melakukan UPDATE jika nama mata kuliah kosong', async () => {
        const spy = vi.spyOn(Materi, 'update');
        await warnaService.setWarnaKursus('', 'biru', 1);
        expect(spy).not.toHaveBeenCalled();
    });
});
