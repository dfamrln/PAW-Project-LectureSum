// services/auth.service.js
// Logika akun: daftar, cek login, dan pembuatan admin. Tidak tahu apa pun soal request/response.
const User = require('../models/userModel');
const { hashPassword, verifyPassword, dummyVerify } = require('../utils/password');

// Mendaftarkan akun baru. Peran SELALU "mahasiswa" (tidak pernah dibaca dari input pengguna).
const registerUser = async ({ nama, email, password }) => {
    const sudahAda = await User.findOne({ where: { email } });
    if (sudahAda) return { ok: false, reason: 'email-terpakai' };
    try {
        const user = await User.create({ nama, email, password_hash: await hashPassword(password), role: 'mahasiswa' });
        return { ok: true, user };
    } catch (error) {
        // Dua pendaftaran bersamaan dengan email sama: batasan unik di database yang menang.
        if (error && error.name === 'SequelizeUniqueConstraintError') return { ok: false, reason: 'email-terpakai' };
        throw error;
    }
};

// Memeriksa email + password. Pesan ke pengguna sengaja sama untuk "email tidak ada" dan "password salah".
const authenticate = async (email, password) => {
    const user = await User.findOne({ where: { email } });
    if (!user) {
        await dummyVerify(password);
        return { ok: false, reason: 'invalid' };
    }
    if (!(await verifyPassword(password, user.password_hash))) return { ok: false, reason: 'invalid' };
    if (!user.aktif) return { ok: false, reason: 'nonaktif' };
    return { ok: true, user };
};

// Dipakai skrip seed. Aman dijalankan berulang.
const ensureAdmin = async ({ nama, email, password }) => {
    const ada = await User.findOne({ where: { email } });
    if (ada) {
        if (ada.role === 'admin' && ada.aktif) return { status: 'sudah-ada', user: ada };
        await ada.update({ role: 'admin', aktif: true });
        return { status: 'dipromosikan', user: ada };
    }
    const user = await User.create({ nama, email, password_hash: await hashPassword(password), role: 'admin' });
    return { status: 'dibuat', user };
};

module.exports = { registerUser, authenticate, ensureAdmin };
