import { describe, it, expect, vi } from 'vitest';
import { createRequire } from 'node:module';
import { createMockRes } from '../../fixtures/materi.js';
const nodeRequire = createRequire(import.meta.url);
const Materi = nodeRequire('../../../models/materiModel');
const uploadAccess = nodeRequire('../../../middlewares/uploadAccess');

const res = () => { const r = createMockRes(); r.type = vi.fn().mockReturnValue(r); return r; };
const jalankan = async (path, user, materi) => {
    const find = vi.spyOn(Materi, 'findOne').mockResolvedValue(materi);
    const r = res(); const next = vi.fn();
    await uploadAccess({ path, user }, r, next);
    return { r, next, find };
};

describe('uploadAccess', () => {
    const mhs = { id: 1, role: 'mahasiswa' };

    it('pemilik materi boleh membuka file', async () => {
        const { next, find } = await jalankan('/docs/dokumen-123-456.pdf', mhs, { id: 5, user_id: 1 });
        expect(next).toHaveBeenCalledOnce();
        expect(find.mock.calls[0][0].where).toEqual({ file_dokumen: '/uploads/docs/dokumen-123-456.pdf' });
    });

    it('admin boleh membuka file siapa pun', async () => {
        const { next } = await jalankan('/docs/dokumen-123-456.txt', { id: 99, role: 'admin' }, { id: 5, user_id: 1 });
        expect(next).toHaveBeenCalledOnce();
    });

    it('pengguna lain dijawab 404 (bukan 403)', async () => {
        const { r, next } = await jalankan('/docs/dokumen-123-456.pdf', { id: 2, role: 'mahasiswa' }, { id: 5, user_id: 1 });
        expect(r.status).toHaveBeenCalledWith(404);
        expect(next).not.toHaveBeenCalled();
    });

    it('file tanpa materi (yatim) atau materi tanpa pemilik ditolak untuk mahasiswa', async () => {
        expect((await jalankan('/docs/dokumen-1-2.pdf', mhs, null)).r.status).toHaveBeenCalledWith(404);
        expect((await jalankan('/docs/dokumen-1-2.pdf', mhs, { id: 5, user_id: null })).r.status).toHaveBeenCalledWith(404);
    });

    it.each([
        '/docs/legacy.html',
        '/docs/dokumen-1-2.html',
        '/docs/../../app.js',
        '/docs/dokumen-1-2.pdf/../x.pdf',
        '/other/dokumen-1-2.pdf',
        '/docs/',
        '/'
    ])('nama file di luar pola yang dibuat aplikasi ditolak tanpa query: %s', async (path) => {
        const { r, next, find } = await jalankan(path, mhs, { id: 5, user_id: 1 });
        expect(r.status).toHaveBeenCalledWith(404);
        expect(next).not.toHaveBeenCalled();
        expect(find).not.toHaveBeenCalled();
    });
});
