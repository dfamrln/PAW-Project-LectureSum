const crypto = require('crypto');

const METODE_AMAN = new Set(['GET', 'HEAD', 'OPTIONS']);

// Tiap sesi punya satu token acak. Token ditaruh di form (input tersembunyi _csrf)
// dan di <meta name="csrf-token"> untuk permintaan fetch dari JavaScript.
const attachCsrf = (req, res, next) => {
    if (!req.session.csrfToken) {
        req.session.csrfToken = crypto.randomBytes(32).toString('base64url');
    }
    res.locals.csrfToken = req.session.csrfToken;
    next();
};

const samaPersis = (a, b) => {
    const x = Buffer.from(String(a));
    const y = Buffer.from(String(b));
    return x.length === y.length && crypto.timingSafeEqual(x, y);
};

// Semua permintaan yang mengubah data harus membawa token yang sama dengan token sesi.
// Situs lain tidak bisa membaca token ini, jadi tidak bisa memalsukan permintaan atas nama pengguna.
const csrfProtect = (req, res, next) => {
    if (METODE_AMAN.has(req.method)) return next();
    const dikirim = req.get('x-csrf-token') || (req.body && req.body._csrf);
    if (typeof dikirim === 'string' && req.session && req.session.csrfToken && samaPersis(dikirim, req.session.csrfToken)) {
        return next();
    }
    const pesan = 'Token keamanan tidak valid. Muat ulang halaman lalu coba lagi.';
    if (req.originalUrl.startsWith('/api')) {
        return res.status(403).json({ success: false, message: pesan });
    }
    return res.status(403).type('text/plain').send(pesan);
};

module.exports = { attachCsrf, csrfProtect };
