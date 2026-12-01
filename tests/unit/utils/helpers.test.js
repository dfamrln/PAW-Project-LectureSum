import { describe, it, expect } from 'vitest';
import { createRequire } from 'node:module';
const nodeRequire = createRequire(import.meta.url);
const { formatAiSummary } = nodeRequire('../../../utils/helpers');

describe('formatAiSummary', () => {
    it('mengembalikan string kosong untuk input kosong/null/undefined', () => {
        expect(formatAiSummary('')).toBe('');
        expect(formatAiSummary(null)).toBe('');
        expect(formatAiSummary(undefined)).toBe('');
    });

    it('mengubah **teks** menjadi <strong>', () => {
        expect(formatAiSummary('Ini **penting**')).toBe('Ini <strong class="text-gray-900">penting</strong>');
    });

    it('mengubah bullet "* poin" menjadi <li>', () => {
        const hasil = formatAiSummary('* Poin satu');
        expect(hasil).toContain('<li class="ml-4 list-disc text-gray-700">Poin satu</li>');
    });

    it('menghapus karakter tabel markdown (| dan ---)', () => {
        const hasil = formatAiSummary('| A | B |\n---\n| 1 | 2 |');
        expect(hasil).not.toContain('|');
        expect(hasil).not.toContain('---');
    });

    it('mengubah baris baru menjadi <br>', () => {
        expect(formatAiSummary('baris1\nbaris2')).toBe('baris1<br>baris2');
    });
});
