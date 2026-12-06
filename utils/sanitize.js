// utils/sanitize.js
// Fungsi pembersih input (sanitasi) yang dipakai middleware validasi & pencarian.
const { Op } = require('sequelize');

const MAX_SEARCH_LENGTH = 100;

// Karakter kontrol (kecuali tab/newline yang nanti dirapikan oleh spasi) dan NULL.
const CONTROL_CHARS = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g;

// Menghapus markup HTML dari teks. Blok <script>/<style> dibuang beserta isinya,
// tag lain dibuang tetapi teks di dalamnya dipertahankan. Diulang sampai stabil
// agar trik seperti "<<script>script>" tidak lolos setelah satu kali pembersihan.
const stripHtml = (value) => {
    let current = String(value);
    for (let i = 0; i < 5; i += 1) {
        const next = current
            .replace(/<(script|style)\b[\s\S]*?<\/\1\s*>/gi, '')
            .replace(/<\/?[a-z!][^>]*>/gi, '');
        if (next === current) break;
        current = next;
    }
    return current;
};

// Sanitasi teks satu baris: buang karakter kontrol & markup HTML,
// rapikan spasi berlebih, lalu trim spasi di awal/akhir.
const sanitizeText = (value) =>
    stripHtml(String(value).replace(CONTROL_CHARS, ''))
        .replace(/\s+/g, ' ')
        .trim();

// Mengamankan karakter khusus LIKE (%, _, \) agar input pencarian diperlakukan literal.
const escapeLike = (value) => String(value).replace(/[\\%_]/g, (ch) => `\\${ch}`);

// Normalisasi kata kunci pencarian dari query string. Selain string (mis. ?q[]=a) diabaikan.
const normalizeSearch = (raw) => {
    if (typeof raw !== 'string') return '';
    return raw.replace(CONTROL_CHARS, '').replace(/\s+/g, ' ').trim().slice(0, MAX_SEARCH_LENGTH);
};

// Klausa WHERE pencarian. Nilai tidak pernah digabung manual ke string SQL;
// Sequelize meng-escape-nya sebagai literal sehingga payload SQL injection hanya menjadi teks biasa.
const buildSearchWhere = (q) => {
    if (!q) return undefined;
    const pattern = `%${escapeLike(q)}%`;
    return {
        [Op.or]: [
            { judul: { [Op.iLike]: pattern } },
            { mata_kuliah: { [Op.iLike]: pattern } }
        ]
    };
};

// ID valid = bilangan bulat positif yang muat di kolom INTEGER PostgreSQL.
const isValidId = (value) =>
    typeof value === 'string' && /^[1-9]\d{0,9}$/.test(value) && Number(value) <= 2147483647;

module.exports = {
    MAX_SEARCH_LENGTH,
    stripHtml,
    sanitizeText,
    escapeLike,
    normalizeSearch,
    buildSearchWhere,
    isValidId
};
