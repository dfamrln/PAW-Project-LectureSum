import { describe, it, expect, vi, beforeEach } from 'vitest';
import request from 'supertest';
import { createRequire } from 'node:module';
import { PASSWORD_TES, penggunaTes, ambilToken } from '../fixtures/auth.js';

const nodeRequire = createRequire(import.meta.url);
const app = nodeRequire('../../app');
const User = nodeRequire('../../models/userModel');
const Materi = nodeRequire('../../models/materiModel');
const limiter = nodeRequire('../../utils/loginLimiter');
const { hashPassword } = nodeRequire('../../utils/password');

beforeEach(() => limiter.reset());

// Browser tiruan baru (tanpa sesi) + token CSRF dari halaman tertentu.
const browserBaru = async (halaman = '/login') => {
    const agent = request.agent(app);
    const res = await agent.get(halaman);
    return { agent, token: ambilToken(res.text), res };
};
const hashBenar = await hashPassword(PASSWORD_TES);
const palsukanLogin = (pengguna = penggunaTes.mahasiswa, ubah = {}) =>
    vi.spyOn(User, 'findOne').mockResolvedValue({ ...pengguna, password_hash: hashBenar, ...ubah });
const kirimLogin = (agent, token, email, password = PASSWORD_TES) =>
    agent.post('/login').type('form').send({ email, password, _csrf: token });

describe('Akses tanpa login', () => {
    it.each(['/', '/form', '/materi/1', '/admin', '/admin/materi'])('halaman %s dialihkan ke /login', async (url) => {
        const res = await request(app).get(url);
        expect(res.status).toBe(302);
        expect(res.headers.location).toBe('/login');
    });

    it.each([
        ['get', '/api/materi'],
        ['get', '/api/materi/1'],
    ])('API %s %s dijawab 401 JSON', async (metode, url) => {
        const res = await request(app)[metode](url);
        expect(res.status).toBe(401);
        expect(res.body).toEqual({ success: false, message: 'Silakan login terlebih dahulu.' });
    });

    it('API yang mengubah data tanpa sesi: ditolak (CSRF 403) sebelum menyentuh database', async () => {
        const create = vi.spyOn(Materi, 'create');
        const res = await request(app).post('/api/materi').send({ judul: 'x', mata_kuliah: 'y', pertemuan: 1 });
        expect(res.status).toBe(403);
        expect(create).not.toHaveBeenCalled();
    });

    it('dengan token CSRF tetapi tanpa login: 401', async () => {
        const agent = request.agent(app);
        const { body } = await agent.get('/api/csrf');
        const res = await agent.delete('/api/materi/1').set('X-CSRF-Token', body.csrfToken);
        expect(res.status).toBe(401);
    });

    it('/api/status dan /api/csrf terbuka tanpa login', async () => {
        expect((await request(app).get('/api/status')).status).toBe(200);
        const csrf = await request(app).get('/api/csrf');
        expect(csrf.status).toBe(200);
        expect(csrf.body.csrfToken).toMatch(/^[\w-]{40,}$/);
    });

    it('file unggahan tanpa login: 401', async () => {
        const res = await request(app).get('/uploads/docs/dokumen-1-2.pdf');
        expect(res.status).toBe(401);
    });

    it('file statis publik (CSS) tetap bisa dibuka tanpa login', async () => {
        expect((await request(app).get('/css/dashboard.css')).status).toBe(200);
    });
});

describe('Halaman login dan register', () => {
    it('GET /login: ada form, token CSRF di form dan di meta', async () => {
        const { res, token } = await browserBaru('/login');
        expect(res.status).toBe(200);
        expect(res.text).toContain('action="/login"');
        expect(token).toMatch(/^[\w-]{40,}$/);
        expect(res.text).toContain(`name="_csrf" value="${token}"`);
    });

    it('GET /register: ada form pendaftaran', async () => {
        const res = await request(app).get('/register');
        expect(res.status).toBe(200);
        expect(res.text).toContain('action="/register"');
        expect(res.text).toContain('name="konfirmasi"');
    });

    it('cookie sesi: httpOnly dan SameSite=Lax', async () => {
        const res = await request(app).get('/login');
        const cookie = res.headers['set-cookie'].find((c) => c.startsWith('lecturesum.sid='));
        expect(cookie).toMatch(/HttpOnly/i);
        expect(cookie).toMatch(/SameSite=Lax/i);
    });

    it('halaman login membawa header keamanan dan CSP', async () => {
        const res = await request(app).get('/login');
        expect(res.headers['content-security-policy']).toContain("default-src 'self'");
        expect(res.headers['x-frame-options']).toBe('DENY');
    });
});

