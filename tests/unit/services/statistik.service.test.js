import { describe, it, expect, vi } from 'vitest';
import { createRequire } from 'node:module';

const nodeRequire = createRequire(import.meta.url);
const User = nodeRequire('../../../models/userModel');
const Materi = nodeRequire('../../../models/materiModel');
const statistik = nodeRequire('../../../services/statistik.service');

describe('ambilStatistik', () => {
    it('menjumlahkan materi dan ringkasan per pengguna, materi tanpa pemilik dihitung terpisah', async () => {
        vi.spyOn(Materi, 'findAll').mockResolvedValue([
            { user_id: 1, materi: '3', ringkasan: '2' },
            { user_id: 2, materi: '1', ringkasan: '0' },
            { user_id: null, materi: '4', ringkasan: '1' }
        ]);
        const hasil = await statistik.ambilStatistik();
        expect(hasil.totalMateri).toBe(8);
        expect(hasil.totalRingkasan).toBe(3);
        expect(hasil.tanpaPemilik).toBe(4);
        expect(hasil.perPengguna.get(1)).toEqual({ materi: 3, ringkasan: 2 });
        expect(hasil.perPengguna.get(2)).toEqual({ materi: 1, ringkasan: 0 });
        expect(hasil.perPengguna.has(null)).toBe(false);
    });

    it('tanpa materi sama sekali: semua nol', async () => {
        vi.spyOn(Materi, 'findAll').mockResolvedValue([]);
        const hasil = await statistik.ambilStatistik();
        expect([hasil.totalMateri, hasil.totalRingkasan, hasil.tanpaPemilik]).toEqual([0, 0, 0]);
    });
});

describe('susunRingkasan', () => {
    it('menghitung pengguna, admin, dan akun nonaktif', () => {
        const users = [
            { role: 'admin', aktif: true },
            { role: 'mahasiswa', aktif: true },
            { role: 'mahasiswa', aktif: false }
        ];
        expect(statistik.susunRingkasan(users, { totalMateri: 5, totalRingkasan: 2, tanpaPemilik: 1 })).toEqual({
            pengguna: 3, admin: 1, nonaktif: 1, materi: 5, ringkasan: 2, tanpaPemilik: 1
        });
    });
});

describe('ambilRingkasan', () => {
    it('menggabungkan data pengguna dan materi (dipakai bot /statistik)', async () => {
        vi.spyOn(User, 'findAll').mockResolvedValue([{ role: 'admin', aktif: true }, { role: 'mahasiswa', aktif: true }]);
        vi.spyOn(Materi, 'findAll').mockResolvedValue([{ user_id: 2, materi: '2', ringkasan: '1' }]);
        expect(await statistik.ambilRingkasan()).toEqual({ pengguna: 2, admin: 1, nonaktif: 0, materi: 2, ringkasan: 1, tanpaPemilik: 0 });
    });
});

describe('materiTerbaru', () => {
    it('meminta materi terbaru dengan batas dan nama pemilik', async () => {
        const findAll = vi.spyOn(Materi, 'findAll').mockResolvedValue([]);
        await statistik.materiTerbaru(3);
        const opsi = findAll.mock.calls[0][0];
        expect(opsi.limit).toBe(3);
        expect(opsi.order).toEqual([['createdAt', 'DESC']]);
        expect(opsi.include[0].as).toBe('pemilik');
        expect(opsi.include[0].attributes).not.toContain('email');
    });

    it('batas bawaan 5', async () => {
        const findAll = vi.spyOn(Materi, 'findAll').mockResolvedValue([]);
        await statistik.materiTerbaru();
        expect(findAll.mock.calls[0][0].limit).toBe(5);
    });
});
