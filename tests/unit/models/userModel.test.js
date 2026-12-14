import { describe, it, expect } from 'vitest';
import { createRequire } from 'node:module';
const nodeRequire = createRequire(import.meta.url);
const User = nodeRequire('../../../models/userModel');

const valid = { nama: 'Dewi', email: 'dewi@kampus.id', password_hash: 'scrypt$x' };

// validate() hanya menjalankan validasi Sequelize, tidak menyentuh database.
describe('Model User (validasi)', () => {
    it('lolos untuk data valid dengan nilai bawaan mahasiswa dan aktif', async () => {
        const u = User.build(valid);
        await expect(u.validate()).resolves.toBeDefined();
        expect(u.role).toBe('mahasiswa');
        expect(u.aktif).toBe(true);
    });

    it.each(['nama', 'email', 'password_hash'])('menolak %s kosong (null)', async (field) => {
        await expect(User.build({ ...valid, [field]: null }).validate()).rejects.toThrow();
    });

    it('menolak format email yang salah', async () => {
        await expect(User.build({ ...valid, email: 'bukan-email' }).validate()).rejects.toThrow();
    });

    it('menolak role di luar daftar', async () => {
        await expect(User.build({ ...valid, role: 'superadmin' }).validate()).rejects.toThrow();
    });

    it('menerima role admin dan mengekspor daftar ROLES', async () => {
        await expect(User.build({ ...valid, role: 'admin' }).validate()).resolves.toBeDefined();
        expect(User.ROLES).toEqual(['mahasiswa', 'admin']);
    });

    it('email unik dan tabel bernama users', () => {
        expect(User.rawAttributes.email.unique).toBe(true);
        expect(User.getTableName()).toBe('users');
    });
});
