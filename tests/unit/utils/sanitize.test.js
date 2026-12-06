import { describe, it, expect } from 'vitest';
import { createRequire } from 'node:module';
import { Op } from 'sequelize';

const nodeRequire = createRequire(import.meta.url);
const { stripHtml, sanitizeText, escapeLike, normalizeSearch, buildSearchWhere, isValidId } = nodeRequire('../../../utils/sanitize');

describe('sanitizeText', () => {
    it('menghapus spasi di awal dan akhir', () => {
        expect(sanitizeText('  Rizki Ramadan  ')).toBe('Rizki Ramadan');
    });
    it('merapikan spasi/tab/newline berlebih menjadi satu spasi', () => {
        expect(sanitizeText('Pemrograman \t  Web\n Lanjut')).toBe('Pemrograman Web Lanjut');
    });
    it('membuang tag HTML tetapi mempertahankan teksnya', () => {
        expect(sanitizeText('<b>tes</b>')).toBe('tes');
    });
    it('membuang <script> beserta isinya', () => {
        expect(sanitizeText("<script>alert('XSS dari ' + document.cookie)</script>Aman")).toBe('Aman');
    });
    it('membuang elemen dengan event handler (img onerror)', () => {
        expect(sanitizeText('<img src=x onerror=alert(1)>')).toBe('');
    });
    it('tidak bisa dikelabui tag bersarang', () => {
        expect(sanitizeText('<<script>script>alert(1)<</script>/script>')).not.toMatch(/<script/i);
    });
    it('membuang karakter kontrol dan NULL', () => {
        expect(sanitizeText('a\u0000b\u0007c')).toBe('abc');
    });
    it('tidak mengubah teks valid yang mengandung tanda < atau > biasa', () => {
        expect(sanitizeText('Nilai a < b dan c > d')).toBe('Nilai a < b dan c > d');
    });
});

describe('stripHtml', () => {
    it('membuang blok <style> beserta isinya', () => {
        expect(stripHtml('x<style>body{display:none}</style>y')).toBe('xy');
    });
});

describe('escapeLike', () => {
    it('meng-escape %, _ dan backslash', () => {
        expect(escapeLike('100%_a\\b')).toBe('100\\%\\_a\\\\b');
    });
});

describe('normalizeSearch', () => {
    it('trim dan membatasi panjang 100 karakter', () => {
        expect(normalizeSearch('  web  ')).toBe('web');
        expect(normalizeSearch('a'.repeat(300))).toHaveLength(100);
    });
    it('mengabaikan nilai non-string (array/objek dari query string)', () => {
        expect(normalizeSearch(['a', 'b'])).toBe('');
        expect(normalizeSearch({ $ne: 1 })).toBe('');
        expect(normalizeSearch(undefined)).toBe('');
    });
});

describe('buildSearchWhere', () => {
    it('undefined jika kata kunci kosong', () => {
        expect(buildSearchWhere('')).toBeUndefined();
    });
    it('payload SQL injection hanya menjadi nilai pola LIKE (bukan bagian query)', () => {
        const where = buildSearchWhere("' OR '1'='1");
        const clauses = where[Op.or];
        expect(clauses).toHaveLength(2);
        expect(clauses[0].judul[Op.iLike]).toBe("%' OR '1'='1%");
        expect(clauses[1].mata_kuliah[Op.iLike]).toBe("%' OR '1'='1%");
    });
    it('wildcard % dari pengguna diperlakukan literal', () => {
        expect(buildSearchWhere('%')[Op.or][0].judul[Op.iLike]).toBe('%\\%%');
    });
});

describe('isValidId', () => {
    it.each(['1', '42', '2147483647'])('valid: %s', (v) => expect(isValidId(v)).toBe(true));
    it.each(['0', '-1', '01', 'abc', "1' OR '1'='1", '1 OR 1=1', '2147483648', '99999999999', '', undefined, ['1'], { a: 1 }])(
        'tidak valid: %j', (v) => expect(isValidId(v)).toBe(false));
});
