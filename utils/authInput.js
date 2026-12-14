// utils/authInput.js
// Validasi + sanitasi input register dan login (fungsi murni, tanpa database).
const { sanitizeText } = require('./sanitize');

const LIMITS = {
    nama: { min: 2, max: 80 },
    email: { max: 120 },
    password: { min: 8, max: 128 }
};

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const normalizeEmail = (value) => String(value).trim().toLowerCase();

// Mengembalikan { errors: [{ field, message }], clean }.
const cekRegister = (body) => {
    const input = body && typeof body === 'object' ? body : {};
    const errors = [];
    const clean = {};

    if (typeof input.nama !== 'string' || sanitizeText(input.nama) === '') {
        errors.push({ field: 'nama', message: 'Nama wajib diisi.' });
    } else {
        const nama = sanitizeText(input.nama);
        if (nama.length < LIMITS.nama.min || nama.length > LIMITS.nama.max) {
            errors.push({ field: 'nama', message: `Nama harus ${LIMITS.nama.min} sampai ${LIMITS.nama.max} karakter.` });
        } else {
            clean.nama = nama;
        }
    }

    if (typeof input.email !== 'string' || input.email.trim() === '') {
        errors.push({ field: 'email', message: 'Email wajib diisi.' });
    } else {
        const email = normalizeEmail(input.email);
        if (email.length > LIMITS.email.max || !EMAIL_PATTERN.test(email)) {
            errors.push({ field: 'email', message: 'Format email tidak valid.' });
        } else {
            clean.email = email;
        }
    }

    if (typeof input.password !== 'string' || input.password === '') {
        errors.push({ field: 'password', message: 'Password wajib diisi.' });
    } else if (input.password.length < LIMITS.password.min || input.password.length > LIMITS.password.max) {
        errors.push({ field: 'password', message: `Password harus ${LIMITS.password.min} sampai ${LIMITS.password.max} karakter.` });
    } else if (input.konfirmasi !== undefined && input.password !== input.konfirmasi) {
        errors.push({ field: 'konfirmasi', message: 'Konfirmasi password tidak sama.' });
    } else {
        clean.password = input.password;
    }

    return { errors, clean };
};

// Login hanya memeriksa bentuk input. Benar atau salahnya ditentukan oleh authService.
const cekLogin = (body) => {
    const input = body && typeof body === 'object' ? body : {};
    const errors = [];
    const clean = {};

    if (typeof input.email !== 'string' || input.email.trim() === '') {
        errors.push({ field: 'email', message: 'Email wajib diisi.' });
    } else {
        clean.email = normalizeEmail(input.email).slice(0, LIMITS.email.max);
    }

    if (typeof input.password !== 'string' || input.password === '') {
        errors.push({ field: 'password', message: 'Password wajib diisi.' });
    } else {
        clean.password = input.password.slice(0, LIMITS.password.max);
    }

    return { errors, clean };
};

module.exports = { LIMITS, EMAIL_PATTERN, normalizeEmail, cekRegister, cekLogin };