describe('POST /register', () => {
    const isian = { nama: 'Dewi Amelia', email: 'dewi@kampus.id', password: 'rahasia-123', konfirmasi: 'rahasia-123' };
    const daftar = async (body, token) => {
        const { agent, token: t } = await browserBaru('/register');
        return { agent, res: await agent.post('/register').type('form').send({ ...body, _csrf: token === undefined ? t : token }) };
    };

    it('berhasil: akun mahasiswa dibuat, diarahkan ke /login dengan pesan sekali tampil', async () => {
        vi.spyOn(User, 'findOne').mockResolvedValue(null);
        const create = vi.spyOn(User, 'create').mockResolvedValue({ id: 5 });
        const { agent, res } = await daftar(isian);
        expect(res.status).toBe(302);
        expect(res.headers.location).toBe('/login');
        expect(create.mock.calls[0][0]).toMatchObject({ nama: 'Dewi Amelia', email: 'dewi@kampus.id', role: 'mahasiswa' });
        const login = await agent.get('/login');
        expect(login.text).toContain('Akun dibuat. Silakan masuk.');
        expect((await agent.get('/login')).text).not.toContain('Akun dibuat. Silakan masuk.');
    });

    it('privilege escalation: role=admin di form diabaikan, akun tetap mahasiswa', async () => {
        vi.spyOn(User, 'findOne').mockResolvedValue(null);
        const create = vi.spyOn(User, 'create').mockResolvedValue({ id: 5 });
        await daftar({ ...isian, role: 'admin', aktif: 'true' });
        expect(create.mock.calls[0][0].role).toBe('mahasiswa');
    });

    it('password disimpan ter-hash, bukan teks asli', async () => {
        vi.spyOn(User, 'findOne').mockResolvedValue(null);
        const create = vi.spyOn(User, 'create').mockResolvedValue({ id: 5 });
        await daftar(isian);
        expect(JSON.stringify(create.mock.calls[0][0])).not.toContain('rahasia-123');
    });

    it('tanpa token CSRF: 403 dan tidak ada akun dibuat', async () => {
        const create = vi.spyOn(User, 'create');
        const { res } = await daftar(isian, null);
        expect(res.status).toBe(403);
        expect(create).not.toHaveBeenCalled();
    });

    it('validasi gagal: 400, pesan tampil, isian nama dan email dipertahankan (password tidak)', async () => {
        const { res } = await daftar({ ...isian, password: 'pendek', konfirmasi: 'beda' });
        expect(res.status).toBe(400);
        expect(res.text).toContain('Password harus 8 sampai 128 karakter.');
        expect(res.text).toContain('value="Dewi Amelia"');
        expect(res.text).not.toContain('pendek');
    });

    it('email sudah terdaftar: 409', async () => {
        vi.spyOn(User, 'findOne').mockResolvedValue({ id: 1 });
        const { res } = await daftar(isian);
        expect(res.status).toBe(409);
        expect(res.text).toContain('Email ini sudah terdaftar');
    });

    it('nama berisi HTML tidak dieksekusi: dibersihkan saat disimpan dan di-escape saat ditampilkan kembali', async () => {
        const create = vi.spyOn(User, 'create');
        const { res } = await daftar({ ...isian, nama: '"><script>alert(1)</script>', password: 'x' });
        expect(res.status).toBe(400);
        expect(res.text).not.toContain('<script>alert(1)</script>');
        expect(res.text).toContain('&lt;script&gt;alert(1)&lt;/script&gt;');
        expect(create).not.toHaveBeenCalled();
    });
});

