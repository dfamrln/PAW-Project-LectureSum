import { describe, it, expect, vi, beforeAll } from 'vitest';
import { createRequire } from 'node:module';
import { loginAgent, penggunaById } from '../fixtures/auth.js';

const nodeRequire = createRequire(import.meta.url);
const User = nodeRequire('../../models/userModel');
const Materi = nodeRequire('../../models/materiModel');

let admin; let mahasiswa;
beforeAll(async () => {
    admin = await loginAgent('admin');
    mahasiswa = await loginAgent('mahasiswa');
});

// Pengguna sasaran palsu. findByPk tetap mengenali admin yang sedang login (id 99) agar sesi valid.
const sasaran = (data = {}) => {
    const target = { id: 5, nama: 'Budi', email: 'budi@kampus.test', role: 'mahasiswa', aktif: true, update: vi.fn().mockResolvedValue(true), ...data };
    vi.spyOn(User, 'findByPk').mockImplementation(async (id) => (String(id) === String(target.id) ? target : penggunaById(id)));
    return target;
};
const adminAktif = (jumlah) => vi.spyOn(User, 'count').mockResolvedValue(jumlah);
const flashSetelah = async (api) => (await api.get('/admin')).text;

describe('Hak akses halaman admin', () => {
    it.each([
        ['get', '/admin'],
        ['get', '/admin/materi'],
        ['post', '/admin/pengguna/5/aktif'],
        ['post', '/admin/pengguna/5/role'],
        ['post', '/admin/materi/1/hapus'],
        ['post', '/admin/materi/1/pemilik']
    ])('mahasiswa tidak bisa %s %s (403) dan database tidak disentuh', async (metode, url) => {
        const update = vi.spyOn(Materi, 'update');
        const destroy = vi.spyOn(Materi, 'destroy');
        const res = await mahasiswa[metode](url).type('form').send({ aktif: 'false', role: 'admin', user_id: '1' });
        expect(res.status).toBe(403);
        expect(update).not.toHaveBeenCalled();
        expect(destroy).not.toHaveBeenCalled();
    });

    it('id bukan angka ditolak sebelum menyentuh database', async () => {
        const find = vi.spyOn(User, 'findByPk');
        const res = await admin.post('/admin/pengguna/abc/aktif').type('form').send({ aktif: 'false' });
        expect(res.status).toBe(404);
        expect(find.mock.calls.filter(([id]) => id === 'abc')).toHaveLength(0);
    });

    it('POST admin tanpa token CSRF ditolak 403 walau yang login admin', async () => {
        const target = sasaran();
        const res = await admin.agent.post('/admin/pengguna/5/aktif').type('form').send({ aktif: 'false' });
        expect(res.status).toBe(403);
        expect(target.update).not.toHaveBeenCalled();
    });
});

describe('GET /admin', () => {
    it('menampilkan daftar pengguna dan statistik', async () => {
        vi.spyOn(User, 'findAll').mockResolvedValue([
            { id: 1, nama: 'Mahasiswa Satu', email: 'satu@kampus.test', role: 'mahasiswa', aktif: true, createdAt: new Date() },
            { id: 99, nama: 'Admin Tes', email: 'admin@kampus.test', role: 'admin', aktif: true, createdAt: new Date() },
            { id: 3, nama: 'Nonaktif', email: 'non@kampus.test', role: 'mahasiswa', aktif: false, createdAt: new Date() }
        ]);
        vi.spyOn(Materi, 'findAll').mockResolvedValue([
            { user_id: 1, materi: '4', ringkasan: '3' },
            { user_id: null, materi: '2', ringkasan: '0' }
        ]);
        const res = await admin.get('/admin');
        expect(res.status).toBe(200);
        expect(res.text).toContain('satu@kampus.test');
        expect(res.text).toContain('non@kampus.test');
        expect(res.text).not.toContain('password_hash');
    });

    it('email dan nama pengguna di-escape (tidak ada XSS tersimpan)', async () => {
        vi.spyOn(User, 'findAll').mockResolvedValue([
            { id: 7, nama: '<img src=x onerror=alert(1)>', email: 'x@kampus.test', role: 'mahasiswa', aktif: true, createdAt: new Date() }
        ]);
        vi.spyOn(Materi, 'findAll').mockResolvedValue([]);
        const res = await admin.get('/admin');
        expect(res.text).not.toContain('<img src=x onerror=alert(1)>');
        expect(res.text).toContain('&lt;img src=x onerror=alert(1)&gt;');
    });

    it('error database dijawab 500 tanpa membocorkan detail', async () => {
        vi.spyOn(User, 'findAll').mockRejectedValue(new Error('rahasia: koneksi db gagal'));
        vi.spyOn(Materi, 'findAll').mockResolvedValue([]);
        vi.spyOn(console, 'error').mockImplementation(() => {});
        const res = await admin.get('/admin');
        expect(res.status).toBe(500);
        expect(res.text).not.toContain('rahasia');
    });
});

