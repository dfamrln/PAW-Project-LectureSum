import { describe, it, expect } from 'vitest';
import { createRequire } from 'node:module';
const nodeRequire = createRequire(import.meta.url);
const { WARNA_VALID, WARNA_OTOMATIS, kunciKursus, warnaOtomatis, warnaKelompok } = nodeRequire('../../../utils/warna');

describe('utils/warna', () => {
    it('punya 7 warna dan "arang" (gelap) termasuk pilihan manual', () => {
        expect(WARNA_VALID).toEqual(['biru', 'kuning', 'jingga', 'hijau', 'merah-muda', 'ungu', 'arang']);
    });

    it('warna otomatis hanya memakai warna cerah (tanpa arang)', () => {
        expect(WARNA_OTOMATIS).not.toContain('arang');
        expect(WARNA_OTOMATIS).toHaveLength(6);
    });

    it('kunciKursus tidak membedakan kapital dan spasi tepi', () => {
        expect(kunciKursus('  Basis DATA ')).toBe('basis data');
        expect(kunciKursus(null)).toBe('');
    });

    it('warnaOtomatis konsisten untuk nama yang sama (kapital berbeda pun sama)', () => {
        expect(warnaOtomatis('Basis Data')).toBe(warnaOtomatis('basis data'));
        expect(warnaOtomatis(' Basis Data ')).toBe(warnaOtomatis('Basis Data'));
        expect(WARNA_OTOMATIS).toContain(warnaOtomatis('Jaringan Komputer'));
    });

    it('warnaOtomatis menyebar: banyak nama berbeda memakai lebih dari satu warna', () => {
        const nama = ['Basis Data', 'Jaringan Komputer', 'Pemrograman Web', 'Rekayasa Perangkat Lunak', 'Kalkulus', 'Fisika Dasar', 'Statistika', 'Algoritma'];
        expect(new Set(nama.map(warnaOtomatis)).size).toBeGreaterThan(2);
    });

    it('warnaKelompok memakai warna tersimpan jika valid', () => {
        expect(warnaKelompok('Basis Data', [{ warna: null }, { warna: 'arang' }])).toBe('arang');
    });

    it('warnaKelompok mengabaikan nilai tidak valid dan jatuh ke otomatis', () => {
        expect(warnaKelompok('Basis Data', [{ warna: 'merah-api' }, { warna: null }])).toBe(warnaOtomatis('Basis Data'));
        expect(warnaKelompok('Basis Data')).toBe(warnaOtomatis('Basis Data'));
    });
});
