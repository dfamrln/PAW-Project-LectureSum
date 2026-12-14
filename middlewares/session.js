const session = require('express-session');

const COOKIE_NAME = 'lecturesum.sid';

// Sesi login disimpan di server (memori). Browser hanya memegang id acak di cookie httpOnly.
// SESSION_SECRET wajib diisi di .env agar cookie tidak bisa dipalsukan.
const createSession = () => {
    const secret = process.env.SESSION_SECRET;
    if (!secret || secret.length < 16) {
        throw new Error('SESSION_SECRET belum diisi di file .env (minimal 16 karakter acak).');
    }
    return session({
        name: COOKIE_NAME,
        secret,
        resave: false,
        saveUninitialized: false,
        cookie: {
            httpOnly: true,                                   // tidak terbaca JavaScript di halaman
            sameSite: 'lax',                                  // tidak ikut terkirim dari situs lain saat POST
            secure: process.env.NODE_ENV === 'production',    // di produksi hanya lewat HTTPS
            maxAge: 8 * 60 * 60 * 1000                        // 8 jam
        }
    });
};

module.exports = createSession;
module.exports.COOKIE_NAME = COOKIE_NAME;
