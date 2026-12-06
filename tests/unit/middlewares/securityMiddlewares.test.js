import { describe, it, expect, vi } from 'vitest';
import { createRequire } from 'node:module';
import multer from 'multer';
import { createMockRes } from '../../fixtures/materi.js';

const nodeRequire = createRequire(import.meta.url);
const securityHeaders = nodeRequire('../../../middlewares/securityHeaders');
const validateIdParam = nodeRequire('../../../middlewares/validateId');
const errorHandler = nodeRequire('../../../middlewares/errorHandler');

const mockHeaderRes = () => {
    const res = createMockRes();
    res.locals = {};
    res.headers = {};
    res.setHeader = vi.fn((k, v) => { res.headers[k] = v; });
    return res;
};

describe('securityHeaders', () => {
    it('mengatur CSP berbasis nonce tanpa unsafe-inline', () => {
        const res = mockHeaderRes();
        const next = vi.fn();
        securityHeaders({ path: '/' }, res, next);
        const csp = res.headers['Content-Security-Policy'];
        expect(csp).toContain("default-src 'self'");
        expect(csp).toContain(`script-src 'self' 'nonce-${res.locals.cspNonce}'`);
        expect(csp).toContain("object-src 'none'");
        expect(csp).toContain("frame-ancestors 'none'");
        expect(csp).not.toContain('unsafe-inline');
        expect(res.headers['X-Content-Type-Options']).toBe('nosniff');
        expect(res.headers['X-Frame-Options']).toBe('DENY');
        expect(next).toHaveBeenCalled();
    });

    it('nonce berbeda pada setiap request', () => {
        const a = mockHeaderRes(); const b = mockHeaderRes();
        securityHeaders({ path: '/' }, a, vi.fn());
        securityHeaders({ path: '/' }, b, vi.fn());
        expect(a.locals.cspNonce).not.toBe(b.locals.cspNonce);
        expect(a.locals.cspNonce.length).toBeGreaterThan(15);
    });

    it('file /uploads hanya mendapat nosniff (tanpa CSP)', () => {
        const res = mockHeaderRes();
        securityHeaders({ path: '/uploads/docs/a.pdf' }, res, vi.fn());
        expect(res.headers['X-Content-Type-Options']).toBe('nosniff');
        expect(res.headers['Content-Security-Policy']).toBeUndefined();
    });
});

describe('validateIdParam', () => {
    it('lanjut jika id valid', () => {
        const next = vi.fn();
        validateIdParam('json')({}, createMockRes(), next, '12');
        expect(next).toHaveBeenCalled();
    });
    it('mode json: 400 untuk id tidak valid', () => {
        const res = createMockRes(); const next = vi.fn();
        validateIdParam('json')({}, res, next, "1' OR '1'='1");
        expect(res.status).toHaveBeenCalledWith(400);
        expect(next).not.toHaveBeenCalled();
    });
    it('mode text: 404 untuk id tidak valid', () => {
        const res = createMockRes();
        validateIdParam('text')({}, res, vi.fn(), 'abc');
        expect(res.status).toHaveBeenCalledWith(404);
        expect(res.send).toHaveBeenCalledWith('Materi tidak ditemukan');
    });
    it('default mode adalah json', () => {
        const res = createMockRes();
        validateIdParam()({}, res, vi.fn(), 'x');
        expect(res.status).toHaveBeenCalledWith(400);
    });
});

describe('errorHandler', () => {
    const resWithType = () => { const r = createMockRes(); r.type = vi.fn().mockReturnValue(r); return r; };

    it('error tak dikenal -> 500 pesan umum, detail tidak bocor', () => {
        const res = resWithType();
        errorHandler(new Error('password=rahasia host=db.internal'), { originalUrl: '/api/materi' }, res, vi.fn());
        expect(res.status).toHaveBeenCalledWith(500);
        expect(res.json).toHaveBeenCalledWith({ success: false, message: 'Terjadi kesalahan pada server.' });
    });
    it('MulterError LIMIT_FILE_SIZE -> 400', () => {
        const res = resWithType();
        errorHandler(new multer.MulterError('LIMIT_FILE_SIZE'), { originalUrl: '/api/materi' }, res, vi.fn());
        expect(res.status).toHaveBeenCalledWith(400);
        expect(res.json.mock.calls[0][0].message).toContain('10 MB');
    });
    it('MulterError lain -> 400 pesan umum upload', () => {
        const res = resWithType();
        errorHandler(new multer.MulterError('LIMIT_UNEXPECTED_FILE'), { originalUrl: '/api/materi' }, res, vi.fn());
        expect(res.json.mock.calls[0][0].message).toBe('Upload file tidak valid.');
    });
    it('error filter upload -> 400 dengan pesan aslinya', () => {
        const res = resWithType();
        const err = Object.assign(new Error('Format tidak didukung.'), { isUploadError: true });
        errorHandler(err, { originalUrl: '/api/materi' }, res, vi.fn());
        expect(res.status).toHaveBeenCalledWith(400);
        expect(res.json.mock.calls[0][0].message).toBe('Format tidak didukung.');
    });
    it('JSON rusak -> 400, terlalu besar -> 413', () => {
        const a = resWithType(); const b = resWithType();
        errorHandler(Object.assign(new Error('x'), { type: 'entity.parse.failed' }), { originalUrl: '/api/x' }, a, vi.fn());
        errorHandler(Object.assign(new Error('x'), { type: 'entity.too.large' }), { originalUrl: '/api/x' }, b, vi.fn());
        expect(a.status).toHaveBeenCalledWith(400);
        expect(b.status).toHaveBeenCalledWith(413);
    });
    it('halaman non-API dibalas teks biasa', () => {
        const res = resWithType();
        errorHandler(new Error('boom'), { originalUrl: '/materi/1' }, res, vi.fn());
        expect(res.status).toHaveBeenCalledWith(500);
        expect(res.send).toHaveBeenCalledWith('Terjadi kesalahan pada server.');
    });
    it('meneruskan error jika header sudah terkirim', () => {
        const next = vi.fn(); const err = new Error('x');
        errorHandler(err, { originalUrl: '/api' }, { headersSent: true }, next);
        expect(next).toHaveBeenCalledWith(err);
    });
});
