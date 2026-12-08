import { describe, it, expect, vi } from 'vitest';
import { createRequire } from 'node:module';
import { createMockRes } from '../../fixtures/materi.js';

const nodeRequire = createRequire(import.meta.url);
const validateMateri = nodeRequire('../../../middlewares/validateMateri');

const run = (body, opts) => {
    const req = { body };
    const res = createMockRes();
    const next = vi.fn();
    validateMateri(opts)(req, res, next);
    return { req, res, next };
};
const validBody = { judul: 'Routing', mata_kuliah: 'Pemrograman Web', pertemuan: '3', status: 'Belum dipelajari' };
const errorsOf = (res) => res.json.mock.calls[0][0].errors;

describe('validateMateri (create)', () => {
    it('lolos untuk data valid dan mengubah pertemuan menjadi number', () => {
        const { req, next, res } = run(validBody);
        expect(next).toHaveBeenCalledOnce();
        expect(res.status).not.toHaveBeenCalled();
        expect(req.body).toEqual({ judul: 'Routing', mata_kuliah: 'Pemrograman Web', pertemuan: 3, status: 'Belum dipelajari' });
    });

    it('400 jika semua field kosong', () => {
        const { res, next } = run({});
        expect(res.status).toHaveBeenCalledWith(400);
        expect(next).not.toHaveBeenCalled();
        expect(errorsOf(res).map(e => e.field)).toEqual(['judul', 'mata_kuliah', 'pertemuan']);
    });

    it('400 jika body undefined', () => {
        const req = { body: undefined };
        const res = createMockRes();
        validateMateri()(req, res, vi.fn());
        expect(res.status).toHaveBeenCalledWith(400);
    });

    it.each([
        ['judul', { judul: undefined }],
        ['mata_kuliah', { mata_kuliah: undefined }],
        ['pertemuan', { pertemuan: undefined }]
    ])('400 jika hanya field %s yang tidak diisi', (field, patch) => {
        const { res, next } = run({ ...validBody, ...patch });
        expect(res.status).toHaveBeenCalledWith(400);
        expect(errorsOf(res)).toEqual([{ field, message: expect.stringContaining('wajib diisi') }]);
        expect(next).not.toHaveBeenCalled();
    });

    it('400 untuk string kosong dan hanya spasi', () => {
        const { res } = run({ ...validBody, judul: '', mata_kuliah: '    ' });
        expect(errorsOf(res).map(e => e.field)).toEqual(['judul', 'mata_kuliah']);
    });

    it('400 jika setelah sanitasi teks menjadi kosong (<img ... onerror=...>)', () => {
        const { res } = run({ ...validBody, judul: '<img src=x onerror=alert(1)>' });
        expect(errorsOf(res)[0]).toEqual({ field: 'judul', message: 'Judul wajib diisi.' });
    });

    it('400 jika teks melebihi batas panjang', () => {
        const { res } = run({ ...validBody, judul: 'a'.repeat(151), mata_kuliah: 'b'.repeat(101) });
        expect(errorsOf(res)).toEqual([
            { field: 'judul', message: 'Judul maksimal 150 karakter.' },
            { field: 'mata_kuliah', message: 'Mata kuliah maksimal 100 karakter.' }
        ]);
    });

    it('400 jika field teks bukan string (array/objek)', () => {
        const { res } = run({ ...validBody, judul: ['a', 'b'], mata_kuliah: { $ne: 1 } });
        expect(errorsOf(res).every(e => e.message.includes('harus berupa teks'))).toBe(true);
    });

    it.each(['abc', '3.5', '1e3', '0x10', '1 OR 1=1', "1' OR '1'='1"])('400 untuk pertemuan bukan bilangan bulat: %s', (v) => {
        const { res } = run({ ...validBody, pertemuan: v });
        expect(errorsOf(res)).toEqual([{ field: 'pertemuan', message: 'Pertemuan harus berupa bilangan bulat.' }]);
    });

    it.each(['0', '-5', '101', '99999999999999999999'])('400 untuk pertemuan di luar rentang: %s', (v) => {
        const { res } = run({ ...validBody, pertemuan: v });
        expect(errorsOf(res)).toEqual([{ field: 'pertemuan', message: 'Pertemuan harus antara 1 dan 100.' }]);
    });

    it('menerima pertemuan berupa number (JSON) di batas 1 dan 100', () => {
        expect(run({ ...validBody, pertemuan: 1 }).next).toHaveBeenCalled();
        expect(run({ ...validBody, pertemuan: 100 }).next).toHaveBeenCalled();
    });

    it('400 jika pertemuan bertipe objek/array', () => {
        expect(run({ ...validBody, pertemuan: [3] }).res.status).toHaveBeenCalledWith(400);
        expect(run({ ...validBody, pertemuan: { a: 1 } }).res.status).toHaveBeenCalledWith(400);
    });

    it('400 jika status tidak ada di daftar', () => {
        const { res } = run({ ...validBody, status: 'Hacked' });
        expect(errorsOf(res)[0].field).toBe('status');
    });

    it('status kosong diperbolehkan (memakai default model)', () => {
        const { req, next } = run({ ...validBody, status: '' });
        expect(next).toHaveBeenCalled();
        expect(req.body.status).toBeUndefined();
    });

    it('menyaring field di luar whitelist (id, ringkasan, file_dokumen, createdAt)', () => {
        const { req } = run({ ...validBody, id: 9999, ringkasan: '<img src=x onerror=alert(1)>', file_dokumen: 'javascript:alert(1)', nama_file_asli: 'x', createdAt: '2000-01-01' });
        expect(Object.keys(req.body).sort()).toEqual(['judul', 'mata_kuliah', 'pertemuan', 'status']);
    });

    it('sanitasi: trim spasi dan buang markup HTML pada input valid', () => {
        const { req } = run({ ...validBody, judul: '  Rizki Ramadan  ', mata_kuliah: '<b>tes</b>' });
        expect(req.body.judul).toBe('Rizki Ramadan');
        expect(req.body.mata_kuliah).toBe('tes');
    });
});

