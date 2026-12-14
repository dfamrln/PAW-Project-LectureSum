import { describe, it, expect, vi } from 'vitest';
import { createRequire } from 'node:module';
import { createMockRes } from '../../fixtures/materi.js';
import { penggunaTes } from '../../fixtures/auth.js';
const nodeRequire = createRequire(import.meta.url);
const User = nodeRequire('../../../models/userModel');
const { loadUser, requireLogin, requireAdmin } = nodeRequire('../../../middlewares/auth');

const res = () => { const r = createMockRes(); r.locals = {}; r.redirect = vi.fn(); r.type = vi.fn().mockReturnValue(r); return r; };

describe('loadUser', () => {
    it('tanpa sesi login: req.user null dan database tidak disentuh', async () => {
        const r = res(); const next = vi.fn(); const req = { session: {} };
        await loadUser(req, r, next);
        expect(req.user).toBeNull();
        expect(r.locals.user).toBeNull();
        expect(User.findByPk).not.toHaveBeenCalled();
        expect(next).toHaveBeenCalledOnce();
    });

    it('sesi valid: req.user dan res.locals.user berisi data pengguna dari database', async () => {
        const r = res(); const next = vi.fn(); const req = { session: { userId: 1 } };
        await loadUser(req, r, next);
        expect(req.user).toEqual({ id: 1, nama: penggunaTes.mahasiswa.nama, email: penggunaTes.mahasiswa.email, role: 'mahasiswa' });
        expect(r.locals.user).toBe(req.user);
    });

    it('akun dinonaktifkan: sesi dianggap tidak login dan userId dibuang', async () => {
        User.findByPk.mockResolvedValue({ ...penggunaTes.mahasiswa, aktif: false });
        const r = res(); const req = { session: { userId: 1 } };
        await loadUser(req, r, vi.fn());
        expect(req.user).toBeNull();
        expect(req.session.userId).toBeUndefined();
    });

    it('akun sudah tidak ada di database: dianggap tidak login', async () => {
        User.findByPk.mockResolvedValue(null);
        const req = { session: { userId: 404 } };
        await loadUser(req, res(), vi.fn());
        expect(req.user).toBeNull();
        expect(req.session.userId).toBeUndefined();
    });

    it('pesan flash dipindah ke res.locals lalu dihapus dari sesi (tampil sekali)', async () => {
        const r = res(); const req = { session: { flash: { tipe: 'sukses', teks: 'ok' } } };
        await loadUser(req, r, vi.fn());
        expect(r.locals.flash).toEqual({ tipe: 'sukses', teks: 'ok' });
        expect(req.session.flash).toBeUndefined();
    });

    it('error database diteruskan sebagai rejection (ditangani errorHandler)', async () => {
        User.findByPk.mockRejectedValue(new Error('DB down'));
        await expect(loadUser({ session: { userId: 1 } }, res(), vi.fn())).rejects.toThrow('DB down');
    });
});

describe('requireLogin', () => {
    it('lanjut jika sudah login', () => {
        const next = vi.fn();
        requireLogin('json')({ user: { id: 1 } }, res(), next);
        expect(next).toHaveBeenCalledOnce();
    });
    it('mode json: 401 dengan pesan JSON', () => {
        const r = res(); const next = vi.fn();
        requireLogin('json')({ user: null }, r, next);
        expect(r.status).toHaveBeenCalledWith(401);
        expect(r.json).toHaveBeenCalledWith({ success: false, message: 'Silakan login terlebih dahulu.' });
        expect(next).not.toHaveBeenCalled();
    });
    it('mode text: 401 teks biasa', () => {
        const r = res();
        requireLogin('text')({ user: null }, r, vi.fn());
        expect(r.status).toHaveBeenCalledWith(401);
        expect(r.send).toHaveBeenCalledWith('Silakan login terlebih dahulu.');
    });
    it('mode redirect (bawaan): diarahkan ke /login', () => {
        const r = res();
        requireLogin()({ user: null }, r, vi.fn());
        expect(r.redirect).toHaveBeenCalledWith('/login');
    });
});

describe('requireAdmin', () => {
    it('lanjut untuk admin', () => {
        const next = vi.fn();
        requireAdmin({ user: { id: 99, role: 'admin' } }, res(), next);
        expect(next).toHaveBeenCalledOnce();
    });
    it('mahasiswa ditolak 403 dan next tidak dipanggil', () => {
        const r = res(); const next = vi.fn();
        requireAdmin({ user: { id: 1, role: 'mahasiswa' } }, r, next);
        expect(r.status).toHaveBeenCalledWith(403);
        expect(r.render).toHaveBeenCalledWith('pesan', expect.objectContaining({ judul: 'Akses ditolak' }));
        expect(next).not.toHaveBeenCalled();
    });
    it('tanpa pengguna juga ditolak 403', () => {
        const r = res(); const next = vi.fn();
        requireAdmin({ user: null }, r, next);
        expect(r.status).toHaveBeenCalledWith(403);
        expect(next).not.toHaveBeenCalled();
    });
});
