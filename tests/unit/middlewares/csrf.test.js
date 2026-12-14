import { describe, it, expect, vi } from 'vitest';
import { createRequire } from 'node:module';
import { createMockRes } from '../../fixtures/materi.js';
const nodeRequire = createRequire(import.meta.url);
const { attachCsrf, csrfProtect } = nodeRequire('../../../middlewares/csrf');

const res = () => { const r = createMockRes(); r.locals = {}; r.type = vi.fn().mockReturnValue(r); return r; };
const req = ({ method = 'POST', url = '/form', header, body, token = 'token-sesi-benar' } = {}) => ({
    method, originalUrl: url, body, session: token === null ? {} : { csrfToken: token },
    get: (nama) => (nama.toLowerCase() === 'x-csrf-token' ? header : undefined)
});

describe('attachCsrf', () => {
    it('membuat token acak sekali per sesi dan menaruhnya di res.locals', () => {
        const r1 = req({ token: null }); const s = res(); const next = vi.fn();
        attachCsrf(r1, s, next);
        expect(typeof r1.session.csrfToken).toBe('string');
        expect(r1.session.csrfToken.length).toBeGreaterThanOrEqual(40);
        expect(s.locals.csrfToken).toBe(r1.session.csrfToken);
        const awal = r1.session.csrfToken;
        attachCsrf(r1, res(), vi.fn());
        expect(r1.session.csrfToken).toBe(awal);
        expect(next).toHaveBeenCalledOnce();
    });

    it('sesi berbeda mendapat token berbeda', () => {
        const a = req({ token: null }); const b = req({ token: null });
        attachCsrf(a, res(), vi.fn()); attachCsrf(b, res(), vi.fn());
        expect(a.session.csrfToken).not.toBe(b.session.csrfToken);
    });
});

describe('csrfProtect', () => {
    it.each(['GET', 'HEAD', 'OPTIONS'])('%s tidak diperiksa', (method) => {
        const next = vi.fn();
        csrfProtect(req({ method }), res(), next);
        expect(next).toHaveBeenCalledOnce();
    });

    it.each(['POST', 'PUT', 'PATCH', 'DELETE'])('%s dengan token benar di header lolos', (method) => {
        const next = vi.fn();
        csrfProtect(req({ method, header: 'token-sesi-benar' }), res(), next);
        expect(next).toHaveBeenCalledOnce();
    });

    it('token benar di body form (_csrf) juga lolos', () => {
        const next = vi.fn();
        csrfProtect(req({ body: { _csrf: 'token-sesi-benar' } }), res(), next);
        expect(next).toHaveBeenCalledOnce();
    });

    it.each([
        ['tanpa token', {}],
        ['token salah', { header: 'token-salah' }],
        ['token beda panjang', { header: 'x' }],
        ['token di body salah', { body: { _csrf: 'salah' } }],
        ['token bukan string (array)', { body: { _csrf: ['token-sesi-benar'] } }]
    ])('ditolak 403: %s', (_nama, opsi) => {
        const r = res(); const next = vi.fn();
        csrfProtect(req(opsi), r, next);
        expect(r.status).toHaveBeenCalledWith(403);
        expect(next).not.toHaveBeenCalled();
    });

    it('sesi tanpa token tersimpan selalu ditolak (tidak cocok dengan "undefined")', () => {
        const r = res(); const next = vi.fn();
        csrfProtect(req({ token: null, header: 'undefined' }), r, next);
        expect(r.status).toHaveBeenCalledWith(403);
        expect(next).not.toHaveBeenCalled();
    });

    it('jalur /api dijawab JSON, jalur lain teks biasa', () => {
        const api = res(); csrfProtect(req({ url: '/api/materi' }), api, vi.fn());
        expect(api.json).toHaveBeenCalledWith({ success: false, message: expect.stringContaining('Token keamanan') });
        const halaman = res(); csrfProtect(req({ url: '/logout' }), halaman, vi.fn());
        expect(halaman.send).toHaveBeenCalledWith(expect.stringContaining('Token keamanan'));
    });
});