describe('validateMateri (update / partial)', () => {
    it('boleh mengirim sebagian field', () => {
        const { req, next } = run({ status: 'Sudah Dipelajari' }, { partial: true });
        expect(next).toHaveBeenCalled();
        expect(req.body).toEqual({ status: 'Sudah Dipelajari' });
    });
    it('field yang dikirim tetap harus valid', () => {
        const { res } = run({ pertemuan: '0' }, { partial: true });
        expect(res.status).toHaveBeenCalledWith(400);
    });
    it('400 jika tidak ada data sama sekali dan tidak ada file', () => {
        const { res } = run({ id: 5 }, { partial: true });
        expect(errorsOf(res)).toEqual([{ field: 'body', message: 'Tidak ada data yang diperbarui.' }]);
    });
    it('lolos jika hanya mengganti file', () => {
        const req = { body: {}, file: { mimetype: 'text/plain', path: '/tmp/none.txt' } };
        const next = vi.fn();
        validateMateri({ partial: true })(req, createMockRes(), next);
        expect(next).toHaveBeenCalled();
    });
    it('400 jika pertemuan dikirim kosong saat update', () => {
        const { res } = run({ pertemuan: '' }, { partial: true });
        expect(res.status).toHaveBeenCalledWith(400);
    });
});

describe('validateMateri (warna kartu)', () => {
    it('menerima warna dari daftar yang diizinkan', () => {
        const { req, next } = run({ ...validBody, warna: 'arang' });
        expect(next).toHaveBeenCalled();
        expect(req.body.warna).toBe('arang');
    });

    it('string kosong berarti otomatis dan disimpan sebagai null', () => {
        const { req, next } = run({ ...validBody, warna: '' });
        expect(next).toHaveBeenCalled();
        expect(req.body.warna).toBeNull();
    });

    it('warna tidak dikirim: tidak ada field warna pada hasil', () => {
        const { req } = run(validBody);
        expect('warna' in req.body).toBe(false);
    });

    it('400 untuk warna di luar daftar (termasuk percobaan injeksi)', () => {
        for (const warna of ['merah-api', 'red', "biru'; DROP TABLE materi;--", '<script>x</script>']) {
            const { res, next } = run({ ...validBody, warna });
            expect(res.status).toHaveBeenCalledWith(400);
            expect(next).not.toHaveBeenCalled();
            expect(errorsOf(res).map(e => e.field)).toEqual(['warna']);
        }
    });

    it('400 jika warna bukan string (array atau objek)', () => {
        for (const warna of [['biru'], { a: 1 }, 5]) {
            const { res } = run({ ...validBody, warna });
            expect(res.status).toHaveBeenCalledWith(400);
        }
    });

    it('update: hanya mengirim warna sudah cukup', () => {
        const { req, next } = run({ warna: 'kuning' }, { partial: true });
        expect(next).toHaveBeenCalled();
        expect(req.body).toEqual({ warna: 'kuning' });
    });

    it('update: warna kosong (otomatis) dihitung sebagai perubahan', () => {
        const { req, next } = run({ warna: '' }, { partial: true });
        expect(next).toHaveBeenCalled();
        expect(req.body).toEqual({ warna: null });
    });
});