describe('POST /login', () => {
    it('berhasil sebagai mahasiswa: diarahkan ke /, lalu dashboard terbuka', async () => {
        palsukanLogin();
        const { agent, token } = await browserBaru();
        const res = await kirimLogin(agent, token, penggunaTes.mahasiswa.email);
        expect(res.status).toBe(302);
        expect(res.headers.location).toBe('/');
        vi.spyOn(Materi, 'findAll').mockResolvedValue([]);
        const dashboard = await agent.get('/');
        expect(dashboard.status).toBe(200);
        expect(dashboard.text).toContain(penggunaTes.mahasiswa.nama);
        expect(dashboard.text).not.toContain('href="/admin"');
    });

    it('berhasil sebagai admin: diarahkan ke /admin dan menu Admin muncul', async () => {
        palsukanLogin(penggunaTes.admin);
        const { agent, token } = await browserBaru();
        const res = await kirimLogin(agent, token, penggunaTes.admin.email);
        expect(res.headers.location).toBe('/admin');
        vi.spyOn(User, 'findAll').mockResolvedValue([]);
        vi.spyOn(Materi, 'findAll').mockResolvedValue([]);
        const halaman = await agent.get('/admin');
        expect(halaman.status).toBe(200);
        expect(halaman.text).toContain('href="/admin"');
    });

    it('id sesi diganti setelah login (mencegah session fixation) dan token CSRF baru', async () => {
        palsukanLogin();
        const { agent, token, res: sebelum } = await browserBaru();
        const sidSebelum = sebelum.headers['set-cookie'][0].split(';')[0];
        const hasil = await kirimLogin(agent, token, penggunaTes.mahasiswa.email);
        const sidSesudah = hasil.headers['set-cookie'].find((c) => c.startsWith('lecturesum.sid=')).split(';')[0];
        expect(sidSesudah).not.toBe(sidSebelum);
        const tokenBaru = (await agent.get('/api/csrf')).body.csrfToken;
        expect(tokenBaru).not.toBe(token);
    });

    it('password salah dan email tidak terdaftar menghasilkan pesan yang sama (401)', async () => {
        vi.spyOn(User, 'findOne').mockResolvedValue({ ...penggunaTes.mahasiswa, password_hash: hashBenar });
        const a = await browserBaru();
        const salah = await kirimLogin(a.agent, a.token, penggunaTes.mahasiswa.email, 'password-salah');
        User.findOne.mockResolvedValue(null);
        const b = await browserBaru();
        const tidakAda = await kirimLogin(b.agent, b.token, 'tidak-ada@kampus.id');
        expect(salah.status).toBe(401);
        expect(tidakAda.status).toBe(401);
        expect(salah.text).toContain('Email atau password salah.');
        expect(tidakAda.text).toContain('Email atau password salah.');
    });

    it('akun nonaktif: 403 dengan pesan, tidak ada sesi login', async () => {
        palsukanLogin(penggunaTes.mahasiswa, { aktif: false });
        const { agent, token } = await browserBaru();
        const res = await kirimLogin(agent, token, penggunaTes.mahasiswa.email);
        expect(res.status).toBe(403);
        expect(res.text).toContain('dinonaktifkan');
        expect((await agent.get('/')).status).toBe(302);
    });

    it('tanpa token CSRF: 403', async () => {
        palsukanLogin();
        const { agent } = await browserBaru();
        const res = await kirimLogin(agent, 'token-palsu', penggunaTes.mahasiswa.email);
        expect(res.status).toBe(403);
    });

    it('validasi bentuk input: email dan password kosong menghasilkan 400', async () => {
        const { agent, token } = await browserBaru();
        const res = await agent.post('/login').type('form').send({ _csrf: token });
        expect(res.status).toBe(400);
        expect(res.text).toContain('Email wajib diisi.');
    });

    it('5 kali gagal mengunci kombinasi IP + email: percobaan ke-6 dijawab 429 walau password benar', async () => {
        const find = vi.spyOn(User, 'findOne').mockResolvedValue({ ...penggunaTes.mahasiswa, password_hash: hashBenar });
        const { agent, token } = await browserBaru();
        for (let i = 0; i < limiter.MAX_GAGAL; i += 1) {
            expect((await kirimLogin(agent, token, penggunaTes.mahasiswa.email, 'salah-terus')).status).toBe(401);
        }
        find.mockClear();
        const terkunci = await kirimLogin(agent, token, penggunaTes.mahasiswa.email, PASSWORD_TES);
        expect(terkunci.status).toBe(429);
        expect(terkunci.text).toContain('Terlalu banyak percobaan');
        expect(find).not.toHaveBeenCalled();
    });

    it('penguncian per email: email lain tidak ikut terkunci', async () => {
        vi.spyOn(User, 'findOne').mockResolvedValue({ ...penggunaTes.lain, password_hash: hashBenar });
        const { agent, token } = await browserBaru();
        for (let i = 0; i < limiter.MAX_GAGAL; i += 1) await kirimLogin(agent, token, 'korban@kampus.id', 'salah-terus');
        expect((await kirimLogin(agent, token, 'korban@kampus.id')).status).toBe(429);
        expect((await kirimLogin(agent, token, penggunaTes.lain.email)).status).toBe(302);
    });

    it('login berhasil menghapus hitungan gagal sebelumnya', async () => {
        palsukanLogin();
        const { agent, token } = await browserBaru();
        for (let i = 0; i < limiter.MAX_GAGAL - 1; i += 1) await kirimLogin(agent, token, penggunaTes.mahasiswa.email, 'salah');
        expect((await kirimLogin(agent, token, penggunaTes.mahasiswa.email)).status).toBe(302);
        // Jika hitungan lama tidak dihapus, empat kegagalan lagi (total 8) pasti memicu 429.
        const b = await browserBaru();
        for (let i = 0; i < limiter.MAX_GAGAL - 1; i += 1) {
            expect((await kirimLogin(b.agent, b.token, penggunaTes.mahasiswa.email, 'salah')).status).toBe(401);
        }
    });

    it('/login dan /register saat sudah login dialihkan', async () => {
        palsukanLogin();
        const { agent, token } = await browserBaru();
        await kirimLogin(agent, token, penggunaTes.mahasiswa.email);
        expect((await agent.get('/login')).headers.location).toBe('/');
        expect((await agent.get('/register')).headers.location).toBe('/');
    });
});