describe('GET /admin/materi', () => {
    it('menampilkan semua materi beserta pemilik, dan pilihan pemilik hanya akun aktif', async () => {
        const dipakai = vi.spyOn(User, 'findAll').mockResolvedValue([{ id: 1, nama: 'Mahasiswa Satu', email: 'satu@kampus.test' }]);
        vi.spyOn(Materi, 'findAll').mockResolvedValue([
            { id: 1, judul: 'Routing', mata_kuliah: 'Jarkom', pertemuan: 2, createdAt: new Date(), pemilik: { id: 1, nama: 'Mahasiswa Satu', email: 'satu@kampus.test' } },
            { id: 2, judul: 'Materi Lama', mata_kuliah: 'PAW', pertemuan: 1, createdAt: new Date(), pemilik: null }
        ]);
        const res = await admin.get('/admin/materi');
        expect(res.status).toBe(200);
        expect(res.text).toContain('Routing');
        expect(res.text).toContain('Materi Lama');
        expect(dipakai.mock.calls[0][0].where).toEqual({ aktif: true });
    });
});

describe('POST /admin/pengguna/:id/aktif', () => {
    it('menonaktifkan mahasiswa dan memberi pesan sukses', async () => {
        const target = sasaran();
        adminAktif(1);
        const res = await admin.post('/admin/pengguna/5/aktif').type('form').send({ aktif: 'false' });
        expect(res.status).toBe(302);
        expect(res.headers.location).toBe('/admin');
        expect(target.update).toHaveBeenCalledWith({ aktif: false });
    });

    it('mengaktifkan kembali', async () => {
        const target = sasaran({ aktif: false });
        const res = await admin.post('/admin/pengguna/5/aktif').type('form').send({ aktif: 'true' });
        expect(target.update).toHaveBeenCalledWith({ aktif: true });
        expect(res.status).toBe(302);
    });

    it('admin tidak bisa menonaktifkan dirinya sendiri', async () => {
        const update = vi.fn();
        vi.spyOn(User, 'findByPk').mockImplementation(async (id) => ({ ...penggunaById(id), update }));
        await admin.post('/admin/pengguna/99/aktif').type('form').send({ aktif: 'false' });
        expect(update).not.toHaveBeenCalled();
    });

    it('admin aktif terakhir tidak bisa dinonaktifkan oleh admin lain', async () => {
        const target = sasaran({ id: 8, role: 'admin' });
        adminAktif(1);
        await admin.post('/admin/pengguna/8/aktif').type('form').send({ aktif: 'false' });
        expect(target.update).not.toHaveBeenCalled();
    });

    it('admin boleh dinonaktifkan jika masih ada admin aktif lain', async () => {
        const target = sasaran({ id: 8, role: 'admin' });
        adminAktif(2);
        await admin.post('/admin/pengguna/8/aktif').type('form').send({ aktif: 'false' });
        expect(target.update).toHaveBeenCalledWith({ aktif: false });
    });

    it('nilai selain "true" diperlakukan sebagai nonaktif (tidak ada kebetulan jadi aktif)', async () => {
        const target = sasaran();
        adminAktif(1);
        await admin.post('/admin/pengguna/5/aktif').type('form').send({ aktif: '1; DROP TABLE users' });
        expect(target.update).toHaveBeenCalledWith({ aktif: false });
    });

    it('pengguna tidak ada: kembali ke /admin tanpa error', async () => {
        vi.spyOn(User, 'findByPk').mockImplementation(async (id) => penggunaById(id));
        const res = await admin.post('/admin/pengguna/12345/aktif').type('form').send({ aktif: 'false' });
        expect(res.status).toBe(302);
        expect(res.headers.location).toBe('/admin');
    });

    it('error database dijawab 500', async () => {
        const target = sasaran();
        target.update.mockRejectedValue(new Error('db'));
        adminAktif(1);
        vi.spyOn(console, 'error').mockImplementation(() => {});
        expect((await admin.post('/admin/pengguna/5/aktif').type('form').send({ aktif: 'false' })).status).toBe(500);
    });
});

