// utils/loginLimiter.js
// Pembatas percobaan login (di memori): MAX_GAGAL kali gagal dalam JENDELA_MS mengunci kombinasi IP + email.
// Cukup untuk satu proses Node. Jika aplikasi dijalankan di banyak proses, pakai penyimpanan bersama.
const MAX_GAGAL = 5;
const JENDELA_MS = 15 * 60 * 1000;

const percobaan = new Map(); // key -> { jumlah, mulai }

const aktif = (key, sekarang) => {
    const data = percobaan.get(key);
    if (!data) return null;
    if (sekarang - data.mulai > JENDELA_MS) {
        percobaan.delete(key);
        return null;
    }
    return data;
};

const isBlocked = (key, sekarang = Date.now()) => {
    const data = aktif(key, sekarang);
    return Boolean(data && data.jumlah >= MAX_GAGAL);
};

const recordFailure = (key, sekarang = Date.now()) => {
    const data = aktif(key, sekarang);
    if (data) data.jumlah += 1;
    else percobaan.set(key, { jumlah: 1, mulai: sekarang });
};

const clear = (key) => { percobaan.delete(key); };
const reset = () => { percobaan.clear(); };

module.exports = { MAX_GAGAL, JENDELA_MS, isBlocked, recordFailure, clear, reset };