describe('Sesi berjalan', () => {
    it('akun dinonaktifkan admin saat sedang login: request berikutnya langsung ditolak', async () => {
        palsukanLogin();
        const { agent, token } = await browserBaru();
        await kirimLogin(agent, token, penggunaTes.mahasiswa.email);
        vi.spyOn(Materi, 'findAll').mockResolvedValue([]);
        expect((await agent.get('/')).status).toBe(200);
        vi.spyOn(User, 'findByPk').mockResolvedValue({ ...penggunaTes.mahasiswa, aktif: false });
        const res = await agent.get('/');
        expect(res.status).toBe(302);
        expect(res.headers.location).toBe('/login');
    });

    it('peran diturunkan saat sedang login: akses /admin langsung hilang', async () => {
        palsukanLogin(penggunaTes.admin);
        const { agent, token } = await browserBaru();
        await kirimLogin(agent, token, penggunaTes.admin.email);
        vi.spyOn(User, 'findByPk').mockResolvedValue({ ...penggunaTes.admin, role: 'mahasiswa' });
        expect((await agent.get('/admin')).status).toBe(403);
    });
});

describe('POST /logout', () => {
    it('mengakhiri sesi: halaman berikutnya meminta login lagi', async () => {
        palsukanLogin();
        const { agent, token } = await browserBaru();
        await kirimLogin(agent, token, penggunaTes.mahasiswa.email);
        const tokenSesi = (await agent.get('/api/csrf')).body.csrfToken;
        const res = await agent.post('/logout').type('form').send({ _csrf: tokenSesi });
        expect(res.status).toBe(302);
        expect(res.headers.location).toBe('/login');
        expect((await agent.get('/')).headers.location).toBe('/login');
    });

    it('tanpa token CSRF: 403 dan tetap login (mencegah logout paksa dari situs lain)', async () => {
        palsukanLogin();
        const { agent, token } = await browserBaru();
        await kirimLogin(agent, token, penggunaTes.mahasiswa.email);
        const res = await agent.post('/logout').type('form').send({});
        expect(res.status).toBe(403);
        vi.spyOn(Materi, 'findAll').mockResolvedValue([]);
        expect((await agent.get('/')).status).toBe(200);
    });
});

describe('CSRF pada API materi', () => {
    it('login tanpa header X-CSRF-Token: POST /api/materi ditolak 403', async () => {
        palsukanLogin();
        const { agent, token } = await browserBaru();
        await kirimLogin(agent, token, penggunaTes.mahasiswa.email);
        const create = vi.spyOn(Materi, 'create');
        const res = await agent.post('/api/materi').send({ judul: 'x', mata_kuliah: 'y', pertemuan: 1 });
        expect(res.status).toBe(403);
        expect(res.body.message).toContain('Token keamanan');
        expect(create).not.toHaveBeenCalled();
    });

    it('token milik sesi lain tidak berlaku', async () => {
        palsukanLogin();
        const a = await browserBaru();
        await kirimLogin(a.agent, a.token, penggunaTes.mahasiswa.email);
        const tokenOrangLain = (await request(app).get('/api/csrf')).body.csrfToken;
        const res = await a.agent.delete('/api/materi/1').set('X-CSRF-Token', tokenOrangLain);
        expect(res.status).toBe(403);
    });
});
