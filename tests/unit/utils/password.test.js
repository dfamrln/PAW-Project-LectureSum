import { describe, it, expect } from 'vitest';
import { createRequire } from 'node:module';
const nodeRequire = createRequire(import.meta.url);
const { hashPassword, verifyPassword, dummyVerify } = nodeRequire('../../../utils/password');

describe('utils/password', () => {
    it('hashPassword menghasilkan format scrypt dan tidak memuat password asli', async () => {
        const hash = await hashPassword('rahasia-123');
        expect(hash.startsWith('scrypt$')).toBe(true);
        expect(hash.split('$')).toHaveLength(6);
        expect(hash).not.toContain('rahasia-123');
    });

    it('password yang sama menghasilkan hash berbeda (salt acak)', async () => {
        const [a, b] = await Promise.all([hashPassword('sama-saja'), hashPassword('sama-saja')]);
        expect(a).not.toBe(b);
    });

    it('verifyPassword true untuk password benar, false untuk yang salah', async () => {
        const hash = await hashPassword('rahasia-123');
        await expect(verifyPassword('rahasia-123', hash)).resolves.toBe(true);
        await expect(verifyPassword('rahasia-124', hash)).resolves.toBe(false);
        await expect(verifyPassword('', hash)).resolves.toBe(false);
    });

    it.each([
        ['bukan string', 12345],
        ['kosong', ''],
        ['tanpa bagian', 'scrypt$1$2'],
        ['algoritma lain', 'bcrypt$16384$8$1$AAAA$BBBB'],
        ['parameter bukan angka', 'scrypt$x$y$z$AAAA$BBBB']
    ])('format tersimpan rusak (%s) dianggap salah, tidak melempar error', async (_nama, stored) => {
        await expect(verifyPassword('apa-saja', stored)).resolves.toBe(false);
    });

    it('password bukan string dianggap salah', async () => {
        const hash = await hashPassword('rahasia-123');
        await expect(verifyPassword(undefined, hash)).resolves.toBe(false);
        await expect(verifyPassword(['rahasia-123'], hash)).resolves.toBe(false);
    });

    it('dummyVerify selalu false (dipakai menyamakan waktu saat email tidak ada)', async () => {
        await expect(dummyVerify('apa-saja')).resolves.toBe(false);
    });
});
