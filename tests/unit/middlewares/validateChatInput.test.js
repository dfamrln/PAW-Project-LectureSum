import { describe, it, expect, vi } from 'vitest';
import { createRequire } from 'node:module';
import { createMockRes } from '../../fixtures/materi.js';
const nodeRequire = createRequire(import.meta.url);
const validateChatInput = nodeRequire('../../../middlewares/validateChatInput');

describe('validateChatInput middleware', () => {
    it('memanggil next() untuk pesan valid', () => {
        const res = createMockRes();
        const next = vi.fn();
        validateChatInput({ body: { message: 'Halo' } }, res, next);
        expect(next).toHaveBeenCalledOnce();
        expect(res.status).not.toHaveBeenCalled();
    });

    it.each([
        ['undefined', undefined],
        ['string kosong', ''],
        ['hanya spasi', '    ']
    ])('menolak pesan %s dengan status 400', (_label, message) => {
        const res = createMockRes();
        const next = vi.fn();
        validateChatInput({ body: { message } }, res, next);
        expect(res.status).toHaveBeenCalledWith(400);
        expect(res.json).toHaveBeenCalledWith({ success: false, message: 'Pesan tidak boleh kosong.' });
        expect(next).not.toHaveBeenCalled();
    });

    it('menerima pesan tepat 500 karakter', () => {
        const next = vi.fn();
        validateChatInput({ body: { message: 'a'.repeat(500) } }, createMockRes(), next);
        expect(next).toHaveBeenCalledOnce();
    });

    it('menolak pesan lebih dari 500 karakter', () => {
        const res = createMockRes();
        const next = vi.fn();
        validateChatInput({ body: { message: 'a'.repeat(501) } }, res, next);
        expect(res.status).toHaveBeenCalledWith(400);
        expect(res.json).toHaveBeenCalledWith({ success: false, message: 'Pesan terlalu panjang. Maksimal 500 karakter.' });
        expect(next).not.toHaveBeenCalled();
    });
});