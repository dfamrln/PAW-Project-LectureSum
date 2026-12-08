const fs = require('fs');
const { sanitizeText } = require('../utils/sanitize');
const { WARNA_VALID } = require('../utils/warna');

const STATUS_VALID = ['Belum dipelajari', 'Sedang dipelajari', 'Sudah Dipelajari'];
const LIMITS = {
    judul: 150,
    mata_kuliah: 100,
    pertemuan: { min: 1, max: 100 }
};

const hasValue = (v) => v !== undefined && v !== null;

const removeUploadedFile = (file) => {
    if (file && file.path) fs.rm(file.path, { force: true }, () => {});
};

// File PDF diperiksa isinya (magic bytes), bukan hanya mimetype/ekstensi yang bisa dipalsukan klien.
const looksLikePdf = (file) => {
    try {
        const fd = fs.openSync(file.path, 'r');
        const buf = Buffer.alloc(5);
        fs.readSync(fd, buf, 0, 5, 0);
        fs.closeSync(fd);
        return buf.toString('latin1') === '%PDF-';
    } catch (_) {
        return false;
    }
};

const validateText = (body, field, label, max, errors, clean, required) => {
    if (!hasValue(body[field])) {
        if (required) errors.push({ field, message: `${label} wajib diisi.` });
        return;
    }
    if (typeof body[field] !== 'string') {
        errors.push({ field, message: `${label} harus berupa teks.` });
        return;
    }
    const value = sanitizeText(body[field]);
    if (value === '') errors.push({ field, message: `${label} wajib diisi.` });
    else if (value.length > max) errors.push({ field, message: `${label} maksimal ${max} karakter.` });
    else clean[field] = value;
};

const validatePertemuan = (body, errors, clean, required) => {
    if (!hasValue(body.pertemuan) || String(body.pertemuan).trim() === '') {
        if (required || hasValue(body.pertemuan)) errors.push({ field: 'pertemuan', message: 'Pertemuan wajib diisi.' });
        return;
    }
    if (typeof body.pertemuan !== 'string' && typeof body.pertemuan !== 'number') {
        errors.push({ field: 'pertemuan', message: 'Pertemuan harus berupa bilangan bulat.' });
        return;
    }
    const text = String(body.pertemuan).trim();
    if (!/^-?\d+$/.test(text)) {
        errors.push({ field: 'pertemuan', message: 'Pertemuan harus berupa bilangan bulat.' });
        return;
    }
    const num = Number(text);
    if (!Number.isSafeInteger(num) || num < LIMITS.pertemuan.min || num > LIMITS.pertemuan.max) {
        errors.push({ field: 'pertemuan', message: `Pertemuan harus antara ${LIMITS.pertemuan.min} dan ${LIMITS.pertemuan.max}.` });
        return;
    }
    clean.pertemuan = num;
};

const validateStatus = (body, errors, clean) => {
    if (!hasValue(body.status) || body.status === '') return; // opsional, default dari model
    if (typeof body.status !== 'string' || !STATUS_VALID.includes(body.status.trim())) {
        errors.push({ field: 'status', message: `Status harus salah satu dari: ${STATUS_VALID.join(', ')}.` });
        return;
    }
    clean.status = body.status.trim();
};

// Warna kartu mata kuliah: opsional. String kosong = "otomatis" (disimpan sebagai null).
const validateWarna = (body, errors, clean) => {
    if (!hasValue(body.warna)) return;
    if (typeof body.warna !== 'string') {
        errors.push({ field: 'warna', message: 'Warna tidak valid.' });
        return;
    }
    const value = body.warna.trim();
    if (value === '') {
        clean.warna = null;
    } else if (WARNA_VALID.includes(value)) {
        clean.warna = value;
    } else {
        errors.push({ field: 'warna', message: `Warna harus salah satu dari: ${WARNA_VALID.join(', ')}.` });
    }
};

/**
 * Validasi + sanitasi body materi di sisi server.
 * - create (POST): judul, mata_kuliah, pertemuan wajib diisi.
 * - update (PUT): field boleh sebagian, tetapi yang dikirim harus valid.
 * Hanya field whitelist yang diteruskan ke controller (id, ringkasan, file_dokumen,
 * nama_file_asli, createdAt, dll. dibuang -> mencegah mass assignment).
 */
const validateMateri = ({ partial = false } = {}) => (req, res, next) => {
    const body = req.body && typeof req.body === 'object' ? req.body : {};
    const errors = [];
    const clean = {};
    const required = !partial;

    validateText(body, 'judul', 'Judul', LIMITS.judul, errors, clean, required);
    validateText(body, 'mata_kuliah', 'Mata kuliah', LIMITS.mata_kuliah, errors, clean, required);
    validatePertemuan(body, errors, clean, required);
    validateStatus(body, errors, clean);
    validateWarna(body, errors, clean);

    if (req.file && req.file.mimetype === 'application/pdf' && !looksLikePdf(req.file)) {
        errors.push({ field: 'dokumen', message: 'Isi file bukan PDF yang valid.' });
    }

    if (partial && errors.length === 0 && Object.keys(clean).length === 0 && !req.file) {
        errors.push({ field: 'body', message: 'Tidak ada data yang diperbarui.' });
    }

    if (errors.length > 0) {
        removeUploadedFile(req.file);
        return res.status(400).json({ success: false, message: 'Validasi gagal.', errors });
    }

    req.body = clean;
    next();
};

module.exports = validateMateri;
module.exports.STATUS_VALID = STATUS_VALID;
module.exports.LIMITS = LIMITS;