describe('POST /admin/pengguna/:id/role', () => {
    it('menaikkan mahasiswa menjadi admin', async () => {
        const target = sasaran();
        const res = await admin.post('/admin/pengguna/5/role').type('form').send({ role: 'admin' });
        expect(res.status).toBe(302);
        expect(target.update).toHaveBeenCalledWith({ role: 'admin' });
    });

    it('peran di luar daftar ditolak', async () => {
        const target = sasaran();
        await admin.post('/admin/pengguna/5/role').type('form').send({ role: 'superuser' });
        expect(target.update).not.toHaveBeenCalled();
    });

    it('admin tidak bisa mengubah peran sendiri', async () => {
        const update = vi.fn();
        vi.spyOn(User, 'findByPk').mockImplementation(async (id) => ({ ...penggunaById(id), update }));
        await admin.post('/admin/pengguna/99/role').type('form').send({ role: 'mahasiswa' });
        expect(update).not.toHaveBeenCalled();
    });

    it('admin aktif terakhir tidak bisa diturunkan', async () => {
        const target = sasaran({ id: 8, role: 'admin' });
        adminAktif(1);
        await admin.post('/admin/pengguna/8/role').type('form').send({ role: 'mahasiswa' });
        expect(target.update).not.toHaveBeenCalled();
    });

    it('admin diturunkan jika masih ada admin aktif lain', async () => {
        const target = sasaran({ id: 8, role: 'admin' });
        adminAktif(2);
        await admin.post('/admin/pengguna/8/role').type('form').send({ role: 'mahasiswa' });
        expect(target.update).toHaveBeenCalledWith({ role: 'mahasiswa' });
    });
});

describe('POST /admin/materi/:id/hapus', () => {
    it('admin boleh menghapus materi siapa pun', async () => {
        const destroy = vi.spyOn(Materi, 'destroy').mockResolvedValue(1);
        const res = await admin.post('/admin/materi/3/hapus').type('form').send({});
        expect(res.status).toBe(302);
        expect(res.headers.location).toBe('/admin/materi');
        expect(destroy).toHaveBeenCalledWith({ where: { id: '3' } });
    });

    it('materi tidak ada: tetap kembali ke daftar', async () => {
        vi.spyOn(Materi, 'destroy').mockResolvedValue(0);
        const res = await admin.post('/admin/materi/999/hapus').type('form').send({});
        expect(res.status).toBe(302);
    });
});

describe('POST /admin/materi/:id/pemilik', () => {
    it('menetapkan pemilik materi lama', async () => {
        const update = vi.fn().mockResolvedValue(true);
        vi.spyOn(Materi, 'findByPk').mockResolvedValue({ id: 2, user_id: null, update });
        sasaran({ id: 5 });
        const res = await admin.post('/admin/materi/2/pemilik').type('form').send({ user_id: '5' });
        expect(res.status).toBe(302);
        expect(update).toHaveBeenCalledWith({ user_id: 5 });
    });

    it.each(['', 'abc', '0', '-1', '1; DROP TABLE', '99999999999'])('user_id tidak valid (%s) ditolak', async (nilai) => {
        const update = vi.fn();
        vi.spyOn(Materi, 'findByPk').mockResolvedValue({ id: 2, update });
        sasaran({ id: 5 });
        await admin.post('/admin/materi/2/pemilik').type('form').send({ user_id: nilai });
        expect(update).not.toHaveBeenCalled();
    });

    it('pengguna tujuan tidak ada: ditolak', async () => {
        const update = vi.fn();
        vi.spyOn(Materi, 'findByPk').mockResolvedValue({ id: 2, update });
        vi.spyOn(User, 'findByPk').mockImplementation(async (id) => penggunaById(id));
        await admin.post('/admin/materi/2/pemilik').type('form').send({ user_id: '777' });
        expect(update).not.toHaveBeenCalled();
    });

    it('materi tidak ada: kembali ke daftar', async () => {
        vi.spyOn(Materi, 'findByPk').mockResolvedValue(null);
        const res = await admin.post('/admin/materi/2/pemilik').type('form').send({ user_id: '1' });
        expect(res.status).toBe(302);
    });
});

describe('Pesan flash di halaman admin', () => {
    it('pesan hasil aksi tampil sekali setelah redirect', async () => {
        sasaran();
        adminAktif(1);
        await admin.post('/admin/pengguna/5/aktif').type('form').send({ aktif: 'false' });
        vi.spyOn(User, 'findAll').mockResolvedValue([]);
        vi.spyOn(Materi, 'findAll').mockResolvedValue([]);
        expect(await flashSetelah(admin)).toContain('Budi dinonaktifkan.');
        expect(await flashSetelah(admin)).not.toContain('Budi dinonaktifkan.');
    });
});
