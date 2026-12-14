import { describe, it, expect, beforeEach } from 'vitest';
import { createRequire } from 'node:module';
const nodeRequire = createRequire(import.meta.url);
const limiter = nodeRequire('../../../utils/loginLimiter');

beforeEach(() => limiter.reset());

describe('utils/loginLimiter', () => {
    it('belum terkunci sebelum mencapai batas', () => {
        for (let i = 0; i < limiter.MAX_GAGAL - 1; i += 1) limiter.recordFailure('k');
        expect(limiter.isBlocked('k')).toBe(false);
    });

    it('terkunci setelah MAX_GAGAL kali gagal', () => {
        for (let i = 0; i < limiter.MAX_GAGAL; i += 1) limiter.recordFailure('k');
        expect(limiter.isBlocked('k')).toBe(true);
    });

    it('kunci berbeda tidak saling memengaruhi', () => {
        for (let i = 0; i < limiter.MAX_GAGAL; i += 1) limiter.recordFailure('a');
        expect(limiter.isBlocked('b')).toBe(false);
    });

    it('kunci terbuka lagi setelah jendela waktu lewat', () => {
        const mulai = 1_000_000;
        for (let i = 0; i < limiter.MAX_GAGAL; i += 1) limiter.recordFailure('k', mulai);
        expect(limiter.isBlocked('k', mulai + limiter.JENDELA_MS - 1)).toBe(true);
        expect(limiter.isBlocked('k', mulai + limiter.JENDELA_MS + 1)).toBe(false);
    });

    it('clear menghapus hitungan satu kunci, reset menghapus semuanya', () => {
        for (let i = 0; i < limiter.MAX_GAGAL; i += 1) { limiter.recordFailure('a'); limiter.recordFailure('b'); }
        limiter.clear('a');
        expect(limiter.isBlocked('a')).toBe(false);
        expect(limiter.isBlocked('b')).toBe(true);
        limiter.reset();
        expect(limiter.isBlocked('b')).toBe(false);
    });
});
