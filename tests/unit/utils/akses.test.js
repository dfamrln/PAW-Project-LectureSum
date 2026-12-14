import { describe, it, expect } from 'vitest';
import { createRequire } from 'node:module';
const nodeRequire = createRequire(import.meta.url);
const { milikPengguna } = nodeRequire('../../../utils/akses');

describe('utils/akses.milikPengguna', () => {
    const user = { id: 1 };
    it('true jika user_id materi sama dengan id pengguna', () => {
        expect(milikPengguna({ user_id: 1 }, user)).toBe(true);
    });
    it('false untuk materi milik orang lain', () => {
        expect(milikPengguna({ user_id: 2 }, user)).toBe(false);
    });
    it('false untuk materi tanpa pemilik (null atau undefined)', () => {
        expect(milikPengguna({ user_id: null }, user)).toBe(false);
        expect(milikPengguna({}, user)).toBe(false);
    });
    it('false jika materi atau pengguna tidak ada', () => {
        expect(milikPengguna(null, user)).toBe(false);
        expect(milikPengguna({ user_id: 1 }, null)).toBe(false);
    });
    it('id bertipe string tidak dianggap sama (perbandingan ketat)', () => {
        expect(milikPengguna({ user_id: '1' }, user)).toBe(false);
    });
});
