import { describe, it, expect, vi } from 'vitest';
import { createRequire } from 'node:module';
const nodeRequire = createRequire(import.meta.url);
const User = nodeRequire('../../../models/userModel');
const authService = nodeRequire('../../../services/auth.service');
const { hashPassword, verifyPassword } = nodeRequire('../../../utils/password');

const data = { nama: 'Dewi', email: 'dewi@kampus.id', password: 'rahasia-123' };

describe('auth.service.registerUser', () => {
    it('membuat akun mahasiswa dengan password ter-hash', async () => {
        vi.spyOn(User, 'findOne').mockResolvedValue(null);
        const create = vi.spyOn(User, 'create').mockImplementation(async (v) => ({ id: 7, ...v }));
        const hasil = await authService.registerUser(data);
        expect(hasil.ok).toBe(true);
        const dikirim = create.mock.calls[0][0];
        expect(dikirim.role).toBe('mahasiswa');
        expect(dikirim.password).toBeUndefined();
        expect(dikirim.password_hash).not.toContain('rahasia-123');
        await expect(verifyPassword('rahasia-123', dikirim.password_hash)).resolves.toBe(true);
    });

    it('peran tidak bisa diatur lewat input: selalu mahasiswa', async () => {
        vi.spyOn(User, 'findOne').mockResolvedValue(null);
        const create = vi.spyOn(User, 'create').mockResolvedValue({});
        await authService.registerUser({ ...data, role: 'admin' });
        expect(create.mock.calls[0][0].role).toBe('mahasiswa');
    });

    it('email sudah terpakai: ditolak tanpa membuat akun', async () => {
        vi.spyOn(User, 'findOne').mockResolvedValue({ id: 1 });
        const create = vi.spyOn(User, 'create');
        await expect(authService.registerUser(data)).resolves.toEqual({ ok: false, reason: 'email-terpakai' });
        expect(create).not.toHaveBeenCalled();
    });

    it('dua pendaftaran bersamaan: batasan unik database juga dijawab email-terpakai', async () => {
        vi.spyOn(User, 'findOne').mockResolvedValue(null);
        vi.spyOn(User, 'create').mockRejectedValue(Object.assign(new Error('dup'), { name: 'SequelizeUniqueConstraintError' }));
        await expect(authService.registerUser(data)).resolves.toEqual({ ok: false, reason: 'email-terpakai' });
    });

    it('error database lain dilempar ulang', async () => {
        vi.spyOn(User, 'findOne').mockResolvedValue(null);
        vi.spyOn(User, 'create').mockRejectedValue(new Error('DB down'));
        await expect(authService.registerUser(data)).rejects.toThrow('DB down');
    });
});

describe('auth.service.authenticate', () => {
    it('email tidak ditemukan: invalid', async () => {
        vi.spyOn(User, 'findOne').mockResolvedValue(null);
        await expect(authService.authenticate('x@y.id', 'apa-saja')).resolves.toEqual({ ok: false, reason: 'invalid' });
    });

    it('password salah: invalid (alasan sama dengan email tidak ada)', async () => {
        vi.spyOn(User, 'findOne').mockResolvedValue({ id: 1, aktif: true, password_hash: await hashPassword('benar-123') });
        await expect(authService.authenticate('a@b.id', 'salah-123')).resolves.toEqual({ ok: false, reason: 'invalid' });
    });

    it('password benar tetapi akun nonaktif: nonaktif', async () => {
        vi.spyOn(User, 'findOne').mockResolvedValue({ id: 1, aktif: false, password_hash: await hashPassword('benar-123') });
        await expect(authService.authenticate('a@b.id', 'benar-123')).resolves.toEqual({ ok: false, reason: 'nonaktif' });
    });

    it('password salah pada akun nonaktif tetap invalid (status akun tidak bocor)', async () => {
        vi.spyOn(User, 'findOne').mockResolvedValue({ id: 1, aktif: false, password_hash: await hashPassword('benar-123') });
        await expect(authService.authenticate('a@b.id', 'salah-123')).resolves.toEqual({ ok: false, reason: 'invalid' });
    });

    it('berhasil: mengembalikan pengguna', async () => {
        const user = { id: 1, aktif: true, password_hash: await hashPassword('benar-123') };
        vi.spyOn(User, 'findOne').mockResolvedValue(user);
        await expect(authService.authenticate('a@b.id', 'benar-123')).resolves.toEqual({ ok: true, user });
    });
});

describe('auth.service.ensureAdmin', () => {
    it('membuat admin baru jika email belum ada', async () => {
        vi.spyOn(User, 'findOne').mockResolvedValue(null);
        const create = vi.spyOn(User, 'create').mockImplementation(async (v) => ({ id: 1, ...v }));
        const hasil = await authService.ensureAdmin(data);
        expect(hasil.status).toBe('dibuat');
        expect(create.mock.calls[0][0].role).toBe('admin');
        await expect(verifyPassword('rahasia-123', create.mock.calls[0][0].password_hash)).resolves.toBe(true);
    });

    it('admin yang sudah ada tidak diubah dan tidak dibuat ganda', async () => {
        const update = vi.fn();
        vi.spyOn(User, 'findOne').mockResolvedValue({ role: 'admin', aktif: true, update });
        const create = vi.spyOn(User, 'create');
        await expect(authService.ensureAdmin(data)).resolves.toMatchObject({ status: 'sudah-ada' });
        expect(update).not.toHaveBeenCalled();
        expect(create).not.toHaveBeenCalled();
    });

    it('akun biasa dengan email itu dinaikkan menjadi admin dan diaktifkan', async () => {
        const update = vi.fn();
        vi.spyOn(User, 'findOne').mockResolvedValue({ role: 'mahasiswa', aktif: false, update });
        await expect(authService.ensureAdmin(data)).resolves.toMatchObject({ status: 'dipromosikan' });
        expect(update).toHaveBeenCalledWith({ role: 'admin', aktif: true });
    });
});
