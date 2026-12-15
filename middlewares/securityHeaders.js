const crypto = require('crypto');

// Header keamanan dasar + Content Security Policy (CSP) berbasis nonce.
// Skrip/gaya inline hanya berjalan jika membawa nonce acak per-request, sehingga
// <script> yang berhasil disisipkan penyerang ke HTML tetap diblokir browser.
const securityHeaders = (req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');

    // File unggahan (PDF/TXT) cukup diberi nosniff; CSP ketat dapat mengganggu PDF viewer.
    if (req.path.startsWith('/uploads/')) return next();

    const nonce = crypto.randomBytes(16).toString('base64');
    res.locals.cspNonce = nonce;

    res.setHeader('Content-Security-Policy', [
        "default-src 'self'",
        `script-src 'self' 'nonce-${nonce}'`,
        `style-src 'self' 'nonce-${nonce}'`,
        "img-src 'self' data:",
        "object-src 'none'",
        "base-uri 'self'",
        "form-action 'self'",
        "frame-ancestors 'none'"
    ].join('; '));
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('Referrer-Policy', 'no-referrer');
    // Matikan fitur browser yang tidak dipakai aplikasi (kamera, mikrofon, lokasi).
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
    next();
};

module.exports = securityHeaders;