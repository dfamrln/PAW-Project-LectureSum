import { describe, it, expect } from 'vitest';
import { createRequire } from 'node:module';
const nodeRequire = createRequire(import.meta.url);
const { cekRegister, cekLogin, normalizeEmail } = nodeRequire('../../../utils/authInput');

const valid = { nama: 'Dewi Amelia', email: 'Dewi@Kampus.AC.id ', password: 'rahasia-123', konfirmasi: 'rahasia-123' };
const pesan = (hasil, field) => (hasil.errors.find((e) => e.field === field) || {}).message;

describe('cekRegister', () => {
    it('lolos untuk data valid; email dinormalisasi huruf kecil tanpa spasi tepi', () => {
        const { errors, clean } = cekRegister(valid);
        expect(errors).toEqual([]);
        expect(clean).toEqual({ nama: 'Dewi Amelia', email: 'dewi@kampus.ac.id', password: 'rahasia-123' });
    });

    it('nama: wajib, minimal 2, maksimal 80 karakter', () => {
        expect(pesan(cekRegister({ ...valid, nama: '' }), 'nama')).toBe('Nama wajib diisi.');
        expect(pesan(cekRegister({ ...valid, nama: 'A' }), 'nama')).toContain('2 sampai 80');
        expect(pesan(cekRegister({ ...valid, nama: 'A'.repeat(81) }), 'nama')).toContain('2 sampai 80');
    });

    it('nama dibersihkan dari markup HTML; nama yang hanya markup dianggap kosong', () => {
        expect(cekRegister({ ...valid, nama: '<b>Dewi</b> <script>alert(1)</script>Amelia' }).clean.nama).toBe('Dewi Amelia');
        expect(pesan(cekRegister({ ...valid, nama: '<script>x</script>' }), 'nama')).toBe('Nama wajib diisi.');
    });

    it.each(['bukan-email', 'a@b', '@kampus.id', 'a b@kampus.id', `${'a'.repeat(120)}@kampus.id`])('email tidak valid ditolak: %s', (email) => {
        expect(pesan(cekRegister({ ...valid, email }), 'email')).toBe('Format email tidak valid.');
    });

    it('password: wajib, minimal 8, maksimal 128', () => {
        expect(pesan(cekRegister({ ...valid, password: '' }), 'password')).toBe('Password wajib diisi.');
        expect(pesan(cekRegister({ ...valid, password: 'pendek', konfirmasi: 'pendek' }), 'password')).toContain('8 sampai 128');
        expect(pesan(cekRegister({ ...valid, password: 'x'.repeat(129), konfirmasi: 'x'.repeat(129) }), 'password')).toContain('8 sampai 128');
    });

    it('konfirmasi password harus sama', () => {
        expect(pesan(cekRegister({ ...valid, konfirmasi: 'beda-semua' }), 'konfirmasi')).toBe('Konfirmasi password tidak sama.');
    });

    it('semua field bukan string (array/objek/angka) ditolak, tidak melempar error', () => {
        const hasil = cekRegister({ nama: ['a'], email: { $ne: 1 }, password: 12345678 });
        expect(hasil.errors.map((e) => e.field).sort()).toEqual(['email', 'nama', 'password']);
    });

    it('body kosong atau bukan objek menghasilkan tiga kesalahan wajib diisi', () => {
        expect(cekRegister(undefined).errors).toHaveLength(3);
        expect(cekRegister(null).errors).toHaveLength(3);
    });

    it('field di luar whitelist (mis. role) tidak ikut ke hasil bersih', () => {
        const { clean } = cekRegister({ ...valid, role: 'admin', aktif: false });
        expect(Object.keys(clean).sort()).toEqual(['email', 'nama', 'password']);
    });
});

describe('cekLogin', () => {
    it('lolos dan menormalisasi email', () => {
        expect(cekLogin({ email: ' Dewi@Kampus.id ', password: 'x' })).toEqual({ errors: [], clean: { email: 'dewi@kampus.id', password: 'x' } });
    });

    it('email dan password wajib berupa string tidak kosong', () => {
        expect(cekLogin({}).errors.map((e) => e.field)).toEqual(['email', 'password']);
        expect(cekLogin({ email: ['a'], password: { a: 1 } }).errors).toHaveLength(2);
    });

    it('input yang sangat panjang dipotong, bukan dikirim utuh ke hash', () => {
        const { clean } = cekLogin({ email: 'a'.repeat(500), password: 'p'.repeat(5000) });
        expect(clean.email).toHaveLength(120);
        expect(clean.password).toHaveLength(128);
    });
});

describe('normalizeEmail', () => {
    it('huruf kecil dan tanpa spasi tepi', () => {
        expect(normalizeEmail('  A@B.Co ')).toBe('a@b.co');
    });
});
