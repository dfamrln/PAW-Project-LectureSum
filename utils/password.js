// utils/password.js
// Hash password dengan scrypt bawaan Node (tanpa paket tambahan).
// Format tersimpan: scrypt$N$r$p$salt(base64)$hash(base64). Salt acak untuk tiap password.
const crypto = require('crypto');

const KEY_LENGTH = 64;
const PARAMS = { N: 16384, r: 8, p: 1 };

const scrypt = (password, salt, params) => new Promise((resolve, reject) => {
    crypto.scrypt(password, salt, KEY_LENGTH, params, (err, key) => (err ? reject(err) : resolve(key)));
});

const hashPassword = async (password) => {
    const salt = crypto.randomBytes(16);
    const key = await scrypt(String(password), salt, PARAMS);
    return ['scrypt', PARAMS.N, PARAMS.r, PARAMS.p, salt.toString('base64'), key.toString('base64')].join('$');
};

// Mengembalikan true/false. Format tersimpan yang rusak dianggap salah (tidak melempar error).
const verifyPassword = async (password, stored) => {
    if (typeof password !== 'string' || typeof stored !== 'string') return false;
    const parts = stored.split('$');
    if (parts.length !== 6 || parts[0] !== 'scrypt') return false;
    const [, N, r, p, saltB64, hashB64] = parts;
    const params = { N: Number(N), r: Number(r), p: Number(p) };
    if (![params.N, params.r, params.p].every(Number.isSafeInteger)) return false;
    try {
        const expected = Buffer.from(hashB64, 'base64');
        const actual = await scrypt(password, Buffer.from(saltB64, 'base64'), params);
        return expected.length === actual.length && crypto.timingSafeEqual(expected, actual);
    } catch (_) {
        return false;
    }
};

// Dipanggil saat email tidak ditemukan, supaya waktu respons login tidak membocorkan
// apakah sebuah email terdaftar.
let dummyHash;
const dummyVerify = async (password) => {
    if (!dummyHash) dummyHash = await hashPassword('password-palsu-untuk-menyamakan-waktu');
    await verifyPassword(String(password), dummyHash);
    return false;
};

module.exports = { hashPassword, verifyPassword, dummyVerify };
